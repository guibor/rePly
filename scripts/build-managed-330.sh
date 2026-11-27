#!/usr/bin/env bash
set -euo pipefail

# Build only; no tablet state is read or written by this script. Public SDK
# headers supply the Qt 6.10.3 interface; audit imports on each target after.
if [[ $# != 4 ]]; then
  echo "Usage: $0 ferrari|chiappa TARGET_SDK_SYSROOT XOVI_SOURCE NEW_OUTPUT_DIRECTORY" >&2
  exit 2
fi
case $1 in
  ferrari) model=1 ;;
  chiappa) model=2 ;;
  *) exit 2 ;;
esac
sdk=$(cd "$2" && pwd -P)
xovi=$(cd "$3" && pwd -P)
git -C "$xovi" rev-parse HEAD | grep -Fxq 2b99649f5e4fd6288be7792a8570bd16418adb70
src=$(cd "$(dirname "$0")/../tablet" && pwd -P)
test ! -e "$4"
mkdir -m700 "$4"
out=$(cd "$4" && pwd -P)
grep -Fq '#define QT_VERSION_STR "6.10.3"' "$sdk/usr/include/QtCore/qconfig.h"
python3 "$xovi/util/xovigen.py" -o "$out/xovi.cpp" -H "$out/xovi.h" "$src/reply.xovi"
incs=(-I"$out" -I"$sdk/usr/include")
libs=()
for mod in Quick Qml Network Svg Gui Core; do
  incs+=(-I"$sdk/usr/include/Qt$mod")
  libs+=("$sdk/usr/lib/libQt6$mod.so.6.10.3")
  test -f "$sdk/usr/lib/libQt6$mod.so.6.10.3"
done
incs+=(-I"$sdk/usr/include/QtQmlIntegration")
"$CXX" -std=c++17 -O2 -DNDEBUG -DQT_NO_DEBUG -DQT_SHARED \
  -DREPLY_MANAGED_MODEL="$model" -fPIC -shared -mcpu=cortex-a53 \
  "${incs[@]}" "$src/src/diary.cpp" "$out/xovi.cpp" \
  -Wl,-z,relro,-z,now,-z,noexecstack,-z,defs,--as-needed,--allow-shlib-undefined \
  -Wl,-Bsymbolic,--version-script,"$src/reply.map" "${libs[@]}" \
  "$sdk/usr/lib/libc.so.6" -ldl -pthread -o "$out/reply.so"
"$CC" -O2 "$src/tools/load-probe.c" -ldl -o "$out/load-probe"
printf '%s\n' "$1" >"$out/model"
