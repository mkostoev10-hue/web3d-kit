// Rebuild the original, texture-free templates with node scripts/design-a.mjs.
import { mkdirSync, writeFileSync } from "node:fs";
import { Mesh, Scene, Vector3 } from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import {
	mergeGeometries,
	mergeVertices,
} from "three/addons/utils/BufferGeometryUtils.js";
import { car } from "./design-a/car.mjs";

import { house } from "./design-a/house.mjs";
import { speaker } from "./design-a/speaker.mjs";
import { turntable } from "./design-a/turntable.mjs";
import { watch } from "./design-a/watch.mjs";

// GLTFExporter needs an asynchronous Blob reader in Node.
globalThis.FileReader = class {
	async readAsArrayBuffer(blob) {
		this.result = await blob.arrayBuffer();
		this.onloadend();
	}
};

// Each assembly moves as a unit. Batch its surfaces by finish.
// No textures, so dropping UV seams also saves duplicate vertices.
function batch(group) {
	const batches = new Map();
	for (const obj of group.children) {
		obj.updateMatrix();
		const geo = obj.geometry;
		geo.applyMatrix4(obj.matrix);
		geo.deleteAttribute("uv");
		if (geo.index === null)
			geo.setIndex(
				Array.from({ length: geo.attributes.position.count }, (_, i) => i),
			);
		const list = batches.get(obj.material) ?? [];
		list.push(geo);
		batches.set(obj.material, list);
	}
	group.clear();
	for (const [mat, list] of batches) {
		const merged = mergeVertices(mergeGeometries(list), 1e-6);
		if (!merged.attributes.position.array.every(Number.isFinite))
			throw Error("Invalid coordinates");
		// The poles of rounded surfaces can collapse to a single point.
		const { position } = merged.attributes;
		const { array } = merged.index;
		const a = new Vector3(),
			b = new Vector3(),
			c = new Vector3();
		const indices = [];
		for (let i = 0; i < array.length; i += 3) {
			a.fromBufferAttribute(position, array[i]);
			b.fromBufferAttribute(position, array[i + 1]);
			c.fromBufferAttribute(position, array[i + 2]);
			if (b.sub(a).cross(c.sub(a)).lengthSq() > 0)
				indices.push(array[i], array[i + 1], array[i + 2]);
		}
		if (indices.length !== array.length) merged.setIndex(indices);
		const result = new Mesh(merged, mat);
		result.name = `${mat.name}_${group.name}`;
		group.add(result);
	}
}

const target = new URL("../models/templates/", import.meta.url);
mkdirSync(target, { recursive: true });
for (const [id, make] of Object.entries({
	watch,
	car,
	house,
	turntable,
	speaker,
})) {
	const scene = new Scene();
	make(scene);
	for (const group of scene.children) batch(group);
	let triangles = 0;
	scene.traverse((object) => {
		if (object.isMesh) triangles += object.geometry.index.count / 3;
	});
	if (
		!triangles ||
		!scene
			.getObjectsByProperty("isMesh", true)
			.some((m) => m.name.startsWith("Paint"))
	)
		throw Error("No tintable surfaces");
	const buffer = await new GLTFExporter().parseAsync(scene, { binary: true });
	writeFileSync(new URL(`${id}.glb`, target), new Uint8Array(buffer));
	console.log(
		id,
		`${scene.children.length} assemblies,`,
		`${triangles} triangles,`,
		`${buffer.byteLength} bytes`,
	);
}
