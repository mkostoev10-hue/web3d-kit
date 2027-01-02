import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
	AnimationMixer,
	Mesh,
	MeshBasicMaterial,
	MeshPhysicalMaterial,
	MeshStandardMaterial,
	SkinnedMesh,
	Texture,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createParts, MAX_PARTS, validateParts } from "../studio/parts.mjs";

async function load(path) {
	const bytes = Uint8Array.from(readFileSync(new URL(path, import.meta.url)));
	const { scene, animations } = await new GLTFLoader().parseAsync(
		bytes.buffer,
		"",
	);
	const meshes = [];
	scene.traverse((node) => {
		if (node.isMesh) meshes.push(node);
	});
	return { scene, animations, meshes };
}

test("object edits are sparse, bounded, unique and detached from the input", () => {
	assert.deepEqual(validateParts(), []);
	const edits = [
		{ id: 0, visible: false, color: "#F0ab11", roughness: 0, metalness: 1 },
		{ id: 4095, x: -1000, y: 1000, rz: 360, rx: -360, scale: 0.01 },
	];
	const copy = validateParts(edits);
	assert.deepEqual(copy, edits);
	edits[0].visible = true;
	assert.equal(copy[0].visible, false);
	const limit = Array.from({ length: MAX_PARTS }, (_, id) => ({
		id,
		scale: 10,
	}));
	assert.deepEqual(validateParts(limit), limit);
	for (const invalid of [
		null,
		{},
		Array(1),
		[null],
		[[]],
		[{ id: 0 }],
		[edits[0], edits[0]],
		[...limit, { id: MAX_PARTS, visible: false }],
		...[
			{ id: -1 },
			{ id: 0.5 },
			{ id: "0" },
			{ id: 4096 },
			{ id: undefined },
			{ color: "#fff" },
			{ color: "red" },
			{ visible: 0 },
			{ x: "0" },
			{ z: NaN },
			{ y: -1001 },
			{ rz: 361 },
			{ rx: Infinity },
			{ ry: null },
			{ scale: 0 },
			{ scale: 10.01 },
			{ roughness: -0.1 },
			{ metalness: 1.1 },
			{ other: true },
			{ constructor: true },
			{ ["__proto__"]: true },
		].map((patch) => [{ id: 0, x: 1, ...patch }]),
	])
		assert.throws(() => validateParts(invalid), /object edit/);
});

test("editing one Kino surface leaves shared materials and other meshes alone", async () => {
	const { meshes } = await load("../models/kino.glb");
	const first = meshes[0];
	const shared = first.material;
	const other = meshes.find(
		(mesh) => mesh !== first && mesh.material === shared,
	);
	assert.ok(other);
	const parts = createParts(meshes);
	assert.match(parts.list[0].name, /Body.*Enamel/);
	assert.throws(() => validateParts([{ id: meshes.length, x: 1 }], parts.list));
	const color = shared.color.getHex();
	parts.apply([{ id: 0, visible: false }]);
	assert.equal(first.visible, false);
	assert.equal(first.material, shared);
	assert.equal(other.visible, true);
	parts.apply([{ id: 0, color: "#3377cc", roughness: 0, metalness: 1 }]);
	assert.equal(first.visible, true);
	assert.equal(first.material.color.getHex(), 0x3377cc);
	assert.equal(first.material.roughness, 0);
	assert.equal(first.material.metalness, 1);
	assert.equal(other.material, shared);
	assert.equal(other.material.color.getHex(), color);
	const copy = first.material;
	let released = 0;
	copy.addEventListener("dispose", () => released++);
	parts.apply([{ id: 0, color: "#664400" }]);
	assert.equal(first.material, copy);
	assert.equal(first.material.roughness, shared.roughness);
	assert.equal(first.material.metalness, shared.metalness);
	parts.apply([]);
	assert.equal(released, 1);
	assert.equal(first.material, shared);
	parts.dispose();
	assert.equal(released, 1);
});

test("global finish changes flow through sparse multi-material edits without owning textures", () => {
	const map = new Texture();
	const finish = new MeshPhysicalMaterial({ map, clearcoat: 0.2 });
	const unlit = new MeshBasicMaterial();
	const materials = [finish, unlit, finish];
	const mesh = new Mesh(undefined, materials);
	const parts = createParts([mesh, new Mesh(undefined, unlit)]);
	assert.throws(() => validateParts([{ id: 1, roughness: 0.3 }], parts.list));
	let released = 0;
	map.addEventListener("dispose", () => released++);
	parts.apply([{ id: 0, metalness: 0.5 }]);
	const copy = mesh.material[0];
	assert.equal(copy, mesh.material[2]);
	assert.equal(mesh.material[1], unlit);
	assert.equal(copy.map, map);
	parts.clear();
	assert.equal(mesh.material, materials);
	finish.color.set("#004455");
	finish.clearcoat = 1;
	finish.roughness = 0.7;
	parts.apply([{ id: 0, metalness: 0.5 }]);
	assert.equal(parts.list[0].color, "#004455");
	assert.equal(copy.color.getHex(), 0x004455);
	assert.equal(copy.clearcoat, 1);
	assert.equal(copy.roughness, 0.7);
	assert.equal(copy.metalness, 0.5);
	parts.clear();
	materials[0] = new MeshStandardMaterial();
	parts.apply([{ id: 0, color: "#345678" }]);
	assert.equal(mesh.material[0].type, "MeshStandardMaterial");
	assert.equal(mesh.material[1].color.getHex(), 0x345678);
	assert.notEqual(mesh.material[1], unlit);
	parts.dispose();
	assert.equal(mesh.material, materials);
	assert.equal(released, 0);
});

test("offsets, local rotations and uniform scale layer over the latest exploded pose", async () => {
	const { meshes } = await load("../fixtures/cube.glb");
	const [cube] = meshes;
	cube.position.set(1, 2, 3);
	cube.scale.set(1, 2, -3);
	cube.rotateY(0.5);
	const rotation = cube.quaternion.clone();
	const expected = cube
		.clone()
		.rotateX(Math.PI / 2)
		.rotateZ(-Math.PI / 4);
	const parts = createParts(meshes);
	const edits = [{ id: 0, x: 0.25, y: -1, z: 2, rx: 90, rz: -45, scale: 2 }];
	for (let frame = 0; frame < 3; frame++) {
		parts.clear();
		cube.position.x = 1 + frame;
		parts.apply(edits);
		assert.deepEqual(cube.position.toArray(), [1.25 + frame, 1, 5]);
		assert.deepEqual(cube.scale.toArray(), [2, 4, -6]);
		assert.ok(cube.quaternion.angleTo(expected.quaternion) < 1e-7);
	}
	parts.dispose();
	assert.deepEqual(cube.position.toArray(), [3, 2, 3]);
	assert.deepEqual(cube.scale.toArray(), [1, 2, -3]);
	assert.deepEqual(cube.quaternion.toArray(), rotation.toArray());
});

test("only clip targets and skinned hierarchies are locked against transforms", () => {
	const skin = new SkinnedMesh();
	const child = new Mesh();
	skin.add(child);
	const target = new Mesh();
	const meshes = [target, skin, child, new Mesh()];
	const { list } = createParts(meshes, { animated: new Set([target]) });
	for (const id of [0, 1, 2]) {
		assert.throws(() => validateParts([{ id, ry: 30 }], list));
		assert.doesNotThrow(() => validateParts([{ id, visible: false }], list));
	}
	assert.doesNotThrow(() => validateParts([{ id: 3, scale: 0.5 }], list));
});

test("editing a Rotor material does not disturb native clip playback", async () => {
	const { scene, animations, meshes } = await load("../fixtures/rotor.glb");
	const mixer = new AnimationMixer(scene);
	const outer = scene.getObjectByName("Outer");
	const start = outer.quaternion.clone();
	const parts = createParts(meshes, { animated: new Set([outer]) });
	mixer.clipAction(animations[0]).play();
	mixer.update(0.5);
	const pose = outer.quaternion.clone();
	assert.ok(pose.angleTo(start) > 0.01);
	parts.apply([{ id: 0, color: "#ff2222" }]);
	assert.deepEqual(outer.quaternion.toArray(), pose.toArray());
	mixer.update(0.5);
	assert.ok(outer.quaternion.angleTo(pose) > 0.01);
	parts.dispose();
});
