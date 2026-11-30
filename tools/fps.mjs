// Measure how many frames a second a game draws in piqro's browser VM (Node runs the same
// WebAssembly as the browser), and suggest its T (= frames per 1/60 s).
//   node fps.mjs <piqro.wasm> <game.pq> [seconds=3] [key=a]
// The key (up/down/left/right/a/b/none) is held down from the start, so `a` starts most games.
import fs from 'node:fs';
import { loadPiqro } from './piqro-wasm.mjs';

const [wasmPath, srcPath, seconds = '3', key = 'a'] = process.argv.slice(2);
if (!srcPath) {
	console.error('usage: node fps.mjs <piqro.wasm> <game.pq> [seconds=3] [key=a]');
	process.exit(2);
}

const EVERY = 2000;
// count frames by printing every EVERY presents (piqro's present() sends nothing out)
const source = 'var FPS_N = 0\n' + fs.readFileSync(srcPath, 'utf8').replace(/^(\s*)present\(\)/m,
	`$1present()\n$1FPS_N += 1\n$1if FPS_N > ${EVERY - 1}\n$1{\n$1\tFPS_N = 0\n$1\tprint('f')\n$1}`);
if (!source.includes('FPS_N += 1')) throw new Error(`no present() in ${srcPath}`);

// piqro's compiler writes into a fixed 2953-byte buffer, so the counter needs room left in the game
const probe = await loadPiqro(wasmPath);
const plain = fs.readFileSync(srcPath, 'utf8');
probe.exports.compile_and_export({ source: plain, length: plain.length });
const size = probe.posted.find(m => m.type === 'output')?.size ?? 0;
if (size > 2953 - 40) throw new Error(`${srcPath} is ${size} bytes; measuring needs about 40 of piqro's 2953 free`);

const stamps = [];
let stop = 0;
const { exports, memory, posted } = await loadPiqro(wasmPath, {
	onPrint: () => {
		stamps.push(performance.now());
		const state = posted.find(m => m.type === 'state');
		if (state && key !== 'none') new Uint8Array(memory.buffer)[state[`${key}KeyPtr`]] = 1;
		if (stamps.length > 1 && stamps.at(-1) - stamps[0] > seconds * 1000) new Uint8Array(memory.buffer)[stop] = 1;
	},
});
stop = exports.should_stop_ptr();
new Uint8Array(memory.buffer)[stop] = 0;
exports.compile_and_run({ source, length: source.length });

const error = posted.find(m => m.type === 'error');
if (error) {
	console.error(error.details);
	process.exit(1);
}
if (stamps.length < 3) throw new Error('the game drew too few frames to measure');
const fps = (EVERY * (stamps.length - 1)) / ((stamps.at(-1) - stamps[0]) / 1000);
console.log(`${Math.round(fps)} frames a second -> T = ${Math.round(fps / 60)}`);
