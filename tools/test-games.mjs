// Logic checks for the games, run in piqro's own VM under Node.
//   node tools/test-games.mjs <piqro.wasm>
// Each check compiles a copy of a game with print() lines added, holds keys through the VM's key
// bytes, and reads the prints back. Exits 1 if any check fails.
import fs from 'node:fs';
import { loadPiqro } from './piqro-wasm.mjs';

const wasm = process.argv[2];
if (!wasm) {
	console.error('usage: node tools/test-games.mjs <piqro.wasm>');
	process.exit(2);
}
const game = name => fs.readFileSync(new URL(`../games/${name}.pq`, import.meta.url), 'utf8');

// add `every`-frame prints of `values` after the main loop's present()
function trace(source, every, values) {
	const out = 'var FN = 0\n' + source.replace(/^(\s*)present\(\)/m, (_, i) =>
		`${i}present()\n${i}FN += 1\n${i}if (FN % ${every}) == 0\n${i}{\n` + values.map(v => `${i}\tprint(${v})\n`).join('') + `${i}}`);
	if (out === 'var FN = 0\n' + source) throw new Error('no present() to trace after');
	return out;
}

// run until `count` prints; keys(n) says which keys are held after n prints
async function run(source, count, keys = () => ['a']) {
	const prints = [];
	const vm = await loadPiqro(wasm, {
		onPrint: s => {
			prints.push(parseFloat(s));
			const mem = new Uint8Array(vm.memory.buffer);
			const state = vm.posted.find(m => m.type === 'state');
			const held = keys(prints.length);
			if (state) for (const k of ['up', 'down', 'left', 'right', 'a', 'b']) mem[state[`${k}KeyPtr`]] = held.includes(k) ? 1 : 0;
			if (prints.length >= count) mem[stop] = 1;
		},
	});
	const stop = vm.exports.should_stop_ptr();
	new Uint8Array(vm.memory.buffer)[stop] = 0;
	vm.exports.compile_and_run({ source, length: source.length });
	const error = vm.posted.find(m => m.type === 'error');
	if (error) throw new Error(error.details);
	return prints;
}

async function size(source) {
	const vm = await loadPiqro(wasm);
	vm.exports.compile_and_export({ source, length: source.length });
	const error = vm.posted.find(m => m.type === 'error');
	if (error) throw new Error(error.details);
	return vm.posted.find(m => m.type === 'output').size;
}

const checks = {
	async 'every game fits in one QR code (2953 bytes)'() {
		for (const name of ['blockfall', 'rally', 'noodle']) {
			const n = await size(game(name));
			if (n > 2953) return `${name} is ${n} bytes`;
		}
	},

	async 'noodle eats the dot in front of it, grows to 4, then dies at the wall'() {
		const src = game('noodle').replace('\tST = 1\n\tfood()\n', '\tST = 1\n\tfood()\n\tFX = 12\n\tFY = 12\n');
		if (!src.includes('FX = 12')) return 'could not place the food';
		const p = await run(trace(src, 4000, ['ST', 'LEN', 'SC']), 3 * 80, n => (n < 8 ? ['a'] : []));
		const rows = [];
		for (let i = 0; i < p.length; i += 3) rows.push(p.slice(i, i + 3));
		if (!rows.some(([st, len, sc]) => st == 1 && len == 4 && sc == 1)) return 'it never grew to 4 with 1 point';
		if (!rows.at(-1).every((v, i) => v == [0, 4, 1][i])) return `it did not end at the wall: ${rows.at(-1)}`;
	},

	async 'rally: both paddles hit the ball and both sides score'() {
		const p = await run(trace(game('rally'), 3000, ['VY', 'P', 'C']), 3 * 1500);
		let you = 0, console = 0, prev = 0;
		for (let i = 0; i < p.length; i += 3) {
			// a hit flips the ball and speeds it up 7%; a new serve resets it to exactly 3
			if (prev < 0 && p[i] > 0 && p[i] > -prev) console++;
			if (prev > 0 && p[i] < 0 && -p[i] > prev) you++;
			prev = p[i];
		}
		const [P, C] = p.slice(-2);
		if (!you || !console || !P || !C) return `hits: you ${you}, console ${console}; score ${P}-${C}`;
	},
};

let failed = 0;
for (const [name, check] of Object.entries(checks)) {
	const problem = await check().catch(e => e.message);
	console.log(`${problem ? 'FAIL' : 'ok  '} ${name}${problem ? ': ' + problem : ''}`);
	if (problem) failed++;
}
process.exit(failed ? 1 : 0);
