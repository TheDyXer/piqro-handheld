# AGENTS.md

Notes for AI coding agents working on this repo (Claude Code reads them through `CLAUDE.md`). They are
plain enough for people too. The README explains what the project is and how it works; this file is
about working on it without breaking things.

## How this repo was made

Everything here was written by an AI coding agent (Claude, in Claude Code) in November 2026, directed
and reviewed by the repo owner. What was checked, and how:

- **Games:** each compiles under piqro's 2,953-byte limit (`tools/pqc.mjs`). Scripted runs in Chrome
  and in Node: blockfall clears lines and scores, turns at the wall and ends; rally serves, bounces off
  both paddles and scores, with the ball measured at 180–193 px/s against the 180 intended; noodle
  eats, grows and dies at a wall (a Node test that puts food in its path).
- **Pico firmware:** the patch applies to a fresh clone of Losy001/piqro, and `firmware/build.sh`
  builds it. Every game's firmware boots in the emulator, starts on A and plays (`emu/test-node.mjs`).
- **Memory safety:** the firmware includes the VM and compiler fixes from
  [piqro-dev/piqro#1](https://github.com/piqro-dev/piqro/pull/1). That PR's AddressSanitizer test passes
  with all three games: each runs 300,000 steps without an error, and thousands of damaged copies of it
  run with no bad memory access. The browser VM (`piqro.wasm`) does not have the fixes yet.
- **Page:** both modes and the game picker, on desktop and phone widths; a tap moves a piece exactly
  one column in both modes.

**Not checked:** real hardware (no Pico was flashed), scanning a game's QR code with a phone, and long
play sessions. Treat anything marked untested as untested.

## Commands

Run from the repo root, with piqro cloned to `piqro/` (see the README). Node 24 or newer.

| What | Command |
|---|---|
| Compile + size check | `node tools/pqc.mjs piqro/bin/www/piqro.wasm games/x.pq out.h [T=0.1]` (fails over 2,953 bytes) |
| Frame rate → `T` | `node tools/fps.mjs piqro/bin/www/piqro.wasm games/x.pq [seconds] [key]` |
| Logic tests | `node tools/test-games.mjs piqro/bin/www/piqro.wasm` (run after every game change) |
| Play locally | `cp web/handheld.html games/*.pq piqro/bin/www/ && python web/serve.py piqro/bin/www` |
| Emulator bundle | `cd emu && npm install && npm run build` → `emu/dist/pico.js` |
| Firmware | `PIQRO=... PICO_SDK_PATH=... PICO_TOOLCHAIN_PATH=... firmware/build.sh` (game in `src/hw/game_blob.h` first) |
| Firmware smoke test | `node emu/test-node.mjs game.hex out-dir` (boot, press A, frame rate, PNGs) |

`tools/piqro-wasm.mjs` loads `piqro.wasm` in Node with the same host functions as piqro's
`worker.js`. Use it for logic tests: compile a copy of the game with `print(...)` lines added, run it
with `compile_and_run`, and read the prints in `onPrint`. Buttons are bytes in WebAssembly memory:
the `state` message (in `posted`) has `aKeyPtr`, `leftKeyPtr` and so on; write 1 to hold one. The VM
loop only stops when you write 1 to the byte at `should_stop_ptr()`, so do that from `onPrint`.

## piqro's language: what trips you up

All of these were confirmed by running code:

- **No operator precedence, and it works right to left.** `2 * 3 + 4` is 14 and `0 - 5 + 1` is -6.
  Bracket every expression that mixes operators.
- **Unary minus takes everything after it.** Write `0 - x`, not `-x`, inside expressions.
- **`&&` and `||` evaluate both sides.** Never guard an array index with `&&`; use nested `if`s.
- **Array elements start as `null`, and `null` counts as true in `if`.** Fill an array with 0 before
  reading it (see `start()` in blockfall and noodle).
- **A procedure that returns a value must be used in an expression.** Called as a plain statement, its
  value stays on the VM's stack, and the program eventually crashes.
- **The Pico firmware is stricter than the browser VM.** With the fixes from piqro-dev/piqro#1, these
  stop with an error on the Pico but may seem to work in the browser:
  - keeping an array made inside a procedure in a global or in an outer array
  - using the result of a procedure that returns nothing, inside another procedure
  - subscripting a string

  Avoid all three, and check new games in both modes.
- **`repeat until c { }` checks `c` before each pass**, so it can run zero times. `forever { }` is the
  main loop and must end with `present()`.
- Numbers are 32-bit floats; `print` shows them as `%f` (`3.000000`). Strings use single quotes.
- `<`, `>`, `<=`, `!=` and `==` all work.
- **No clock and no random numbers.** Count time in frames (see below). For randomness the games keep
  their own state, `R = ((R * 75) + 74) % 65537`, and add 1 to `R` every frame while waiting for A,
  so each game starts differently.

Built-ins: `clear()`, `present()`, `back(c)`, `fore(c)`, `color(r, g, b)`, `line(x0, y0, x1, y1)`,
`rect`, `fill_rect(x, y, w, h)`, `put(x, y)`, `circle(x, y, r)`, `fill_circle`, `text(x, y, size, 'str')`
(8 × 8 font times `size`), `line_width`, `print`, maths (`abs`, `floor`, `ceil`, `sqrt`, `sin`... `pow`,
`log`), and `left_key()`, `right_key()`, `up_key()`, `down_key()`, `a_key()`, `b_key()` (1 while held;
compare with last frame to catch a press). The screen is 240 × 320 with (0, 0) at the top left. The
games only use `fill_rect` and `text`; the others are untested on the Pico firmware.

**Colours** are one byte: `(r << 5) | (g << 3) | b`, with r and g 0–7 and b 0–3, as `color(r, g, b)`
computes it. Green's top bit overlaps red's lowest and bit 2 does nothing, so a value like `4` is
black. The Pico firmware decodes the byte its own way, so look at both modes before settling a colour.

## Timing: the `T` value

Each game starts with `var T = ...` (frames per 1/60 s on a desktop browser) and `var U = 1 / T`
(1/60 s ticks per frame). Everything that moves adds `speed * U` per frame, so speeds are in pixels
(or cells) per tick. Keep `T` as a plain `var T = number` line near the top: the firmware build
replaces it (`pqc.mjs ... T=0.125`).

- Browser `T`: `tools/fps.mjs` result, rounded down about 15% (Node is faster than Chrome). Then check
  in Chrome by timing something you can see, such as a ball's pixels per second on the canvas.
- Pico `T`: build the firmware once with any `T`, run `emu/test-node.mjs`, and use its frame rate / 60.
- At 5–8 frames a second on the Pico, each frame is about 10 ticks. Things move in big jumps, so test
  collisions as a line being crossed between frames (see rally's paddles), not as being inside a box.
- A frame's cost depends on how much it draws. Big `repeat` loops in the drawing code slow frames down
  (blockfall's 200-cell well is why its `T` is lowest).

## Adding a game

1. `games/<name>.pq`: a header comment with the controls, then `T` and `U`. A starts the game; show
   "PRESS A" while waiting.
2. Give it its own name and look. Don't recreate a specific existing game (its name, characters, art
   or levels); a game in a familiar genre is fine.
3. Keep it under 2,953 bytes. Comments and blank lines are free.
4. Set its browser `T` and its Pico `T` as above, and add a check for its logic to `tools/test-games.mjs`.
5. Add it to `GAMES` in `web/handheld.html`, to both tables in the README and to the firmware loop.

## Things to keep

- **This repo holds no piqro code.** piqro has no licence, so link to it instead of copying it.
- **The page's security:** `?game=` reaches the page's HTML only URL-encoded (`KEEP`), and error text
  is set with `textContent`. Keep both.
- **The firmware patch is against Losy001/piqro commit `79aa044`.** If it stops applying, rebuild it
  from that fork, keeping the same three changes (see the README). The safety fixes are not in this
  repo: the README's recipe takes them from the piqro-dev/piqro#1 commit. Once that PR is merged and
  reaches the fork, drop the `curl` line.
- **When testing in a browser,** bust the cache (`?r=2`). Copy edited games into `piqro/bin/www/` after
  every edit: a stale copy there once looked like a timing bug.
- **No personal data:** no hostnames, IPs, local paths, keys or names in anything committed.
