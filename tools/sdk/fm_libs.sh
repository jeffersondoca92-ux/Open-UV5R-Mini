#!/bin/sh
# Put JieLi's FM receiver, DAC and Bluetooth controller libraries into build/sdk/, where the firmware build links them
# (features.mk ENABLE_APP_FM, ENABLE_BT_LE; docs/THIRD-PARTY.md). `make` runs this when they are not there.
#
#   sh tools/sdk/fm_libs.sh                                 the copies in third_party/jieli/
#   sh tools/sdk/fm_libs.sh <fw-AC63_BT_SDK clone>          the ones of a clone, to try another SDK version
#
# From the repo root; Linux, WSL, or Git Bash. What the build uses from them:
#   cpu.a   fm_inside_api, fm_init, fm_rf, fm_scan, fm_digital_set, fm_global_dat, fm_dem (the FM receiver), and
#           its helpers clock, efuse, p33
#   media.a audio_dac (the DAC set-up)
#   btctrler.a  the Bluetooth controller, for the BLE backend (ENABLE_BT_LE, src/platform/jl_sdk/bt_le.c)
# They are Apache-2.0 (the SDK's LICENSE, copied next to them). Tested with the SDK at commit fdc018d (2025-03-18).
set -e
if [ $# -eq 0 ]; then
	SDK=
	LIB=third_party/jieli
else
	SDK=$1
	LIB="$SDK/cpu/br23/liba"
fi
for f in cpu.a media.a btctrler.a; do
	[ -f "$LIB/$f" ] || { echo "not found: $LIB/$f (run this from the repo root${SDK:+; is $SDK a clone of Jieli-Tech/fw-AC63_BT_SDK?})" >&2; exit 1; }
done
mkdir -p build/sdk
cp "$LIB/cpu.a" "$LIB/media.a" "$LIB/btctrler.a" build/sdk/
if [ -z "$SDK" ]; then
	cp "$LIB/LICENSE.jieli" "$LIB/VERSION.txt" build/sdk/
else
	cp "$SDK/LICENSE" build/sdk/LICENSE.jieli
	( cd "$SDK" && git log -1 --format='SDK commit %h %cd' 2>/dev/null ) > build/sdk/VERSION.txt || true
fi
echo "copied cpu.a, media.a, btctrler.a and LICENSE.jieli into build/sdk/"
