// Original procedural model, MIT. Dimensions in mm, glTF transforms in metres.
import * as T from "three";
import {
	box,
	disc,
	finish,
	mesh,
	panel,
	part,
	ring,
	sides,
	tau,
} from "./geometry.mjs";

const enamel = finish("PaintBody", 0x165560, 0.3, 0.34);
const rubber = finish("Butyl", 0x151419, 0.04, 0.64);
const black = finish("Absorber", 0x060708, 0.04, 0.85);
const graphite = finish("Graphite", 0x27292d, 0.52, 0.36);
const trim = finish("Anodized", 0x535153, 0.78, 0.22);
const brass = finish("Champagne", 0xe5a368, 0.85, 0.23);
const copper = finish("Copper", 0xce6b32, 0.72, 0.35);
const low = -56,
	high = 92;

function contour(w, h, r) {
	const points = [[w / 2, 0]];
	for (let i = 0; i < 4; i++) {
		const x = (i === 0 || i === 3 ? 1 : -1) * (w / 2 - r);
		const y = (i < 2 ? 1 : -1) * (h / 2 - r);
		for (let j = 0; j <= 12; j++) {
			const a = ((i + j / 12) * tau) / 4;
			points.push([x + r * Math.cos(a), y + r * Math.sin(a)]);
		}
	}
	return points;
}

function oval(w, h, cy, power = 2) {
	return Array.from({ length: 96 }, (_, i) => {
		const a = (tau * i) / 96,
			x = Math.cos(a),
			y = Math.sin(a);
		const d = (Math.abs(x) ** power + Math.abs(y) ** power) ** (-1 / power);
		return [w * d * x, cy + h * d * y];
	});
}

// Match successive contours to form the cabinet, cutout walls and horn.
function loft(group, mat, sections, flip = false) {
	const count = sections[0][0].length;
	const { geometry } = panel(
		group,
		mat,
		count,
		sections.length - 1,
		(u, v) => {
			const [points, z] = sections[Math.round(v * (sections.length - 1))];
			return [...points[Math.round(u * count) % count], z];
		},
		flip,
	);
	// Share normals across the profile seam so the lacquer reflects continuously.
	const { normal } = geometry.attributes;
	const a = new T.Vector3(),
		b = new T.Vector3();
	for (let i = 0; i < normal.count; i += count + 1) {
		a.fromBufferAttribute(normal, i)
			.add(b.fromBufferAttribute(normal, i + count))
			.normalize();
		normal.setXYZ(i, a.x, a.y, a.z);
		normal.setXYZ(i + count, a.x, a.y, a.z);
	}
}

function shell(group, mat, rows, flip = false) {
	loft(
		group,
		mat,
		rows.map(([w, h, r, z]) => [contour(w, h, r), z]),
		flip,
	);
}

function plate(group, mat, outline, z, holes = [], rear = false) {
	const points = (loop) =>
		loop.map(([x, y]) => new T.Vector2(rear ? -x : x, y));
	const shape = new T.Shape(points(outline));
	shape.holes = holes.map((hole) => new T.Path(points(hole)));
	const geo = new T.ShapeGeometry(shape);
	if (rear) geo.rotateY(Math.PI);
	mesh(group, mat, geo, 0, 0, z);
}

function turn(group, mat, y, profile, n = 96, x = 0) {
	return mesh(
		group,
		mat,
		new T.LatheGeometry(
			profile.map(([r, z]) => new T.Vector2(r, z)),
			n,
		).rotateX(Math.PI / 2),
		x,
		y,
	);
}

function screw(group, x, y, z) {
	turn(
		group,
		trim,
		y,
		[
			[4, z - 1],
			[3.9, z - 0.35],
			[3.45, z],
			[3.1, z],
			[1.6, z],
		],
		20,
		x,
	);
	disc(group, black, x, y, z - 0.3, 1.85, 0.36, 6);
	disc(group, graphite, x, y, z - 1.1, 4.3, 0.56, 20);
}

function cabinet(group) {
	shell(group, enamel, [
		[184, 326, 32, -100],
		[185, 327, 33, -99],
		[190, 330, 34, -85],
		[201, 336, 36, -44],
		[208, 338, 37, -5],
		[211, 338, 38, 28],
		[212, 338, 38, 65],
		[212, 338, 38, 86],
		[211, 337, 37.5, 87.2],
		[209, 335, 36.5, 88],
	]);
	shell(
		group,
		black,
		[
			[155, 294, 21, -100],
			[178, 305, 24, 88],
		],
		true,
	);
	shell(group, rubber, [
		[155, 294, 21, -100],
		[184, 326, 32, -100],
	]);
	shell(group, rubber, [
		[209, 335, 36.5, 88],
		[178, 305, 24, 88],
	]);
	shell(group, graphite, [
		[207, 333, 35.5, 88],
		[207, 333, 35.5, 90],
		[178, 305, 24, 90],
	]);
}

function baffle(group) {
	const woofer = oval(77, 77, low),
		tweeter = oval(68, 44, high, 2.65);
	const holes = [woofer, tweeter];
	shell(group, enamel, [
		[209, 335, 36.5, 90],
		[211, 337, 37.5, 90.7],
		[212, 338, 38, 92],
		[212, 338, 38, 98],
		[211, 337, 37.5, 103],
		[208, 334, 36, 108.5],
		[203, 329, 33.5, 112.5],
		[196, 322, 30, 115],
		[187, 313, 25.5, 116],
		[184, 310, 24, 116],
	]);
	plate(group, enamel, contour(184, 310, 24), 116, holes);
	plate(group, rubber, contour(209, 335, 36.5), 90, holes, true);
	for (const hole of holes)
		loft(group, black, [
			[hole, 116],
			[hole, 90],
		]);
}

function plinth(group) {
	group.rotation.x = -Math.PI / 2;
	shell(group, black, [
		[144, 167, 22, -173],
		[144, 167, 22, -169],
	]);
	plate(group, black, contour(144, 167, 22), -169);
	shell(group, trim, [
		[162, 182, 28, -174],
		[163, 183, 28, -173],
		[162, 182, 28, -172],
		[144, 167, 22, -172],
	]);
	shell(group, graphite, [
		[148, 168, 20, -180],
		[154, 174, 23, -179.7],
		[160, 180, 26, -177],
		[160, 180, 26, -174],
	]);
	plate(group, rubber, contour(148, 168, 20), -180, [], true);
	for (const x of sides)
		for (const y of sides) {
			disc(group, rubber, x * 58, y * 69, -183, 12, 6, 32);
			disc(group, trim, x * 58, y * 69, -181, 12.5, 2, 32);
		}
}

function woofer(group) {
	// Slotted cast basket, magnet and vented pole piece.
	disc(group, graphite, 0, low, 47, 41, 26, 56);
	disc(group, trim, 0, low, 60.5, 42, 4, 56);
	disc(group, rubber, 0, low, 33.5, 39, 2, 56);
	disc(group, trim, 0, low, 32, 23, 3, 56);
	disc(group, black, 0, low, 30, 9, 1, 32);
	for (let i = 0; i < 6; i++) {
		const a = (tau * (i + 0.5)) / 6,
			s = Math.sin(a),
			c = Math.cos(a);
		box(group, graphite, 53 * s, low + 53 * c, 86, 18, 6, 60, 2).rotation.set(
			-0.59,
			0,
			-a,
			"ZXY",
		);
		screw(group, 83 * s, low + 83 * c, 121.7);
	}
	turn(
		group,
		graphite,
		low,
		[
			[67, 112],
			[71, 104],
			[74, 104],
			[76, 108],
			[76, 116],
			[89, 116],
			[89, 118],
			[88.9, 119],
			[87.2, 120.3],
			[86.5, 120.4],
			[79, 120.4],
			[77.6, 120.1],
			[75.7, 117],
			[71, 116],
			[67, 112],
		],
		128,
	);
	turn(
		group,
		black,
		low,
		[
			[89, 116],
			[90, 116],
			[90, 117],
			[89.5, 118],
			[89, 118],
		],
		128,
	);
	turn(
		group,
		trim,
		low,
		[
			[89, 118.8],
			[88.85, 119.25],
			[87.5, 120.36],
			[87.15, 120.42],
		],
		128,
	);
	turn(
		group,
		brass,
		low,
		[
			[78, 120.34],
			[77.5, 120.29],
			[76.15, 118.3],
			[76, 117.4],
		],
		128,
	);
	// Asymmetric half-roll surround and the spun diaphragm.
	turn(
		group,
		rubber,
		low,
		[
			[75.9, 116.2],
			[75.8, 117.7],
			[75, 118.5],
			[74, 118.6],
			[73.5, 119.5],
			[72.4, 121.4],
			[70.5, 123.2],
			[68, 124.3],
			[65.8, 124.4],
			[63.4, 123.6],
			[61.6, 122.1],
			[60.1, 119.5],
			[59.4, 117.1],
			[59, 115.7],
			[58, 114.7],
			[57, 114.5],
			[56.5, 114.1],
			[56.2, 113.3],
		],
		128,
	);
	const profile = [
		[57, 113.65],
		[56.2, 113.52],
		[55.1, 113.3],
		[54.4, 113.25],
		[53.3, 112.8],
		[52.7, 112.2],
		[52.4, 112.1],
		[52, 112.3],
		[51.7, 112.4],
		[51.4, 112.2],
		[51.2, 111.8],
		[50.8, 111.46],
		[50.1, 111.3],
		[49.8, 111.55],
		[49.5, 111.55],
		[49.1, 111.19],
		[48.8, 110.86],
		[47.5, 110.35],
		[45, 109.3],
		[41, 107.5],
		[37, 105.3],
		[33, 102.8],
		[29, 99.8],
		[25, 96.1],
		[21, 92],
		[17, 87],
		[15, 84],
	];
	// Shallow swept ribs pressed into the conical diaphragm.
	const cone = turn(group, copper, low, profile, 216).geometry;
	const pos = cone.attributes.position;
	for (let i = 0; i < pos.count; i++) {
		const x = pos.getX(i),
			y = pos.getY(i),
			r = Math.hypot(x, y);
		if (r < 21 || r > 48.9) continue;
		const t = (r - 21) / 27.9;
		const ridge = (0.5 + 0.5 * Math.cos(Math.atan2(y, x) * 24 + 4 * t)) ** 2;
		pos.setZ(i, pos.getZ(i) + 0.47 * ridge * Math.sin(Math.PI * t) ** 2);
	}
	cone.computeVertexNormals();
	turn(
		group,
		graphite,
		low,
		[
			[15, 84],
			[23, 92],
			[32, 100],
			[42, 106],
			[57, 113],
			[68, 113],
			[69, 116],
		],
		96,
	);
	turn(
		group,
		black,
		low,
		[
			[23, 94],
			[22, 96],
			[21, 96.5],
			[19, 96],
			[16, 96],
		],
		96,
	);
	turn(
		group,
		trim,
		low,
		[
			[21.5, 96],
			[20.5, 97],
			[19, 97.2],
			[18, 97],
		],
		96,
	);
	turn(
		group,
		graphite,
		low,
		[
			[19, 96.9],
			[18.5, 98],
			[17.5, 99.4],
			[15, 101.8],
			[12, 103.9],
			[9, 105.3],
			[6, 106.2],
			[3, 106.8],
			[0, 107],
		],
		96,
	);
}

function grille(group) {
	// Hexagonal apertures stamped into the curved tweeter guard.
	const guard = new T.Shape();
	guard.absarc(0, 0, 17.9, 0, tau, false);
	const pitch = 3.35;
	for (let i = -5; i <= 5; i++)
		for (let j = -5; j <= 5; j++) {
			const x = (i + 0.5 * (j % 2)) * pitch,
				y = (j * Math.sqrt(3) * pitch) / 2;
			if (Math.hypot(x, y) > 15.95) continue;
			const hole = new T.Path();
			for (let k = 0; k < 6; k++) {
				const a = (tau * k) / 6;
				const u = x + 1.705 * Math.sin(a),
					v = y + 1.705 * Math.cos(a);
				if (k) hole.lineTo(u, v);
				else hole.moveTo(u, v);
			}
			guard.holes.push(hole);
		}
	const sheet = new T.ExtrudeGeometry(guard, {
		depth: 0.43,
		bevelEnabled: false,
		curveSegments: 36,
	});
	const p = sheet.attributes.position;
	for (let i = 0; i < p.count; i++)
		p.setZ(i, p.getZ(i) + 104.5 - 0.031 * (p.getX(i) ** 2 + p.getY(i) ** 2));
	sheet.computeVertexNormals();
	mesh(group, graphite, sheet, 0, high);
}

function tweeter(group) {
	grille(group);
	disc(group, graphite, 0, high, 70, 29, 28, 48);
	disc(group, trim, 0, high, 56, 25, 4, 48);
	disc(group, black, 0, high, 53, 11, 3, 48);
	function horn(mat, rows) {
		loft(
			group,
			mat,
			rows.map(([x, y, z, p]) => [oval(x, y, high, p), z]),
		);
	}
	horn(rubber, [
		[29, 29, 83],
		[67, 43, 111, 2.65],
		[67, 43, 116, 2.65],
		[77, 53, 116, 2.65],
		[77, 53, 117, 2.65],
		[76, 52, 118, 2.65],
		[71, 47, 118, 2.65],
	]);
	horn(trim, [
		[76, 52, 117.8, 2.65],
		[76, 52, 118.6, 2.65],
		[75, 51, 119.6, 2.65],
		[73, 49, 119.6, 2.65],
		[72, 48, 118.8, 2.65],
	]);
	horn(graphite, [
		[73, 49, 118, 2.65],
		[72.4, 48.4, 119.2, 2.65],
		[71, 47, 119.5, 2.65],
		[69, 45.5, 119.4, 2.6],
		[62, 42, 119, 2.54],
		[55, 38.6, 117.9, 2.48],
		[48, 35.1, 116.1, 2.42],
		[42, 32, 114, 2.34],
		[36, 29, 111.3, 2.25],
		[31, 26, 108, 2.15],
		[26.5, 23.4, 104, 2.08],
		[23.4, 21.5, 100, 2.04],
		[21, 20, 96],
		[20, 19.7, 93.5],
		[19, 19, 93],
	]);
	turn(
		group,
		brass,
		high,
		[
			[19.5, 93],
			[19.5, 94.5],
			[18.5, 95],
			[17.8, 95],
			[17.4, 94.2],
		],
		80,
	);
	turn(
		group,
		rubber,
		high,
		[
			[18.5, 92],
			[17.6, 94.3],
			[16, 94.6],
			[15, 94],
			[14, 92.8],
			[13.5, 92],
		],
		80,
	);
	turn(
		group,
		copper,
		high,
		[
			[14, 92],
			[13.6, 93],
			[12.7, 94.5],
			[11.5, 96],
			[10, 97.3],
			[8, 98.6],
			[6, 99.6],
			[4, 100.3],
			[2, 100.7],
			[0, 100.8],
		],
		80,
	);
}

function rear(group) {
	const holes = [oval(32, 32, 79), oval(55, 33, -85, 4)];
	shell(group, enamel, [
		[184, 326, 32, 100],
		[183, 325, 31.5, 104],
		[181, 323, 30.5, 108],
		[178, 320, 29, 111],
		[174, 316, 27, 113],
		[169, 311, 24, 114],
		[165, 307, 22, 114],
	]);
	plate(group, enamel, contour(165, 307, 22), 114, holes);
	plate(group, rubber, contour(184, 326, 32), 100, holes, true);
	for (const hole of holes)
		loft(group, black, [
			[hole, 114],
			[hole, 100],
		]);
	turn(
		group,
		graphite,
		79,
		[
			[26, 14],
			[26, 98],
			[31, 106],
			[31, 114],
			[40, 114],
			[40, 116],
			[39, 117],
			[35, 117],
			[31, 116],
			[28, 114],
			[25, 110],
			[23.5, 104],
		],
		80,
	);
	turn(
		group,
		black,
		79,
		[
			[23.5, 104],
			[23, 98],
			[23, 14],
			[26, 14],
		],
		80,
	);
	ring(group, trim, 0, 79, 116.9, 38, 0.55, 80);
	disc(group, black, 0, 79, 15, 24, 1, 56);
}

function terminals(group) {
	const face = oval(60, 38, -85, 4);
	loft(group, graphite, [
		[face, 114],
		[face, 116],
		[oval(58, 36, -85, 4), 117],
		[oval(50, 28, -85, 4), 117],
		[oval(47, 25, -85, 4), 116],
		[oval(40, 19, -85, 4), 96],
	]);
	plate(group, rubber, oval(40, 19, -85, 4), 96);
	const back = oval(43, 22, -85, 4);
	loft(
		group,
		rubber,
		[
			[face, 114],
			[oval(52, 30, -85, 4), 114],
			[back, 94],
		],
		true,
	);
	plate(group, rubber, back, 94, [], true);
	const red = finish("Positive", 0xc5270c, 0.2, 0.38);
	for (const side of sides) {
		const x = side * 20;
		disc(group, brass, x, -85, 89, 4, 11, 12);
		disc(group, trim, x, -85, 92, 8, 3.8, 6);
		for (const s of sides) screw(group, side * 47, -85 + s * 23, 118.1);
		disc(group, side > 0 ? red : black, x, -85, 102, 13, 12, 36);
		disc(group, brass, x, -85, 111, 6.5, 10, 32);
		turn(
			group,
			brass,
			-85,
			[
				[6, 114],
				[10, 114],
				[11, 115],
				[11, 126],
				[10, 127.3],
				[9, 127.4],
				[6, 127.4],
				[5, 126],
				[5, 119],
			],
			48,
			x,
		);
		disc(group, black, x, -85, 119, 5, 1, 28);
		ring(group, side > 0 ? red : black, x, -85, 127.2, 8, 0.65, 40);
		for (let k = 0; k < 28; k++) {
			const a = (tau * k) / 28;
			box(
				group,
				brass,
				x + 11 * Math.sin(a),
				-85 + 11 * Math.cos(a),
				120.5,
				1.35,
				0.8,
				9,
			).rotation.z = -a;
		}
	}
}

export function speaker(scene) {
	for (const [name, build, y, z] of [
		["Cabinet", cabinet, 0, 0],
		["Baffle", baffle, 0, 68],
		["Woofer", woofer, -27, 177],
		["Tweeter", tweeter, 24, 177],
		["Back", rear, 0, -75],
		["Terminals", terminals, 0, -134],
		["Isolation", plinth, -43, 0],
	]) {
		const group = part(scene, name, 0, y / 1000, z / 1000);
		group.scale.setScalar(0.001);
		if (z < 0) group.rotation.y = Math.PI;
		build(group);
	}
}
