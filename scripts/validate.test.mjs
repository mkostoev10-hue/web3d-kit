import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { validateGLB } from "../studio/validate.mjs";

const read = (name) =>
	Uint8Array.from(readFileSync(new URL(name, import.meta.url))).buffer;
const cube = read("../fixtures/cube.glb");

// Change one property at a time while keeping the surrounding GLB well formed.
function edit(change, extra = Buffer.alloc(0)) {
	const file = Buffer.from(cube);
	const end = 20 + file.readUInt32LE(12);
	const doc = JSON.parse(file.toString("utf8", 20, end));
	const bin = Buffer.concat([file.subarray(end + 8), extra]);
	doc.buffers[0].byteLength = bin.length;
	change(doc, bin);
	const json = Buffer.from(JSON.stringify(doc));
	const padding = (n) => (4 - (n % 4)) % 4;
	const out = Buffer.concat([
		file.subarray(0, 20),
		json,
		Buffer.alloc(padding(json.length), 32),
		file.subarray(end, end + 8),
		bin,
		Buffer.alloc(padding(bin.length)),
	]);
	const size = json.length + padding(json.length);
	out.writeUInt32LE(out.length, 8);
	out.writeUInt32LE(size, 12);
	out.writeUInt32LE(bin.length + padding(bin.length), 20 + size);
	return out.buffer.slice(out.byteOffset, out.byteOffset + out.length);
}

test("accepts Blender and Three.js GLBs and counts scene instances", () => {
	assert.deepEqual(validateGLB(cube), {
		triangles: 12,
		meshes: 1,
		materials: 1,
		animations: 0,
		textures: 0,
	});
	assert.equal(validateGLB(read("../models/kino.glb")).triangles, 45040);
	const twice = edit((doc) => {
		doc.nodes.push({ mesh: 0 });
		doc.scenes.push({ nodes: [0, 1] });
		doc.scene = 1;
	});
	assert.equal(validateGLB(twice).triangles, 24);
});

test("clip times, channels and sample counts are checked before decoding", () => {
	function animated(change = () => {}) {
		return edit((doc, bin) => {
			const offset = bin.length - 80;
			bin.writeFloatLE(1, offset + 4);
			const view =
				doc.bufferViews.push({
					buffer: 0,
					byteOffset: offset,
					byteLength: 80,
				}) - 1;
			const input =
				doc.accessors.push({
					bufferView: view,
					type: "SCALAR",
					componentType: 5126,
					count: 2,
				}) - 1;
			const output =
				doc.accessors.push({
					bufferView: view,
					byteOffset: 8,
					type: "VEC3",
					componentType: 5126,
					count: 2,
				}) - 1;
			const sampler = { input, output };
			const channel = { sampler: 0, target: { node: 0, path: "translation" } };
			const clip = { channels: [channel], samplers: [sampler] };
			doc.animations = [clip];
			change({
				clip,
				channel,
				sampler,
				doc,
				bin,
				offset,
				values: doc.accessors[output],
			});
		}, Buffer.alloc(80));
	}
	assert.equal(validateGLB(animated()).animations, 1);
	const unbound = animated(({ channel }) => {
		delete channel.target.node;
	});
	assert.equal(validateGLB(unbound).animations, 1);
	assert.equal(validateGLB(unbound, { playableOnly: true }).animations, 0);
	const single = animated(({ doc, sampler, values }) => {
		doc.accessors[sampler.input].count = values.count = 1;
	});
	assert.equal(validateGLB(single, { playableOnly: true }).animations, 0);
	assert.equal(
		validateGLB(
			animated(({ sampler, values }) => {
				sampler.interpolation = "CUBICSPLINE";
				values.count = 6;
			}),
		).animations,
		1,
	);
	for (const change of [
		({ channel }) => {
			channel.target.node = 999;
		},
		({ channel }) => {
			channel.target.path = "color";
		},
		({ clip }) => {
			clip.parameters = {};
		},
		({ clip }) => {
			clip.channels.push(clip.channels[0]);
		},
		({ values }) => {
			values.count = 1;
		},
		({ sampler }) => {
			sampler.interpolation = "cubic";
		},
		({ sampler }) => {
			sampler.interpolation = "CUBICSPLINE";
		},
		({ doc, sampler }) => {
			doc.accessors[sampler.input].normalized = true;
		},
		({ bin, offset }) => {
			bin.writeFloatLE(0, offset + 4);
		},
		({ bin, offset }) => {
			bin.writeFloatLE(-1, offset);
		},
	])
		assert.throws(() => validateGLB(animated(change)));
});

test("bad magic, chunk types, boundaries, text and oversized input are rejected", () => {
	for (const offset of [
		0,
		4,
		8,
		12,
		16,
		20,
		20 + new DataView(cube).getUint32(12, true),
	]) {
		const copy = cube.slice(0);
		new Uint8Array(copy)[offset] ^= 255;
		assert.throws(() => validateGLB(copy), /GLB/);
	}
	assert.throws(() => validateGLB(cube.slice(0, 13)), /GLB/);
	assert.throws(
		() => validateGLB(new ArrayBuffer(32 * 1024 * 1024 + 1)),
		/32 MiB/,
	);
});

test("resources must be embedded, even when unused; errors do not echo inputs", () => {
	const marker = "local-test-name";
	for (const uri of ["https://example.org/", "../", "data:image/png;base64,"]) {
		for (const change of [
			(doc) => {
				doc.images = [{ uri: uri + marker }];
			},
			(doc) => {
				doc.buffers[0].uri = uri + marker;
			},
		]) {
			assert.throws(
				() => validateGLB(edit(change)),
				(e) => e.message.includes("embedded") && !e.message.includes(marker),
			);
		}
	}
});

test("invalid views, accessors, meshes, indices and scene trees fail before rendering", () => {
	for (const change of [
		(doc) => {
			doc.bufferViews[0].byteOffset = -1;
		},
		(doc) => {
			doc.bufferViews[0].byteStride = 3;
		},
		(doc) => {
			doc.bufferViews[0].byteLength = 99999;
		},
		(doc) => {
			doc.accessors[0].count = Number.MAX_SAFE_INTEGER;
		},
		(doc) => {
			doc.accessors[1].sparse = {};
		},
		(doc) => {
			doc.extensionsUsed = ["KHR_draco_mesh_compression"];
		},
		(doc) => {
			doc.extensions = null;
		},
		(doc) => {
			doc.meshes[0].primitives[0].attributes.POSITION = 99;
		},
		(_doc, bin) => {
			bin.writeFloatLE(Number.NaN, 0);
		},
		(doc, bin) => {
			bin.writeUInt16LE(42, doc.bufferViews[3].byteOffset);
		},
		(doc) => {
			doc.nodes[0].children = [0];
		},
		(doc) => {
			doc.nodes.push({ children: [2] }, { children: [1] });
		},
		(doc) => {
			doc.scenes[0].nodes = [];
		},
	])
		assert.throws(() => validateGLB(edit(change)), /GLB/, change.toString());
});

test("embedded PNG textures are counted and dimension limits are checked before decoding", () => {
	const png = Buffer.from(
		"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
		"base64",
	);
	const textured = () =>
		edit((doc, bin) => {
			const i =
				doc.bufferViews.push({
					buffer: 0,
					byteOffset: bin.length - png.length,
					byteLength: png.length,
				}) - 1;
			doc.images = [{ mimeType: "image/png", bufferView: i }];
			doc.textures = [{ source: 0 }];
		}, png);
	assert.equal(validateGLB(textured()).textures, 1);
	png.writeUInt32BE(4097, 16);
	assert.throws(() => validateGLB(textured()), /complex/);
});
