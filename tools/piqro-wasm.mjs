// Loads piqro's own build (bin/www/piqro.wasm) in Node with the same host functions as bin/www/worker.js.
import fs from 'node:fs';

export async function loadPiqro(wasmPath, { onPrint = () => {} } = {}) {
	const module = await WebAssembly.compile(fs.readFileSync(wasmPath));
	const dec = new TextDecoder();
	const enc = new TextEncoder();
	const posted = [];
	let memory;
	const cstr = p => { const m = new Uint8Array(memory.buffer); let e = p; while (m[e]) e++; return dec.decode(m.slice(p, e)); };

	const env = {
		atof: p => Number(cstr(p)),
		fmodf: (x, y) => Math.fround(x % y),
		sinf: Math.sin, cosf: Math.cos, tanf: Math.tan, asinf: Math.asin, acosf: Math.acos, atanf: Math.atan,
		powf: Math.pow, logf: Math.log, log10f: Math.log10,
		js_post_message: m => posted.push(m),
		rt_print: p => onPrint(cstr(p)),
		js_obj: () => ({}),
		js_set_int: (o, k, v) => { o[cstr(k)] = v; },
		js_set_string: (o, k, v) => { o[cstr(k)] = cstr(v); },
		js_get_int: (o, k) => o[cstr(k)],
		js_get_string: (o, k, out) => {
			const b = enc.encode(o[cstr(k)]);
			const m = new Uint8Array(memory.buffer, out, b.length + 1);
			m.set(b);
			m[b.length] = 0;
		},
		js_get: (o, k) => o[cstr(k)],
	};
	// anything else the module imports (printf-style logging, alerts) is not needed here
	for (const imp of WebAssembly.Module.imports(module)) {
		if (imp.kind === 'function' && !(imp.name in env)) env[imp.name] = () => 0;
	}

	const instance = await WebAssembly.instantiate(module, { env });
	memory = instance.exports.memory;
	instance.exports.init();
	return { exports: instance.exports, memory, posted };
}

// NAME=value replaces the first `var NAME = ...` line of a game, e.g. T=0.08 for the slower hardware
export function setVars(source, sets, name = 'game') {
	for (const set of sets) {
		const [key, value] = set.split('=');
		const re = new RegExp(`^var ${key} = .*$`, 'm');
		if (!re.test(source)) throw new Error(`no "var ${key} = ..." line in ${name}`);
		source = source.replace(re, `var ${key} = ${value}`);
	}
	return source;
}
