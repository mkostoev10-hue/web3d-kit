import assert from "node:assert/strict";
import test from "node:test";
import { describeMaps, packMaps, unpackMaps } from "../studio/maps.mjs";
import { readHDR, readImage } from "../studio/read-image.mjs";

const image = {
	slot: 0,
	width: 1,
	height: 1,
	format: "rgba8",
	pixels: Uint8Array.of(12, 34, 56, 255).buffer,
};
const hdr = {
	slot: "environment",
	width: 2,
	height: 1,
	format: "rgba16f",
	pixels: new ArrayBuffer(16),
};

test("texture payloads contain only decoded pixels and bounded slots", () => {
	const maps = [image, hdr];
	const info = describeMaps(maps);
	const packed = packMaps(maps);
	assert.equal(packed.length, 20);
	assert.deepEqual(unpackMaps(info, packed.buffer), maps);
	assert.throws(() => unpackMaps(info, packed.buffer.slice(1)));
	assert.throws(() =>
		unpackMaps([{ ...info[0], url: "https://invalid.invalid/" }], image.pixels),
	);
	assert.throws(() => describeMaps(maps, 32 * 1024 * 1024));
	assert.throws(() => describeMaps([image, image]));
	assert.throws(() =>
		describeMaps(Array.from({ length: 9 }, (_, slot) => ({ ...image, slot }))),
	);
	for (const patch of [
		{ slot: -1 },
		{ slot: "url" },
		{ slot: 4096 },
		{ width: NaN },
		{ height: -2 },
		{ height: 2049 },
		{ format: "rgba16f" },
		{ pixels: new Uint8Array(4) },
	])
		assert.throws(() => describeMaps([{ ...image, ...patch }]));
	assert.throws(() =>
		describeMaps([{ ...hdr, pixels: new Uint16Array(8).fill(0x7c00).buffer }]),
	);
});

const header = (y = 2, x = 4) =>
	new TextEncoder().encode(
		`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${y} +X ${x}\n`,
	);

test("RGBE accepts complete pixels and RLE scanlines and rejects corrupt or oversized panoramas", async () => {
	const flat = new Uint8Array([...header(), ...new Uint8Array(32).fill(128)]);
	const raw = await readHDR(flat);
	assert.equal(raw.pixels.byteLength, 64);
	assert.equal(raw.slot, "environment");
	const line = [2, 2, 0, 8, 136, 128, 136, 100, 136, 254, 136, 129];
	const packed = new Uint8Array([
		...header(4, 8),
		...Array(4).fill(line).flat(),
	]);
	const decoded = await readHDR(packed);
	assert.equal(decoded.width, 8);
	assert.equal(decoded.pixels.byteLength, 256);
	assert.equal(new Uint16Array(decoded.pixels)[3], 0x3c00);
	assert.doesNotThrow(() => describeMaps([decoded]));
	for (const invalid of [
		new Uint8Array(),
		header(1234, 2468),
		flat.slice(0, -1),
		packed.slice(0, -1),
		new Uint8Array([...header(4, 8), 2, 2, 0, 8, 0, ...line]),
		new Uint8Array([...header(4, 8), 2, 2, 0, 8, 255, ...line]),
		new Uint8Array([...header(4, 8), 2, 2, 0, 7, ...line]),
	])
		await assert.rejects(() => readHDR(invalid), /Radiance/);
	await assert.rejects(
		() => readImage(new File(["<svg/>"], "unsafe.png"), 0),
		/PNG/,
	);
});
