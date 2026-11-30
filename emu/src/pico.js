// The piqro handheld, emulated: an RP2040 (rp2040js) running the real piqro firmware,
// wired to an ILI9341 screen model on SPI1 and six buttons on GPIO 2-7, as in src/hw/main.c.
import { ConsoleLogger, LogLevel, Simulator } from 'rp2040js';
import { bootromB1 } from '../vendor/bootrom.ts';
import { loadHex } from '../vendor/intelhex.ts';

// pins from src/hw/main.c and lcd_set_pins(16, 18, 17, 10, 11)
const PIN_DC = 16;
const BUTTON_PINS = { left: 2, right: 3, up: 4, down: 5, a: 6, b: 7 };
const CYCLE_NANOS = 8; // 125 MHz system clock

// Just the parts of an ILI9341 the firmware uses: CASET / PASET / RAMWR / MADCTL.
// Pixels land in the firmware's own 240 x 320 coordinates, so the picture is shown the way the game draws it.
export class ILI9341 {
	constructor(width = 240, height = 320) {
		this.width = width;
		this.height = height;
		this.pixels = new Uint16Array(width * height);   // what the panel shows right now
		this.frame = new Uint16Array(width * height);    // the last frame that was drawn completely
		this.madctl = 0;
		this.cmd = 0;
		this.args = [];
		this.x0 = 0; this.x1 = width - 1;
		this.y0 = 0; this.y1 = height - 1;
		this.x = 0; this.y = 0;
		this.hi = -1;
		this.fullScreenFills = 0; // piqro clears the whole screen once per frame
	}

	get bgr() {
		return (this.madctl & 0x08) !== 0;
	}

	command(c) {
		this.cmd = c;
		this.args.length = 0;
		this.hi = -1;
		if (c === 0x2c) {
			this.x = this.x0;
			this.y = this.y0;
			if (this.x0 === 0 && this.y0 === 0 && this.x1 === this.width - 1 && this.y1 === this.height - 1) {
				// a full-screen fill is piqro's clear(): the previous frame is complete
				this.frame.set(this.pixels);
				this.fullScreenFills++;
			}
		}
	}

	data(b) {
		switch (this.cmd) {
			case 0x2a:
			case 0x2b: {
				this.args.push(b);
				if (this.args.length === 4) {
					const start = (this.args[0] << 8) | this.args[1];
					const end = (this.args[2] << 8) | this.args[3];
					if (this.cmd === 0x2a) { this.x0 = start; this.x1 = end; } else { this.y0 = start; this.y1 = end; }
				}
				break;
			}
			case 0x36:
				this.madctl = b;
				break;
			case 0x2c: {
				if (this.hi < 0) {
					this.hi = b;
					return;
				}
				if (this.x < this.width && this.y < this.height) {
					this.pixels[this.y * this.width + this.x] = (this.hi << 8) | b;
				}
				this.hi = -1;
				if (++this.x > this.x1) {
					this.x = this.x0;
					if (++this.y > this.y1) this.y = this.y0;
				}
				break;
			}
		}
	}
}

export function createPico(hexText) {
	const sim = new Simulator();
	const mcu = sim.rp2040;
	const clock = sim.clock;
	// rp2040js warns about every peripheral it doesn't model (USB here); only show real errors
	mcu.logger = new ConsoleLogger(LogLevel.Error);
	mcu.loadBootrom(bootromB1);
	loadHex(hexText, mcu.flash, 0x10000000);

	const lcd = new ILI9341();
	const spi = mcu.spi[1];
	const dc = mcu.gpio[PIN_DC];

	// each byte takes as long as the firmware's SPI clock needs to shift it out
	let pending = 0;
	const done = clock.createAlarm(() => spi.completeTransmit(pending));
	spi.onTransmit = value => {
		if (dc.outputValue) lcd.data(value); else lcd.command(value);
		const hz = spi.clockFrequency || 31.25e6;
		pending = 0;
		done.schedule((8 * 1e9) / hz);
	};

	// buttons pull their pin to ground when pressed
	for (const pin of Object.values(BUTTON_PINS)) mcu.gpio[pin].setInputValue(true);
	const setButton = (name, down) => mcu.gpio[BUTTON_PINS[name]].setInputValue(!down);

	mcu.core.PC = 0x10000000;

	// run until the emulated clock reaches `target` nanos or the wall-clock deadline passes
	function runUntil(target, deadline = Infinity) {
		while (clock.nanos < target && performance.now() < deadline) {
			for (let i = 0; i < 20000 && clock.nanos < target; i++) {
				if (mcu.core.waiting) {
					clock.tick(Math.max(CYCLE_NANOS, Math.min(clock.nanosToNextAlarm, target - clock.nanos)));
				} else {
					clock.tick(mcu.core.executeInstruction() * CYCLE_NANOS);
				}
			}
		}
	}

	return { mcu, clock, lcd, setButton, runUntil };
}

// Browser: keep the emulated clock in step with the wall clock. If the browser can't keep up,
// the device simply runs slower than a real one; `speed` reports how much (1 = real time).
export function startPico(hexText) {
	const pico = createPico(hexText);
	const { lcd } = pico;
	const stats = { speed: 0 };
	let wall = performance.now();
	let window0 = { wall, nanos: 0 };

	// At ~5 frames a second a quick tap can start and end between two input reads, and the game
	// never sees it. Keep each press down until two clears have passed, so at least one read saw it.
	const pressedAt = {};
	const releaseLater = new Set();
	function press(name, down) {
		if (down) {
			releaseLater.delete(name);
			pressedAt[name] = lcd.fullScreenFills;
			pico.setButton(name, true);
		} else {
			releaseLater.add(name);
		}
	}

	function slice() {
		const now = performance.now();
		const behind = Math.min(now - wall, 100) * 1e6; // never try to catch up more than 100 ms
		wall = now;
		pico.runUntil(pico.clock.nanos + behind, now + 30); // leave the rest of the frame for drawing and input
		for (const name of releaseLater) {
			if (lcd.fullScreenFills >= pressedAt[name] + 2) {
				pico.setButton(name, false);
				releaseLater.delete(name);
			}
		}
		if (now - window0.wall > 1000) {
			stats.speed = (pico.clock.nanos - window0.nanos) / 1e6 / (now - window0.wall);
			window0 = { wall: now, nanos: pico.clock.nanos };
		}
		requestAnimationFrame(slice);
	}
	requestAnimationFrame(slice);

	return { ...pico, press, stats };
}
