# piqro handheld

A falling-block game, a handheld-console page and a Pico emulator for
[piqro](https://github.com/piqro-dev/piqro), the tiny game console whose games fit in one QR code.

**Play it: https://piqro.colombus.fun**

![blockfall on the handheld page](docs/handheld.png)

This repo holds only the new files. piqro itself is not copied here: you add these files to a piqro checkout.

| Path | What it is |
|---|---|
| `blockfall.pq` | **blockfall**, a falling-block game in piqro's language. 2,937 of the 2,953 bytes one QR code holds. |
| `web/handheld.html` | A page shaped like the handheld. Runs a game in piqro's browser VM, or with `?pico` the real firmware on an emulated Pico. |
| `web/serve.py` | A local web server that sends the two headers piqro's browser VM needs. |
| `emu/` | The emulator: [rp2040js](https://github.com/wokwi/rp2040js) plus a model of the ILI9341 screen (fed over SPI at real speed) and the 6 buttons on GPIO 2–7. |
| `tools/pqc.mjs` | Compiles a `.pq` game with piqro's own compiler (`piqro.wasm`) into a C header for the firmware. |
| `firmware/` | A patch for the firmware in [Losy001/piqro](https://github.com/Losy001/piqro) (the fork with the Pico hardware fixes) and its build script. |

## Controls

| Action | Button | Keyboard |
|---|---|---|
| Start / restart | A | A |
| Move | ← → (hold to repeat) | ← → |
| Turn | ↑ or A | ↑ |
| Drop faster | ↓ | ↓ |
| Drop at once | B | B |

## Play it locally

Run the commands from this repo's folder; the checkouts land next to the files and are git-ignored.

```sh
git clone https://github.com/piqro-dev/piqro
cp web/handheld.html blockfall.pq piqro/bin/www/
python web/serve.py piqro/bin/www
```

Open http://127.0.0.1:8765/handheld.html. A plain `python -m http.server` won't work: the VM's worker
uses a `SharedArrayBuffer`, which browsers only allow with the `Cross-Origin-Opener-Policy` and
`Cross-Origin-Embedder-Policy` headers. Any other host must send them too, and over HTTPS (or localhost).

`handheld.html?game=other.pq` runs another game from the same folder.

### Game speed

piqro has no clock, so blockfall counts time in frames. `var T = 400` at the top of `blockfall.pq` is
the number of frames per 1/60 s, measured on a desktop browser. On a slower device the blocks fall
more slowly: lower `T` there. The Pico firmware uses `T=0.08` (it draws about 5 frames a second).

## The emulated Pico (`?pico`)

1. Build the firmware with blockfall in it (Linux or WSL; needs the [Pico SDK](https://github.com/raspberrypi/pico-sdk) 1.5.1,
   the [Arm GNU toolchain](https://developer.arm.com/downloads/-/arm-gnu-toolchain-downloads) and CMake):

   ```sh
   git clone https://github.com/Losy001/piqro piqro-hw
   git -C piqro-hw apply ../firmware/piqro-hw.patch
   node tools/pqc.mjs piqro-hw/bin/www/piqro.wasm blockfall.pq piqro-hw/src/hw/game_blob.h T=0.08
   PIQRO=$PWD/piqro-hw PICO_SDK_PATH=... PICO_TOOLCHAIN_PATH=.../bin firmware/build.sh
   ```

   The patch makes two changes: `main.c` takes its program from `game_blob.h`, and only `main.c` is
   compiled as C23 (piqro needs it; the Pico SDK stays on its own standard). The build also writes
   `piqro.uf2`, which you can flash to a real Pico wired like `src/hw/main.c`. That is untested.

2. Build the emulator and copy both files next to the page:

   ```sh
   cd emu && npm install && npm run build
   mkdir -p ../piqro/bin/www/pico
   cp dist/pico.js ../piqro-hw/build/piqro.hex ../piqro/bin/www/pico/
   ```

3. Open `handheld.html?pico`. `?pico&raw` shows the panel while it is being drawn, flicker included.

`node emu/test-node.mjs <piqro.hex> <out-dir>` boots the firmware without a browser, presses A and
saves the screen as PNGs.

What to expect: the real device redraws its whole screen over SPI, so it runs at about 5 frames a
second. The emulator reaches about 75% of real speed in Chrome. Colours differ from the browser VM
because the firmware decodes them differently.

## Licence

MIT for the files in this repo; see [LICENSE](LICENSE) for the vendored emulator files. piqro itself
belongs to its authors.
