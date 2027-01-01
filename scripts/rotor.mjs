// Original Web3D Kit kinetic sculpture (MIT). Rebuild with node scripts/rotor.mjs.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import * as T from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { validateGLB } from "../studio/validate.mjs";

const turn = 2 * Math.PI;
const scene = new T.Scene();
const finish = (name, color, metalness, roughness) =>
	new T.MeshStandardMaterial({ name, color, metalness, roughness });
const orange = finish("Finish", 0xff470b, 0.28, 0.26);
const steel = finish("Steel", 0xcbd2db, 0.91, 0.25);
const chrome = finish("Chrome", 0xebeff7, 0.98, 0.15);
const carbon = finish("Carbon", 0x222a38, 0.72, 0.33);
const enamel = finish("Enamel", 0xfff2df, 0.15, 0.3);

function assembly(parent, name, offset = 0) {
	const group = new T.Group();
	group.name = name;
	if (offset) group.userData.explode = [0, 0, offset];
	parent.add(group);
	return group;
}
const rotor = assembly(scene, "Rotor");
rotor.scale.setScalar(0.001); // millimetres to glTF metres
const outer = assembly(rotor, "Outer", -60);
const gimbal = assembly(rotor, "Gimbal");
const turbine = assembly(rotor, "Turbine", 60);
const impeller = assembly(turbine, "Impeller");
const hub = assembly(impeller, "Hub");
const bellows = assembly(impeller, "Bellows");

// Machine each rim from a radiused rectangular profile, about local Z.
function rim(group, material, inside, outside, width, bevel, z = 0) {
	const profile = [];
	const steps = bevel > 1 ? 2 : 1;
	for (let corner = 0; corner < 4; corner++) {
		const x = corner === 0 || corner === 3 ? outside - bevel : inside + bevel;
		const y = (corner < 2 ? 1 : -1) * (width / 2 - bevel);
		for (let step = 0; step <= steps; step++) {
			const a = ((corner + step / steps) * turn) / 4;
			profile.push(
				new T.Vector2(x + bevel * Math.cos(a), y + bevel * Math.sin(a)),
			);
		}
	}
	profile.push(profile[0]);
	const mesh = new T.Mesh(
		new T.LatheGeometry(
			profile,
			outside > 70 ? 96 : outside > 30 ? 72 : 32,
		).rotateX(turn / 4),
		material,
	);
	mesh.position.z = z;
	group.add(mesh);
}

function bearing(group, radius, angle) {
	for (const [material, r, start, end, edges] of [
		[steel, 5, -25, 2, 32],
		[carbon, 8, -17, -12, 32],
		[chrome, 9, -21, -17, 32],
		[carbon, 9, -1, 1, 32],
		[steel, 7, 1, 2.2, 32],
		[carbon, 3.5, 2.2, 2.4, 6],
	]) {
		const shape = new T.CylinderGeometry(r, r, end - start, edges);
		shape.translate(0, radius + (start + end) / 2, 0).rotateZ(angle);
		group.add(new T.Mesh(shape, material));
	}
}

rim(outer, orange, 86, 100, 21, 3);
rim(outer, carbon, 84, 87, 15, 1);
rim(gimbal, steel, 62, 76, 19, 2.6);
rim(gimbal, carbon, 71, 76.4, 10, 1);
rim(gimbal, orange, 74, 76.6, 3, 0.5);
rim(turbine, carbon, 44, 54, 18, 2);
rim(turbine, steel, 51, 54.3, 10, 1);
rim(turbine, orange, 42, 45, 13, 1.4);
for (const sign of [-1, 1]) {
	bearing(outer, 100, (sign * turn) / 4);
	bearing(gimbal, 76, sign > 0 ? 0 : turn / 2);
	rim(outer, chrome, 98, 100.25, 1.6, 0.4, sign * 6);
	rim(gimbal, chrome, 65, 66.5, 1, 0.2, sign * 9.3);
	rim(turbine, chrome, 47, 51, 2, 0.6, sign * 8.5);
}

// Inlaid dial marks on both faces.
for (let i = 0; i < 72; i++) {
	const major = i % 6 === 0;
	for (const z of [-10.5, 10.5]) {
		const mark = new T.BoxGeometry(major ? 2.2 : 0.9, major ? 7 : 3, 0.2);
		mark.translate(0, major ? 93 : 95, z).rotateZ((i / 72) * turn);
		outer.add(new T.Mesh(mark, enamel));
	}
}

// Swept blades twist from the shaft out to the shroud.
for (let i = 0; i < 12; i++) {
	const blade = new T.BoxGeometry(1, 1, 1, 4, 9, 1);
	const p = blade.attributes.position;
	for (let j = 0; j < p.count; j++) {
		const t = p.getY(j) + 0.5;
		const s = p.getX(j);
		const radius = 12 + 30 * t;
		const a = (i / 12) * turn + 0.53 * t * t - 0.49 * s;
		p.setXYZ(
			j,
			radius * Math.cos(a),
			radius * Math.sin(a),
			12 * s + p.getZ(j) * 1.6,
		);
	}
	blade.computeVertexNormals();
	impeller.add(new T.Mesh(blade, steel));
}
rim(impeller, carbon, 6, 16, 17, 2);
rim(impeller, chrome, 12, 15, 1.6, 0.5, 8.2);
for (let i = 0; i < 4; i++) rim(bellows, steel, 5, 10, 2.4, 0.8, 1.3 + i * 2.5);
bellows.position.z = 7;
rim(hub, carbon, 3, 14, 4, 1, -1);
const cap = new T.SphereGeometry(12, 48, 18).scale(1, 1, 0.65);
hub.add(new T.Mesh(cap, orange));
hub.position.z = 17;

// Batch only stationary surfaces of the same assembly and finish.
for (const part of [outer, gimbal, turbine, impeller, hub, bellows]) {
	const batches = new Map();
	for (const mesh of [...part.children]) {
		if (!mesh.isMesh) continue;
		mesh.updateMatrix();
		const geometry = mesh.geometry.applyMatrix4(mesh.matrix);
		geometry.deleteAttribute("uv");
		const list = batches.get(mesh.material) ?? [];
		list.push(geometry);
		batches.set(mesh.material, list);
		mesh.removeFromParent();
	}
	for (const [material, geometries] of batches)
		part.add(new T.Mesh(mergeGeometries(geometries), material));
}

const rotation = (x, y, z) =>
	new T.Quaternion().setFromEuler(new T.Euler(x, y, z, "ZXY"));
function clip(name, duration) {
	const orbit = name === "Orbit";
	const times = Array.from({ length: 65 }, (_, i) => (duration * i) / 64);
	const frames = times.map((time) => {
		const a = ((time % duration) / duration) * turn;
		const sway = Math.sin(a);
		const pulse = Math.sin(a) ** 2;
		const frame = rotation(
			-0.77 + 0.18 * sway,
			0,
			-0.68 + (orbit ? a : 0.38 * sway),
		);
		// Both hinge axes follow the outer frame, keeping the axles connected.
		const middle = frame
			.clone()
			.multiply(rotation(1.41 - (orbit ? a : pulse), 0, 0));
		const inner = middle
			.clone()
			.multiply(rotation(0, -0.7 + (orbit ? 2 * a : 1.4 * sway), 0));
		return {
			"Outer.quaternion": frame,
			"Gimbal.quaternion": middle,
			"Turbine.quaternion": inner,
			"Impeller.quaternion": rotation(
				0,
				0,
				(orbit ? -4 * a : 2 * a) - 0.5 * sway,
			),
			...(!orbit && {
				"Hub.position": new T.Vector3(0, 0, 17 + 14 * pulse),
				"Bellows.scale": new T.Vector3(1, 1, 1 + 1.4 * pulse),
			}),
		};
	});
	const tracks = Object.entries(frames[0]).map(([path, first]) => {
		const [node, property] = path.split(".");
		scene.getObjectByName(node)[property].copy(first);
		assert.ok(first.equals(frames.at(-1)[path]));
		const Track = first.isQuaternion
			? T.QuaternionKeyframeTrack
			: T.VectorKeyframeTrack;
		return new Track(
			path,
			times,
			frames.flatMap((f) => f[path].toArray()),
		);
	});
	return new T.AnimationClip(name, duration, tracks);
}

// GLTFExporter reads the binary Blob asynchronously in Node.
globalThis.FileReader = class {
	async readAsArrayBuffer(blob) {
		this.result = await blob.arrayBuffer();
		this.onloadend();
	}
};
const animations = [clip("Orbit", 8), clip("Pulse", 4)];
const buffer = await new GLTFExporter().parseAsync(scene, {
	binary: true,
	animations,
});
const stats = validateGLB(buffer);
assert.equal(stats.animations, 2);
writeFileSync(
	new URL("../fixtures/rotor.glb", import.meta.url),
	new Uint8Array(buffer),
);
console.log("Rotor", stats, buffer.byteLength, "bytes");
