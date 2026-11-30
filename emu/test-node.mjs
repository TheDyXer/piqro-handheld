// Headless check of the emulated handheld: boot the firmware, report frame rate and emulation
// speed, press A, and save the screen as PNGs.   node test-node.mjs <piqro.hex> <out-dir>
import fs from 'node:fs';
import zlib from 'node:zlib';
import { createPico } from './src/pico.js';

const [hexPath, outDir] = process.argv.slice(2);
const pico = createPico(fs.readFileSync(hexPath, 'utf8'));
const { lcd, clock } = pico;

function savePng(file) {
	const { width: w, height: h, frame: pixels } = lcd;
	const raw = Buffer.alloc((w * 3 + 1) * h);
	for (let y = 0; y < h; y++) {
		raw[y * (w * 3 + 1)] = 0;
		for (let x = 0; x < w; x++) {
			const p = pixels[y * w + x];
			let r = ((p >> 11) & 31) * 255 / 31, g = ((p >> 5) & 63) * 255 / 63, b = (p & 31) * 255 / 31;
			if (lcd.bgr) [r, b] = [b, r];
			raw.set([r, g, b], y * (w * 3 + 1) + 1 + x * 3);
		}
	}
	const chunk = (type, data) => {
		const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
		const td = Buffer.concat([Buffer.from(type), data]);
		const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(td));
		return Buffer.concat([len, td, crc]);
	};
	const ihdr = Buffer.alloc(13);
	ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr.set([8, 2, 0, 0, 0], 8);
	fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
		chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}

function run(seconds, label) {
	const fills0 = lcd.fullScreenFills;
	const t0 = performance.now();
	pico.runUntil(clock.nanos + seconds * 1e9);
	const wall = (performance.now() - t0) / 1000;
	const frames = lcd.fullScreenFills - fills0;
	console.log(`${label}: ${seconds}s emulated in ${wall.toFixed(2)}s wall (speed ${(seconds / wall).toFixed(2)}x), ` +
		`${frames} frames = ${(frames / seconds).toFixed(1)} fps, pc=0x${pico.mcu.core.PC.toString(16)}`);
}

run(1, 'boot');
savePng(`${outDir}/pico-boot.png`);
run(1, 'waiting');
pico.setButton('a', true);
run(0.4, 'A held');
pico.setButton('a', false);
run(2, 'playing');
savePng(`${outDir}/pico-playing.png`);
