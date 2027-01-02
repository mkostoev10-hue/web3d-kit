import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { AnimationMixer } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { templates } from "../studio/catalog.mjs";
import { mergeModels } from "../studio/merge.mjs";
import { validateGLB } from "../studio/validate.mjs";

const read = (name) =>
	Uint8Array.from(readFileSync(new URL(name, import.meta.url))).buffer;
const cube = read("../fixtures/cube.glb");
const placement = { translation: [4, -1, 0], scale: 0.5, name: " <Куб>\0 " };

function unpack(buffer) {
	const file = Buffer.from(buffer);
	const end = 20 + file.readUInt32LE(12);
	const doc = JSON.parse(file.toString("utf8", 20, end));
	const bin = file.subarray(end + 8, end + 8 + doc.buffers[0].byteLength);
	return { doc, bin };
}

function edit(buffer, change, extra = Buffer.alloc(0)) {
	const { doc, bin } = unpack(buffer);
	const file = Buffer.from(buffer);
	change(doc);
	const length = bin.length + extra.length;
	doc.buffers[0].byteLength = length;
	const json = Buffer.from(JSON.stringify(doc));
	const padding = (n) => (4 - (n % 4)) % 4;
	const end = 20 + file.readUInt32LE(12);
	const out = Buffer.concat([
		file.subarray(0, 20),
		json,
		Buffer.alloc(padding(json.length), 32),
		file.subarray(end, end + 8),
		bin,
		extra,
		Buffer.alloc(padding(length)),
	]);
	out.writeUInt32LE(out.length, 8);
	out.writeUInt32LE(json.length + padding(json.length), 12);
	out.writeUInt32LE(length + padding(length), 20 + out.readUInt32LE(12));
	return out.buffer.slice(out.byteOffset, out.byteOffset + out.length);
}

test("default scenes join in traversal order, preserving inactive scenes and transforms", async () => {
	const model = edit(cube, (doc) => {
		doc.scene = 1;
		doc.scenes.push({ nodes: [2, 1] });
		doc.nodes.push(
			{ mesh: 0, translation: [2, 0, 0] },
			{ children: [3], translation: [-2, 0, 0] },
			{ mesh: 0, scale: [2, 2, 2], extras: { explode: [1, 0, 0] } },
		);
		doc.cameras = [
			{ type: "perspective", perspective: { yfov: 1, znear: 0.1 } },
		];
		doc.nodes[0].camera = 0;
	});
	const original = model.slice(0);
	const result = mergeModels(model, model);
	assert.deepEqual(model, original);
	const { doc } = unpack(result);
	assert.equal(doc.scene, 1);
	assert.deepEqual(
		doc.scenes.map((s) => s.nodes),
		[[0], [2, 1, 6, 5], [4]],
	);
	assert.equal(doc.nodes[4].camera, 1);
	assert.deepEqual(doc.nodes[7].extras, { explode: [1, 0, 0] });
	const { scene } = await new GLTFLoader().parseAsync(result, "");
	const positions = [];
	scene.traverse((node) => {
		if (node.isMesh)
			positions.push([node.matrixWorld.elements[12], node.scale.x]);
	});
	assert.deepEqual(positions, [
		[-2, 2],
		[2, 1],
		[-2, 2],
		[2, 1],
	]);
});

test("repeated placement wraps only the appended roots, and validates transforms", () => {
	const twice = mergeModels(cube, cube, placement);
	const { doc } = unpack(
		mergeModels(twice, cube, { ...placement, name: "🙂".repeat(100) }),
	);
	assert.deepEqual(doc.scenes[0].nodes, [0, 2, 4]);
	assert.deepEqual(doc.nodes[0], unpack(cube).doc.nodes[0]);
	assert.deepEqual(doc.nodes[2], {
		name: "Куб",
		children: [1],
		extras: { web3dModel: true },
		translation: [4, -1, 0],
		scale: [0.5, 0.5, 0.5],
	});
	assert.deepEqual(doc.nodes[4].children, [3]);
	assert.deepEqual(doc.nodes[4].extras, { web3dModel: true });
	assert.equal(doc.nodes[4].name, "🙂".repeat(80));
	const shared = edit(cube, (doc) => {
		doc.scenes.push({ nodes: [0] });
	});
	assert.throws(() => mergeModels(cube, shared, placement), /shares root/);
	assert.equal(validateGLB(mergeModels(cube, shared)).triangles, 24);
	for (const change of [
		{ scale: -1 },
		{ scale: 0 },
		{ scale: Infinity },
		{ translation: [0, 1] },
		{ translation: [0, 0, NaN] },
		{ translation: Array(3) },
		{ name: {} },
	])
		assert.throws(
			() => mergeModels(cube, cube, { ...placement, ...change }),
			/placement/,
		);
});

test("appending the same animated GLB keeps clips bound to the right instance", async () => {
	const rotor = read("../fixtures/rotor.glb");
	const result = mergeModels(rotor, rotor, placement);
	assert.equal(validateGLB(result, { playableOnly: true }).animations, 4);
	const { scene, animations } = await new GLTFLoader().parseAsync(result, "");
	const [first, second] = scene.children;
	assert.equal(first.userData.web3dModel, undefined);
	assert.equal(second.userData.web3dModel, true);
	const a = first.getObjectByName("Outer");
	const b = second.getObjectByName("Outer_1");
	const initial = a.quaternion.clone();
	assert.ok(b.quaternion.equals(initial));
	const mixer = new AnimationMixer(scene);
	mixer.clipAction(animations[2]).play();
	mixer.update(0.5);
	assert.ok(a.quaternion.equals(initial));
	assert.ok(!b.quaternion.equals(initial));
});

test("embedded textures, samplers and material extensions survive unaligned BIN lengths", () => {
	const source = read("../models/templates/sneaker.glb");
	const model = edit(
		source,
		(doc) => {
			doc.samplers = [{ wrapS: 33071 }];
			doc.textures[0].sampler = 0;
			doc.extensionsRequired = ["KHR_texture_transform"];
			doc.extensionsUsed = ["KHR_texture_transform", "KHR_materials_clearcoat"];
			const m = doc.materials[0];
			m.normalTexture = {
				index: 0,
				extensions: { KHR_texture_transform: { offset: [0, 1] } },
			};
			m.pbrMetallicRoughness.baseColorTexture = { index: 0 };
			m.extensions = {
				KHR_materials_clearcoat: { clearcoatTexture: { index: 0 } },
			};
		},
		Buffer.from([123]),
	);
	const original = unpack(model);
	const { doc, bin } = unpack(mergeModels(model, model));
	assert.deepEqual(doc.extensionsUsed, original.doc.extensionsUsed);
	assert.deepEqual(doc.extensionsRequired, original.doc.extensionsRequired);
	const m = doc.materials[original.doc.materials.length];
	assert.equal(m.normalTexture.index, 1);
	assert.equal(m.pbrMetallicRoughness.baseColorTexture.index, 1);
	assert.equal(m.extensions.KHR_materials_clearcoat.clearcoatTexture.index, 1);
	assert.deepEqual(doc.textures[1], { source: 1, sampler: 1 });
	assert.equal(
		doc.images[1].bufferView,
		original.doc.bufferViews.length + original.doc.images[0].bufferView,
	);
	const start = doc.bufferViews[original.doc.bufferViews.length].byteOffset;
	assert.equal(start % 4, 0);
	assert.deepEqual(bin.subarray(start), original.bin);
});

test("skin, joint and morph target references stay local to each copy", async () => {
	const count = unpack(cube).doc.accessors[0].count;
	const extra = Buffer.alloc(8 * count + 64);
	for (let i = 0; i < count; i++) extra[4 * count + 4 * i] = 255;
	for (let i = 0; i < 4; i++) extra.writeFloatLE(1, 8 * count + 20 * i);
	const model = edit(
		cube,
		(doc) => {
			const bufferView = doc.bufferViews.length;
			doc.bufferViews.push({
				buffer: 0,
				byteOffset: doc.buffers[0].byteLength,
				byteLength: extra.length,
			});
			const part = doc.meshes[0].primitives[0];
			const joints = { bufferView, type: "VEC4", componentType: 5121, count };
			part.attributes.JOINTS_0 = doc.accessors.push(joints) - 1;
			part.attributes.WEIGHTS_0 =
				doc.accessors.push({
					...joints,
					byteOffset: 4 * count,
					normalized: true,
				}) - 1;
			part.targets = [{ POSITION: 0 }];
			const inverseBindMatrices =
				doc.accessors.push({
					bufferView,
					type: "MAT4",
					componentType: 5126,
					count: 1,
					byteOffset: 8 * count,
				}) - 1;
			doc.nodes[0].skin = 0;
			doc.nodes.push({ name: "Joint" });
			doc.scenes[0].nodes.push(1);
			doc.skins = [{ joints: [1], skeleton: 1, inverseBindMatrices }];
		},
		extra,
	);
	const result = mergeModels(model, model);
	const { doc } = unpack(result);
	const offset = unpack(model).doc.accessors.length;
	assert.equal(
		doc.skins[1].inverseBindMatrices,
		offset + doc.skins[0].inverseBindMatrices,
	);
	assert.equal(doc.skins[1].skeleton, 3);
	assert.equal(doc.meshes[1].primitives[0].targets[0].POSITION, offset);
	const { scene } = await new GLTFLoader().parseAsync(result, "");
	assert.equal(scene.children[2].skeleton.bones[0], scene.children[3]);
});

test("all bundled templates can be added to Kino in sequence", () => {
	let result = read("../models/kino.glb");
	const totals = validateGLB(result);
	for (const { id } of templates) {
		const next = read(`../models/templates/${id}.glb`);
		const counts = validateGLB(next);
		for (const key of Object.keys(counts)) totals[key] += counts[key];
		result = mergeModels(result, next, placement);
	}
	assert.deepEqual(validateGLB(result), totals);
	assert.ok(
		unpack(result).doc.extensionsUsed.includes("KHR_materials_anisotropy"),
	);
});

test("both files must be local, supported and internally consistent", () => {
	const other = read("../models/templates/phone.glb");
	for (const [bad, message] of [
		[cube.slice(0, -1), /GLB/],
		[
			edit(cube, (d) => {
				d.buffers[0].uri = "https://example.org/private";
			}),
			/embedded/,
		],
		[
			edit(cube, (d) => {
				d.extensionsUsed = ["KHR_lights_punctual"];
			}),
			/extension/,
		],
		[
			edit(cube, (d) => {
				d.meshes[0].primitives[0].extensions = { KHR_materials_variants: {} };
			}),
			/extension/,
		],
		[
			edit(cube, (d) => {
				d.materials[0].normalTexture = { index: 0 };
			}),
			/references/,
		],
		[
			edit(cube, (d) => {
				d.meshes[0].primitives[0].targets = [{ POSITION: -1 }];
			}),
			/references/,
		],
	]) {
		assert.throws(() => mergeModels(bad, other), message);
		assert.throws(() => mergeModels(other, bad), message);
	}
});

test("Studio limits also apply to the combined GLB", () => {
	const many = edit(cube, (doc) => {
		doc.materials = Array(513).fill({});
	});
	const large = edit(cube, () => {}, Buffer.alloc(16 * 1024 * 1024));
	assert.throws(() => mergeModels(many, many), /complex/);
	assert.throws(() => mergeModels(large, large), /32 MiB/);
});
