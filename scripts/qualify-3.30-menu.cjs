'use strict';

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const firmware = '3.30.0.115';
const component = 'qt/qml/xofm/libs/toolbar/qml/SettingsMenu.qml';
const models = {
  ferrari: 'bbed7d9a15ba2f50b01c85ba14277a0a0f1b857494986e315f2ee53dbe62d151',
  chiappa: '9c353c6a5dea398b656f0ecc101b50a5e3e29711ae88dbb55ffb0f9764867424',
};
const sha = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');

function qualifyMenu({ model, stock, table, resources, diff, peers, outputDiff }) {
  assert(Object.hasOwn(models, model), 'Expect ferrari or chiappa');
  const stockHash = sha(stock);
  assert.equal(stockHash, models[model], 'Stock binary is not the exact target');
  const tableHash = sha(table);
  const input = sha(path.join(resources, component));
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'reply-menu-'));
  const run = (program, args) => execFileSync(program, args, { encoding:'utf8', timeout:60_000 });

  try {
    const candidate = path.join(scratch, 'zz-reply-menu.qmd');
    fs.copyFileSync(path.join(__dirname, '../tablet/ports/3.30.0.115/reply-menu.qmd'), candidate);
    run(diff, ['hash-diffs', table, candidate]);
    assert.match(run(diff, ['check-compatibility', table, candidate]), /No compatibility errors/);
    const output = path.join(scratch, 'composed');
    run(diff, ['apply-diffs', '--clean', '--hashtab', table, '--version', firmware,
      resources, output, ...peers, candidate]);

    const composed = path.join(output, component);
    const qml = fs.readFileSync(composed, 'utf8');
    assert.equal((qml.match(/objectName: "reply-answer-button"/g) || []).length, 1);
    for (const expected of ['qsTr("Ask rePly")', 'shouldShow: root.notePage',
      'replyBroker.sendSimpleSignal("reply$start", "menu")', 'id: utilityTools', 'id: managementToolLoader']) {
      assert(qml.includes(expected), 'Missing expected menu entry: ' + expected);
    }
    assert(!qml.includes('reply$status'), 'A preview must not start the pen monitor on render');
    run('qmlformat', ['--ignore-settings', composed]);
    if (outputDiff) fs.copyFileSync(candidate, outputDiff, fs.constants.COPYFILE_EXCL);
    return { model, firmware, stockSha256: stockHash, tableSha256: tableHash,
      stockMenuSha256: input, composedMenuSha256: sha(composed), peerCount: peers.length,
      qualification: 'offline menu composition and QML parse only' };
  } finally {
    fs.rmSync(scratch, { recursive:true, force:true });
  }
}

if (require.main === module) {
  const [model, stock, table, resources, diff, ...peers] = process.argv.slice(2);
  if (!diff) throw Error('Usage: node scripts/qualify-3.30-menu.cjs MODEL STOCK HASHTAB RESOURCES QMLDIFF [PEER.qmd ...]');
  console.log(JSON.stringify(qualifyMenu({ model, stock, table, resources, diff, peers }), null, 2));
}
module.exports = { qualifyMenu };
