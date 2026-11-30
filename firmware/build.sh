#!/usr/bin/env bash
# Build piqro's Pico firmware with a game built in (Linux or WSL).
#   PIQRO=<Losy001/piqro checkout with piqro-hw.patch applied and src/hw/game_blob.h made by tools/pqc.mjs>
#   PICO_SDK_PATH=<pico-sdk 1.5.1>  PICO_TOOLCHAIN_PATH=<arm-none-eabi .../bin>  [CMAKE=cmake]
set -euo pipefail
: "${PIQRO:?set PIQRO}" "${PICO_SDK_PATH:?set PICO_SDK_PATH}" "${PICO_TOOLCHAIN_PATH:?set PICO_TOOLCHAIN_PATH}"
export PICO_SDK_PATH PICO_TOOLCHAIN_PATH
[ -f "$PIQRO/src/hw/game_blob.h" ] || { echo "missing $PIQRO/src/hw/game_blob.h: run tools/pqc.mjs first" >&2; exit 1; }
"${CMAKE:-cmake}" -S "$PIQRO/src/hw" -B "$PIQRO/build" -G "Unix Makefiles" -DCMAKE_BUILD_TYPE=Release > "$PIQRO/build-cmake.log"
make -C "$PIQRO/build" -j"$(nproc)" | grep -E "error|\[100%\]" || true
ls -la "$PIQRO/build/piqro.hex" "$PIQRO/build/piqro.uf2"
