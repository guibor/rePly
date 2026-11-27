'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { qualifyMenu } = require('./qualify-3.30-menu.cjs');

const [model, ip, worktree, build, rmShot, diff, age, mode] = process.argv.slice(2);
assert(['ferrari','chiappa'].includes(model) && /^\d{1,3}(\.\d{1,3}){3}$/.test(ip));
assert(['--prepare','--demo'].includes(mode), 'Pass --prepare for isolated checks or --demo to install');
const pro = model === 'ferrari';
const hardware = 'reMarkable ' + (pro ? 'Ferrari' : 'Chiappa');
const fingerprint = process.env.REPLY_DEVICE_FINGERPRINT;
assert.match(fingerprint || '', /^SHA256:[A-Za-z0-9+/]{43}$/,
  'Set REPLY_DEVICE_FINGERPRINT to the already established device pin');
const id = Date.now() + '-' + process.pid;
const stage = '/home/root/.codex-staging/reply330-' + id;
const override = '/run/systemd/system/xochitl.service.d/zzzzzz-reply330-' + id + '.conf';
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'reply330-'));
const key = process.env.REPLY_SSH_KEY;
assert(key && path.isAbsolute(key), 'Set REPLY_SSH_KEY to a model-verified SSH identity');
const run = (cmd, args, input, encoding='utf8') => execFileSync(cmd,args,{
  input,encoding,timeout:55000,maxBuffer:32*1024*1024,
  env:{...process.env,COPYFILE_DISABLE:'1'},
});
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const read = p => fs.readFileSync(p);

const lines = run('ssh-keyscan',['-T','5','-t','ed25519',ip]);
assert(run('ssh-keygen',['-lf','-'],lines).includes(fingerprint), 'Unexpected tablet identity');
const hosts = path.join(scratch,'pins');
fs.writeFileSync(hosts,lines,{flag:'wx',mode:0o600});
const args = ['-i',key,'-o','IdentitiesOnly=yes','-o','BatchMode=yes','-o','StrictHostKeyChecking=yes',
  '-o','HostKeyAlgorithms=ssh-ed25519','-o','GlobalKnownHostsFile=/dev/null',
  '-o','UserKnownHostsFile='+hosts,'-o','ConnectTimeout=6','root@'+ip];
const remote = (cmd,input,encoding) => run('ssh',[...args,cmd],input,encoding);

const peersDir = path.resolve(worktree,'profiles/installed-3.30.0.115/qmds');
const peers = fs.readdirSync(peersDir).filter(n=>n.endsWith('.qmd')).sort();
assert.equal(peers.length,pro ? 19 : 17);
const cache = path.resolve(worktree,'.cache/stock');
const out = path.join(scratch,'files');
fs.mkdirSync(out,{mode:0o700});
const receipt = qualifyMenu({model,stock:cache+'/xochitl',table:cache+'/table1',
  resources:cache+'/resources',diff,peers:peers.map(n=>path.join(peersDir,n)),
  outputDiff:out+'/zz-reply-menu.qmd'});
const initial = remote('set -e; cat /sys/devices/soc0/machine; '+
  'grep -Fx \'IMG_VERSION="3.30.0.115"\' /etc/os-release; '+
  'p=$(systemctl show xochitl -p MainPID --value); test "$p" -gt 1; '+
  'tr "\\000" "\\n" </proc/$p/environ | sed -n "s/^XOVI_ROOT=//p"; '+
  'systemctl show xochitl -p DropInPaths -p ExecStart --value | sha256sum | cut -d" " -f1').trim().split('\n');
assert.equal(initial.length,4);
const [actualModel,,base,launchHash]=initial;
assert.equal(actualModel,hardware);
assert.match(base,/^\/home\/root\/[A-Za-z0-9_.\/-]+\/?$/);
assert.match(launchHash,/^[0-9a-f]{64}$/);
if (mode === '--demo') {
  assert(['/home/root/xovi/','/home/root/xovi/services/xochitl.service/'].includes(base),
    'A session-specific runtime owns xochitl; integrate rePly through that owner.');
}
assert.equal(read(build+'/model').toString().trim(),model);
assert.equal(sha(read(rmShot)),require('../app/dependencies.json')[1].sha256);
const put = (name,data) => fs.writeFileSync(out+'/'+name,data,{flag:'wx',mode:0o600});
for(const name of ['reply.so','load-probe']) put(name,read(build+'/'+name));
put('rm-shot.so',read(rmShot));
put('manage.sh',read(path.join(__dirname,'managed-tablet-330.sh')));
for(const name of ['Caveat.ttf','DejaVuSansMono.ttf'])
  put(name,read(path.join(__dirname,'../tablet/fonts',name)));
put('wand.svg',read(path.join(__dirname,'../tablet/icons/wand.svg')));
put('demo.json',JSON.stringify({demo_mode:true})+'\n');
put('target.env',[
  ['hardware',hardware],['base',base],['launch_hash',launchHash],['stock',receipt.stockSha256],
  ['override',override],['id',id],['model_number',pro?'1':'2'],
].map(([k,v])=>k+"='"+v+"'").join('\n')+'\n');
put('peers.sha256',[...peers.map(n=>sha(read(path.join(peersDir,n)))+'  '+n),
  receipt.tableSha256+'  hashtab'].join('\n')+'\n');
put('SHA256SUMS',fs.readdirSync(out).map(n=>sha(read(out+'/'+n))+'  '+n).join('\n')+'\n');
const pack=run('tar',['-czf','-','-C',out,'.'],undefined,null);
remote('set -e; umask 077; test "$(stat -c %u:%g:%a /home/root/.codex-staging)" = 0:0:700; '+
  'mkdir -m700 '+stage+'; tar --no-same-owner -xzf - -C '+stage,pack);
remote('/bin/sh '+stage+'/manage.sh prepare');
const raw=remote('cat '+stage+'/rollback.tar.gz',undefined,null);
run('tar',['-tzf','-'],raw);
const encrypted=run(age,['-R',key+'.pub'],raw,null);
assert.equal(sha(run(age,['-d','-i',key],encrypted,null)),sha(raw));
fs.writeFileSync(scratch+'/rollback.tar.gz.age',encrypted,{flag:'wx',mode:0o600});
remote('set -e; test "$(sha256sum '+stage+'/rollback.tar.gz | cut -d" " -f1)" = '+sha(raw)+
  '; umask 077; printf "%s\\n" '+sha(raw)+' >'+stage+'/backup-verified');
console.log(JSON.stringify({model,stage,status:'prepared',rollback:scratch+'/rollback.tar.gz.age',
  replySha256:sha(read(out+'/reply.so')),menu:receipt}));
if (mode === '--demo') {
  remote('systemd-run --quiet --unit=reply330-install-'+id+' --property=Restart=no --property=RuntimeMaxSec=65s '+
    '/bin/sh '+stage+'/manage.sh activate');
  console.log(JSON.stringify({model,stage,status:'activation-started'}));
}
