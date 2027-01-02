import assert from "node:assert/strict";
import test from "node:test";
import {
	playTour,
	sampleTour,
	shotPosition,
	tourDuration,
	validateTour,
} from "../studio/tour.mjs";

const a = { azimuth: 170, elevation: -80, zoom: 0.5 };
const b = { azimuth: -170, elevation: 80, zoom: 2 };
const c = { azimuth: -80, elevation: 12.75, zoom: 1.2 };

test("camera tours accept up to eight independent, bounded views", () => {
	assert.deepEqual(validateTour([]), []);
	const shots = Array(8).fill(c);
	shots[0] = { ...a, azimuth: -180 };
	shots[1] = { ...b, azimuth: 180 };
	const clean = validateTour(shots);
	assert.deepEqual(clean, shots);
	clean[2].zoom = 0.75;
	assert.equal(clean[3].zoom, 1.2);
	assert.equal(c.zoom, 1.2);
});

test("rejects malformed shots, stray settings and out-of-range values", () => {
	for (const value of [undefined, null, {}, Array(1), Array(9).fill(a)])
		assert.throws(() => validateTour(value), /camera/);
	for (const invalid of [
		null,
		[],
		{ ...a, spin: true },
		{ ...a, label: "x".repeat(49) },
		{ ...a, label: [] },
		{ ...a, ms: 0 },
		{ ...a, ms: 8001 },
		{ ...a, ms: "1400" },
		{ azimuth: 0, elevation: 0 },
		{ ...a, azimuth: "170" },
		{ ...a, azimuth: NaN },
		{ ...a, azimuth: 180.01 },
		{ ...a, azimuth: -181 },
		{ ...a, elevation: Infinity },
		{ ...a, elevation: 81 },
		{ ...a, elevation: -81 },
		{ ...a, zoom: true },
		{ ...a, zoom: 0.49 },
		{ ...a, zoom: 2.01 },
	])
		assert.throws(() => validateTour([a, invalid]), /shot 2/);
});

test("samples each stop exactly and eases across the shortest arc in both directions", () => {
	assert.equal(sampleTour([], 0), null);
	assert.throws(() => sampleTour([a, b], NaN), /progress/);
	assert.deepEqual(sampleTour([a], 1), a);
	assert.deepEqual(sampleTour([a, b], -1), a);
	assert.deepEqual(sampleTour([a, b, c], 0.5), b);
	assert.deepEqual(sampleTour([a, b, c], 2), c);
	assert.deepEqual(sampleTour([a, b], 0.5), {
		azimuth: 180,
		elevation: 0,
		zoom: 1.25,
	});
	const quarter = sampleTour([a, b], 0.25);
	assert.ok(quarter.azimuth > 170 && quarter.azimuth < 175);
	assert.deepEqual(quarter, sampleTour([b, a], 0.75));
	assert.equal(sampleTour([b, a], 0.25).azimuth, -quarter.azimuth);
	assert.equal(sampleTour([a, b, c], 0.75).azimuth, -125);
	for (let i = 0; i <= 100; i++)
		validateTour([sampleTour([a, b, c, a], i / 100)]);
});

test("named shots use the destination travel time for playback and scrolling", () => {
	const shots = validateTour([
		{ ...a, label: "Start", ms: 5500 },
		{ ...b, ms: 1000, label: "B" },
		{ ...c, ms: 3000 },
	]);
	assert.equal(tourDuration(shots), 4000);
	assert.deepEqual(sampleTour(shots, 0.25), b);
	assert.deepEqual(sampleTour(shots, 0.625), sampleTour([b, c], 0.5));
	assert.equal(shotPosition(shots, 0.625), 1.5);
	assert.equal(shotPosition(shots, 1), 2);
	assert.deepEqual(sampleTour(shots, 1), c);
});

function clock(t) {
	const pending = new Map();
	const reduced = { matches: false };
	let id = 0;
	const mocks = {
		matchMedia: () => reduced,
		requestAnimationFrame(callback) {
			pending.set(id, callback);
			return id++;
		},
		cancelAnimationFrame: (key) => pending.delete(key),
	};
	for (const [name, mock] of Object.entries(mocks)) {
		const original = globalThis[name];
		globalThis[name] = mock;
		t.after(() => {
			if (original === undefined) delete globalThis[name];
			else globalThis[name] = original;
		});
	}
	return {
		reduced,
		pending,
		tick(now) {
			assert.equal(pending.size, 1);
			const [callback] = pending.values();
			pending.clear();
			callback(now);
		},
	};
}

test("playback follows elapsed time, snapshots the tour and ends exactly once", (t) => {
	const { pending, tick } = clock(t);
	const shots = [a, b, c];
	const events = [];
	const stop = playTour(shots, {
		onFrame: (view, progress) => events.push([view, progress]),
		onEnd: () => events.push("end"),
	});
	shots.pop();
	tick(0);
	tick(1800);
	tick(4000);
	stop();
	assert.deepEqual(events, [[a, 0], [b, 0.5], [c, 1], "end"]);
	assert.equal(pending.size, 0);
});

test("cancel is idempotent before the first tick and inside a frame", (t) => {
	const { pending, tick } = clock(t);
	const stop = playTour([a, b], { onFrame: assert.fail, onEnd: assert.fail });
	stop();
	stop();
	assert.equal(pending.size, 0);
	const cancel = playTour([a, b], {
		onFrame: () => cancel(),
		onEnd: assert.fail,
	});
	tick(0);
	assert.equal(pending.size, 0);
});

test("reduced motion and short tours finish without requesting animation", (t) => {
	const { reduced, pending, tick } = clock(t);
	const events = [];
	const callbacks = {
		onFrame: (view) => events.push(view),
		onEnd: () => events.push("end"),
	};
	playTour([], callbacks)();
	playTour([a], callbacks)();
	assert.deepEqual(events, ["end", a, "end"]);
	assert.equal(pending.size, 0);
	events.length = 0;
	playTour([a, b], callbacks);
	tick(100);
	reduced.matches = true;
	tick(200);
	assert.deepEqual(events, [a, b, "end"]);
	assert.equal(pending.size, 0);
	events.length = 0;
	const stop = playTour([a, b], callbacks);
	assert.deepEqual(events, [b, "end"]);
	assert.equal(pending.size, 0);
	stop();
});
