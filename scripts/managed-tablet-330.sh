#!/bin/sh
set -eu
umask 077
cd "$(dirname "$0")"
stage=$(pwd -P)
case "$stage" in /home/root/.codex-staging/reply330-*) ;; *) exit 2 ;; esac
sha256sum -c SHA256SUMS >/dev/null
. ./target.env

pid() { systemctl show xochitl -p MainPID --value; }
root_for() {
  tr '\000' '\n' <"/proc/$1/environ" | sed -n 's/^XOVI_ROOT=//p'
}
readiness() {
  test "$(cat /sys/devices/soc0/machine)" = "$hardware"
  grep -Fxq 'IMG_VERSION="3.30.0.115"' /etc/os-release
  test "$(sha256sum /usr/bin/xochitl | cut -d' ' -f1)" = "$stock"
  findmnt -n -o OPTIONS / | tr ',' '\n' | grep -qx ro
  systemctl is-active --quiet xochitl
  test "$(systemctl show xochitl -p NRestarts --value)" = 0
  systemctl is-active --quiet notebook-date-index
  systemctl is-active --quiet remarkable-clipboard
}
baseline() {
  readiness
  test "$(root_for "$(pid)")" = "$base"
  test "$(systemctl show xochitl -p DropInPaths -p ExecStart --value | sha256sum | cut -d' ' -f1)" = "$launch_hash"
  (cd "$base/exthome/qt-resource-rebuilder" && sha256sum -c "$stage/peers.sha256" >/dev/null)
  test ! -e "$override" && test ! -e /home/root/.config/reply
}
rollback() {
  if test -f "$override" && cmp -s "$override" "$stage/proposed.conf"; then
    rm -- "$override"
    systemctl daemon-reload
    systemctl restart xochitl
  fi
  # Remove only a byte-identical demo configuration. Never erase a user's
  # later settings, answers, or notebook strokes.
  cfg=/home/root/.config/reply
  if test -f "$stage/config-created" && cmp -s "$cfg/config.json" "$stage/demo.json"; then
    rm -f -- "$cfg/config.json"
    for f in Caveat.ttf DejaVuSansMono.ttf wand.svg; do
      if cmp -s "$cfg/$f" "$stage/$f"; then rm -f -- "$cfg/$f"; fi
    done
    rmdir "$cfg" || :
  fi
  touch "$stage/rolled-back"
}

case "$1" in
  prepare)
    baseline
    chmod 700 ./load-probe
    ./load-probe "$stage/reply.so" | grep -Fxq 'Library loaded; compatibility check: passed'
    ./load-probe "$stage/rm-shot.so" | grep -Fq 'Library loaded; compatibility check:'
    mkdir "$stage/runtime" "$stage/runtime/extensions.d" "$stage/runtime/exthome"
    for f in "$base"/extensions.d/*.so; do
      test -f "$f"
      case "$f" in */reply.so|*/rm-shot.so) exit 1 ;; esac
      cp "$f" "$stage/runtime/extensions.d/"
    done
    cp reply.so rm-shot.so "$stage/runtime/extensions.d/"
    for p in "$base"/exthome/*; do
      n=$(basename "$p")
      if test "$n" = qt-resource-rebuilder; then
        test -d "$p" && test ! -L "$p"
        mkdir "$stage/runtime/exthome/$n"
        cp -a "$p/." "$stage/runtime/exthome/$n/"
      else
        ln -s "$p" "$stage/runtime/exthome/$n"
      fi
    done
    test ! -e "$stage/runtime/exthome/qt-resource-rebuilder/zz-reply-menu.qmd"
    test ! -L "$stage/runtime/exthome/qt-resource-rebuilder/zz-reply-menu.qmd"
    cp zz-reply-menu.qmd "$stage/runtime/exthome/qt-resource-rebuilder/"
    printf '[Service]\nEnvironment="XOVI_ROOT=%s/runtime/"\n' "$stage" > proposed.conf
    tar -czf rollback.tar.gz -C /run/systemd/system xochitl.service.d
    tar -tzf rollback.tar.gz >/dev/null
    touch prepared
    ;;
  activate)
    baseline
    # PID-bound runtimes need one joint owner, not an independent override.
    case "$base" in
      /home/root/xovi/|/home/root/xovi/services/xochitl.service/) ;;
      *) printf '%s\n' 'A session-specific runtime owns xochitl; integrate rePly through that owner.' >&2; exit 1 ;;
    esac
    test -f prepared && test ! -e rolled-back
    test "$(cat backup-verified)" = "$(sha256sum rollback.tar.gz | cut -d' ' -f1)"
    (cd "$stage/runtime/exthome/qt-resource-rebuilder" &&
       sha256sum -c "$stage/peers.sha256" >/dev/null &&
       cmp -s zz-reply-menu.qmd "$stage/zz-reply-menu.qmd")
    cmp -s reply.so runtime/extensions.d/reply.so
    cmp -s rm-shot.so runtime/extensions.d/rm-shot.so
    systemd-run --quiet --unit="reply330-rollback-$id" --on-active=70s /bin/sh "$stage/manage.sh" watchdog
    trap 'if test ! -f "$stage/accepted"; then rollback; fi' EXIT
    mkdir -m700 /home/root/.config/reply
    touch config-created
    cp Caveat.ttf DejaVuSansMono.ttf wand.svg /home/root/.config/reply/
    cp demo.json /home/root/.config/reply/config.json
    (set -C; cat proposed.conf >"$override")
    systemctl daemon-reload
    systemctl restart xochitl
    good=0
    for _ in $(seq 1 40); do
      sleep 1
      p=$(pid)
      if test "$p" != 0 &&
         test "$(root_for "$p")" = "$stage/runtime/" &&
         grep -Fq "$stage/runtime/extensions.d/reply.so" "/proc/$p/maps" &&
         grep -Fq "$stage/runtime/extensions.d/rm-shot.so" "/proc/$p/maps" &&
         grep -Fq /appload.so "/proc/$p/maps" &&
         systemctl is-active --quiet xochitl; then
        good=$((good+1))
        test "$good" -lt 6 || break
      else
        good=0
      fi
    done
    test "$good" -ge 6
    readiness
    # Loader import confirmation is explicit. Never ask the broker to write
    # ink or take a screenshot during admission.
    test -p /run/xovi-mb && test -p /run/xovi-mb-out
    timeout 8 sh -c 'head -n 1 /run/xovi-mb-out & reader=$!; printf "%s\n" ">ereply\$probe:managed-health" >/run/xovi-mb; wait "$reader"' > probe.out
    grep -Fq '"ok":true' probe.out
    grep -Fq "\"model\":$model_number" probe.out
    printf '%s\n' "$p" > accepted
    ;;
  watchdog) test -f accepted || rollback ;;
  undo) rollback ;;
  *) exit 2 ;;
esac
