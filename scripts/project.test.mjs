import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
	captureFinish,
	matchingFinish,
	validateFinishes,
} from "../studio/finishes.mjs";
import {
	decodeProject,
	encodeProject,
	MAX_PROJECT_BYTES,
} from "../studio/project.mjs";

const buffer = Uint8Array.from(
	readFileSync(new URL("../fixtures/cube.glb", import.meta.url)),
).buffer;
const settings = {
	background: "#e1e9f5",
	color: "#FF622E",
	tint: true,
	metalness: 0,
	roughness: 0.5,
	clearcoat: 1,
	clearcoatRoughness: 0.12,
	light: 3,
	lightPreset: 2,
	azimuth: -180,
	elevation: 80,
	zoom: 0.5,
	explode: 0,
	scroll: false,
	spin: true,
	clip: 0,
	playing: false,
	speed: 2,
};
const pin = {
	point: [-0.4, 1, 0.2],
	title: "Линза",
	text: "<b>35 мм</b>\nf/2",
};
const data = { settings, hotspots: [pin], title: "Камера 📷" };
const file = encodeProject({ buffer, ...data });

// Build malformed metadata independently of the encoder's checks.
function withMetadata(value, padding = 0) {
	const json = new TextEncoder().encode(
		JSON.stringify(value) + " ".repeat(padding),
	);
	const bytes = new Uint8Array(12 + json.length + buffer.byteLength);
	bytes.set(new Uint8Array(file, 0, 8));
	new DataView(bytes.buffer).setUint32(8, json.length, true);
	bytes.set(json, 12);
	bytes.set(new Uint8Array(buffer), 12 + json.length);
	return bytes.buffer;
}

test("a project preserves UTF-8 captions, the full view and the original GLB", () => {
	assert.equal(MAX_PROJECT_BYTES, 33 * 1024 * 1024);
	assert.deepEqual(
		[...new Uint8Array(file, 0, 8)],
		[87, 69, 66, 51, 68, 0, 0, 1],
	);
	const offset = 12 + new DataView(file).getUint32(8, true);
	assert.deepEqual(file.slice(offset), buffer);
	const decoded = decodeProject(file);
	assert.deepEqual(decoded, { buffer, ...data });
	assert.deepEqual(encodeProject(decoded), file);
	const empty = {
		buffer,
		...data,
		hotspots: [],
		settings: { ...settings, rimColor: "#334455" },
	};
	assert.deepEqual(decodeProject(encodeProject(empty)), empty);
});

test("compositions preserve edited parts, model layout and camera stops without weakening v1", () => {
	const edits = {
		parts: [{ id: 0, color: "#3355ff", x: 0.6, ry: -15, visible: true }],
		tour: [
			{ azimuth: 179, elevation: 25, zoom: 1.32 },
			{ azimuth: -164, elevation: -15, zoom: 1.1 },
		],
	};
	const saved = encodeProject({ buffer, ...data, ...edits });
	assert.equal(new Uint8Array(saved)[7], 2);
	assert.deepEqual(decodeProject(saved), { buffer, ...data, ...edits });
	assert.throws(() => decodeProject(withMetadata({ ...data, ...edits })));
	const two = { ...edits, layout: [{ id: 1, x: 0.25, scale: 0.72, ry: -14 }] };
	assert.deepEqual(decodeProject(encodeProject({ buffer, ...data, ...two })), {
		buffer,
		...data,
		...two,
	});
	for (const patch of [
		{ parts: null },
		{ parts: [{ id: 0, color: "red" }] },
		{ layout: [{ id: 1, color: "#00ffff" }] },
		{ tour: [{ azimuth: 0, elevation: -90, zoom: 1 }] },
		{ tour: [], unknown: true },
	]) {
		assert.throws(() => encodeProject({ buffer, ...data, ...patch }));
		const bad = withMetadata({ ...data, ...patch });
		new Uint8Array(bad)[7] = 2;
		assert.throws(() => decodeProject(bad));
	}
});

test("rejects damaged headers, invalid UTF-8, malformed JSON and broken GLB bytes", () => {
	for (const bad of [
		null,
		false,
		{},
		new Uint8Array(file),
		buffer,
		file.slice(0, 11),
		file.slice(0, -1),
	])
		assert.throws(() => decodeProject(bad));
	for (const offset of [
		0,
		5,
		7,
		8,
		11,
		12,
		file.byteLength - buffer.byteLength,
	]) {
		const copy = file.slice(0);
		new Uint8Array(copy)[offset] ^= 255;
		assert.throws(() => decodeProject(copy));
	}
	const badText = file.slice(0);
	const bytes = new Uint8Array(badText);
	bytes[bytes.indexOf(0xd0, 12)] = 0xff;
	assert.throws(() => decodeProject(badText), /metadata/);
	assert.throws(() => decodeProject(withMetadata(data, 64 * 1024)), /project/);
	const badJSON = file.slice(0);
	new Uint8Array(badJSON)[12] = 91;
	assert.throws(() => decodeProject(badJSON), /metadata/);
	assert.throws(
		() => decodeProject(new ArrayBuffer(MAX_PROJECT_BYTES + 1)),
		/33 MiB/,
	);
	assert.throws(() => encodeProject({ ...data, buffer: file }), /GLB/);
});

test("a project requires known settings with valid types and model-compatible values", () => {
	for (const value of [NaN, Infinity, -Infinity])
		assert.throws(
			() =>
				encodeProject({
					buffer,
					...data,
					settings: { ...settings, clearcoat: value },
				}),
			/settings/,
		);
	const missing = { ...settings };
	delete missing.color;
	for (const value of [
		null,
		[],
		"view",
		missing,
		...[
			{ unknown: 1 },
			{ ["__proto__"]: {} },
			{ constructor: true },
			{ background: "#fff" },
			{ rimColor: null },
			{ tint: "true" },
			{ light: -0.1 },
			{ lightPreset: 3 },
			{ lightPreset: 0.25 },
			{ elevation: 81 },
			{ azimuth: -181 },
			{ zoom: "1" },
			{ roughness: -1 },
			{ metalness: 1.01 },
			{ explode: null },
			{ clearcoat: 2 },
			{ clearcoatRoughness: false },
			{ speed: 0.2 },
			{ clip: 1 },
			{ playing: true },
			{ spin: 1 },
		].map((patch) => ({ ...settings, ...patch })),
	]) {
		const invalid = { ...data, settings: value };
		assert.throws(() => encodeProject({ buffer, ...invalid }));
		assert.throws(() => decodeProject(withMetadata(invalid)));
	}
});

test("missing or invalid project names and hotspots fail on both read and write", () => {
	for (const patch of [
		{ title: undefined },
		{ title: 1 },
		{ title: "  " },
		{ title: "a".repeat(81) },
		{ hotspots: undefined },
		{ hotspots: null },
		{ hotspots: Array(13).fill(pin) },
		{ hotspots: [{ ...pin, point: [0, 1, 1001] }] },
		{ hotspots: [{ ...pin, text: {} }] },
		{ extra: true },
	]) {
		const invalid = { ...data, ...patch };
		assert.throws(() => encodeProject({ buffer, ...invalid }));
		assert.throws(() => decodeProject(withMetadata(invalid)));
	}
});

test("extended lighting is bounded, and cannot slip into a legacy header", () => {
	const lights = {
		lightAngle: -140,
		lightHeight: 4.4,
		shadow: 0,
		exposure: 1.25,
	};
	const extended = { ...data, settings: { ...settings, ...lights } };
	const enhanced = encodeProject({ buffer, ...extended });
	assert.equal(new Uint8Array(enhanced)[7], 2);
	assert.deepEqual(decodeProject(enhanced), { buffer, ...extended });
	assert.throws(() => decodeProject(withMetadata(extended)), /settings/);
	for (const patch of [
		{ lightAngle: 181 },
		{ lightHeight: -9 },
		{ shadow: 1.01 },
		{ exposure: 0 },
		{ exposure: "1" },
		{ shadow: null },
	]) {
		const invalid = { ...data, settings: { ...settings, ...patch } };
		assert.throws(() => encodeProject({ buffer, ...invalid }), /lighting/);
		const bad = withMetadata(invalid);
		new Uint8Array(bad)[7] = 2;
		assert.throws(() => decodeProject(bad), /lighting/);
	}
});

test("finish options preserve material and wheel colors but omit camera and playback", () => {
	const first = captureFinish(settings, "Copper");
	const original = captureFinish(
		{ ...settings, tint: false, rimColor: "#8899AA" },
		"Factory",
	);
	const finishes = [first, original];
	assert.equal(first.rimColor, null);
	assert.equal(Object.hasOwn(first, "azimuth"), false);
	assert.equal(Object.hasOwn(first, "playing"), false);
	assert.equal(
		matchingFinish(finishes, { ...settings, color: "#ff622e", zoom: 2 }),
		0,
	);
	assert.equal(
		matchingFinish(finishes, { ...settings, rimColor: "#000000" }),
		-1,
	);
	const enhanced = { ...data, finishes };
	const bytes = encodeProject({ ...enhanced, buffer });
	assert.equal(new Uint8Array(bytes)[7], 2);
	assert.deepEqual(decodeProject(bytes), { buffer, ...enhanced });
	assert.throws(() => decodeProject(withMetadata(enhanced)));
});

test("finish options reject duplicate names and materials, invalid fields and excess choices", () => {
	const first = captureFinish(settings, "Copper");
	for (const finishes of [
		null,
		{},
		[null],
		[true],
		[{}],
		[first, { ...first, label: "Different name" }],
		[first, { ...first, label: " copper ", roughness: 0.1 }],
		Array.from({ length: 6 }, (_, i) => ({
			...first,
			label: String(i),
			roughness: i / 10,
		})),
		...[
			{ label: "" },
			{ label: "a".repeat(33) },
			{ label: "a\nb" },
			{ color: "red" },
			{ rimColor: "url(external)" },
			{ roughness: -1 },
			{ clearcoat: "0" },
			{ tint: 1 },
			{ metalness: null },
			{ clearcoatRoughness: 1.01 },
			{ spin: true },
		].map((patch) => [{ ...first, ...patch }]),
	]) {
		assert.throws(() => validateFinishes(finishes), /finish|material/i);
		const malformed = withMetadata({ ...data, finishes });
		new Uint8Array(malformed)[7] = 2;
		assert.throws(() => decodeProject(malformed));
	}
});

test("pixel blocks round-trip before the GLB and never hide a malformed file", () => {
	const map = {
		slot: 0,
		width: 2,
		height: 1,
		format: "rgba8",
		pixels: Uint8Array.of(1, 2, 3, 4, 5, 6, 7, 8).buffer,
	};
	const scene = { buffer, ...data, maps: [map] };
	const file = encodeProject(scene);
	assert.equal(new Uint8Array(file)[7], 2);
	assert.deepEqual(decodeProject(file), scene);
	assert.deepEqual(file.slice(-buffer.byteLength), buffer);
	assert.throws(() => encodeProject({ ...scene, maps: [map, map] }));
	const corrupt = withMetadata({
		...data,
		maps: [{ slot: 0, format: "rgba8", width: 20, height: 40 }],
	});
	new Uint8Array(corrupt)[7] = 2;
	assert.throws(() => decodeProject(corrupt));
});
