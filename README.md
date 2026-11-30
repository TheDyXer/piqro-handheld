# piqro handheld

Three small games, a handheld-console page and a Pico emulator for
[piqro](https://github.com/piqro-dev/piqro), the tiny game console whose games fit in one QR code.

**Play them: https://piqro.colombus.fun**

![blockfall on the handheld page](docs/handheld.png)

This repo holds only the new files. piqro itself is not copied here: you add these files to a piqro checkout.

## Games

| Game | What it is | Size (max 2,953) | Controls |
|---|---|---|---|
| `games/blockfall.pq` | Falling blocks: fill rows to clear them. | 2,937 bytes | ← → move, ↑ or A turn, ↓ faster, B drop, A start |
| `games/rally.pq` | Paddle and ball against the console; first to 7. | 2,150 bytes | ← → move, A start |
| `games/noodle.pq` | Steer a growing line to the dots; don't hit a wall or yourself. | 2,152 bytes | d-pad steers, A start |

The keyboard works too: arrow keys, `A` and `B`.

## What's in the repo

| Path | What it is |
|---|---|
| `games/` | The games, in piqro's own language. |
| `web/handheld.html` | A page shaped like the handheld. Runs a game in piqro's browser VM, or with `?pico` the real firmware on an emulated Pico. `?game=rally.pq` picks the game. |
| `web/serve.py` | A local web server that sends the two headers piqro's browser VM needs. |
| `emu/` | The emulator: [rp2040js](https://github.com/wokwi/rp2040js) plus a model of the ILI9341 screen and the 6 buttons. |
| `tools/pqc.mjs` | Compiles a game with piqro's own compiler (`piqro.wasm`) into a C header for the firmware. |
| `tools/fps.mjs` | Measures a game's frame rate, to set its speed (see [Game speed](#game-speed)). |
| `tools/test-games.mjs` | Logic checks for the games, run in piqro's VM under Node: sizes, noodle eating and dying, rally's paddles. |
| `firmware/` | A patch for the firmware in [Losy001/piqro](https://github.com/Losy001/piqro) (the fork with the Pico hardware fixes) and its build script. |
| `AGENTS.md` | Notes for AI coding agents (and people): layout, commands, piqro's language traps, how to add a game. |

## How it works

piqro is a small language plus a **VM**: a bytecode interpreter, like Java's JVM. A game is compiled
to bytecode (at most 2,953 bytes, so it fits in one QR code), and the VM runs it. The game draws on a
240 × 320 screen and reads 6 buttons. The handheld page can run a game in two ways:

**Browser VM (the default).** piqro's own C code, compiled to WebAssembly (`piqro.wasm`), runs in a
Web Worker. The page sends it the game's source; the worker compiles and runs it. The VM draws into a
frame buffer in WebAssembly memory, and the page copies that onto a `<canvas>` every animation frame.
Buttons are bytes in the same memory: the page writes 1 or 0 there and the game reads them. That memory
is a `SharedArrayBuffer`, which is why the page needs cross-origin isolation (the COOP/COEP headers).
No hardware is involved, so it is fast: tens of thousands of frames a second.

**Emulated Pico (`?pico`).** This runs the real handheld instead. `pico/<game>.hex` is the firmware
you would flash to a Raspberry Pi Pico: the same VM compiled for the Pico's ARM processor, with one
game built in, plus a driver for the ILI9341 screen. In the browser:

- **rp2040js** runs the RP2040 chip instruction by instruction, starting from the chip's own boot ROM.
- **The screen model** listens on the chip's SPI port. The firmware sends commands (which area to
  draw) and pixel bytes; the model puts them in a 240 × 320 image. It takes as long per byte as the real
  SPI clock would, so the speed is realistic: the real device redraws the whole screen every frame,
  which makes it about 5–8 frames a second.
- **The buttons** are GPIO pins 2–7, pulled to ground when pressed, as on the real wiring.
- **The steady view** shows a frame only once it is fully drawn (piqro's `clear()` fills the whole
  screen, so each full-screen fill marks a new frame). `?pico&raw` shows the panel as it is drawn.
- **Short taps** could fall between two input reads at that frame rate, so the page holds each press
  until the game has drawn two more frames.
- The emulator runs at about 75% of real speed in Chrome; the page shows the live figure.

**The server does nothing at run time.** It only hands out files; every game runs in the visitor's browser.

### Game speed

piqro has no clock, so a game can't know how much time has passed. These games count time in frames:
`var T = ...` at the top of each game is the number of frames per 1/60 of a second, and everything
moves in "ticks" of 1/60 s. A device that draws more frames than `T` assumes runs the game too fast;
a slower one runs it too slowly. Each game's `T` is set for a desktop browser, and the firmware is
built with a smaller `T` for the Pico:

| Game | Browser `T` | Pico `T` |
|---|---|---|
| blockfall | 400 | 0.08 |
| rally | 3600 | 0.125 |
| noodle | 1300 | 0.11 |

To measure a game on your machine: `node tools/fps.mjs piqro/bin/www/piqro.wasm games/rally.pq`.
Node runs about 15% faster than Chrome, so round its `T` down. It needs about 40 free bytes in the
game for its frame counter, so it can't measure blockfall (16 bytes free). In noodle, frames get
slower as the line grows, so `T` is a middle value.

## Play it locally

Run the commands from this repo's folder; the checkouts land next to the files and are git-ignored.

```sh
git clone https://github.com/piqro-dev/piqro
cp web/handheld.html games/*.pq piqro/bin/www/
python web/serve.py piqro/bin/www
```

Open http://127.0.0.1:8765/handheld.html. A plain `python -m http.server` won't work: the VM's worker
uses a `SharedArrayBuffer`, which browsers only allow with the `Cross-Origin-Opener-Policy` and
`Cross-Origin-Embedder-Policy` headers. Any other host must send them too, and over HTTPS (or localhost).

## The emulated Pico (`?pico`)

1. Build one firmware per game (Linux or WSL; needs the [Pico SDK](https://github.com/raspberrypi/pico-sdk) 1.5.1,
   the [Arm GNU toolchain](https://developer.arm.com/downloads/-/arm-gnu-toolchain-downloads) and CMake):

   ```sh
   git clone https://github.com/Losy001/piqro piqro-hw
   # memory-safety fixes from piqro-dev/piqro#1, until they are merged
   curl -sL https://github.com/TheDyXer/piqro/commit/c2d8bdb9e3ea92611650a6fc698421c51f7c675f.diff |
     git -C piqro-hw apply --include='src/pq/*' --include='src/runtime/*' --include='src/base/*'
   git -C piqro-hw apply ../firmware/piqro-hw.patch
   export PIQRO=$PWD/piqro-hw PICO_SDK_PATH=... PICO_TOOLCHAIN_PATH=.../bin
   mkdir -p piqro/bin/www/pico
   for g in blockfall:0.08 rally:0.125 noodle:0.11; do
     node tools/pqc.mjs piqro-hw/bin/www/piqro.wasm games/${g%:*}.pq piqro-hw/src/hw/game_blob.h T=${g#*:}
     firmware/build.sh && cp piqro-hw/build/piqro.hex piqro/bin/www/pico/${g%:*}.hex
   done
   ```

   The patch makes three changes:
   - `main.c` takes its program from `game_blob.h`.
   - Only `main.c` is compiled as C23. piqro needs it; the Pico SDK stays on its own standard.
   - The error screen skips characters outside the font.

   The `curl` line applies the VM and compiler fixes from
   [piqro-dev/piqro#1](https://github.com/piqro-dev/piqro/pull/1), so a broken or hostile program stops
   with an error instead of reading or writing outside its memory. The browser VM (`piqro.wasm`) doesn't
   have them yet: rebuilding it needs clang 19 or newer.

   Each build also writes `piqro.uf2`, which you can flash to a real Pico wired like `src/hw/main.c`.
   That is untested.

2. Build the emulator and copy it next to the page:

   ```sh
   cd emu && npm install && npm run build && cp dist/pico.js ../piqro/bin/www/pico/
   ```

3. Open `handheld.html?pico`. `?pico&raw` shows the panel while it is being drawn, flicker included.

`node emu/test-node.mjs <game.hex> <out-dir>` boots a firmware without a browser, presses A, reports
the frame rate and saves the screen as PNGs.

Colours differ a little from the browser VM, because the firmware decodes them its own way.

## Licence

MIT for the files in this repo; see [LICENSE](LICENSE) for the vendored emulator files. piqro itself
belongs to its authors.
