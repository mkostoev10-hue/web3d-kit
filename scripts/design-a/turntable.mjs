import * as T from "three";
import {
	box,
	disc,
	finish,
	mesh,
	part,
	sides,
	tau,
	tube,
} from "./geometry.mjs";

const paint = finish("PaintBody", 0x852b14, 0.42, 0.27);
const alloy = finish("Aluminium", 0xccc6b9, 0.85, 0.32);
const chrome = finish("Polished", 0xe8e7e2, 0.93, 0.17);
const brass = finish("Brass", 0xe3a03f, 0.78, 0.26);
const dark = finish("Anodised", 0x343539, 0.72, 0.34);
const black = finish("Bakelite", 0x151517, 0.2, 0.37);
const rubber = finish("Rubber", 0x101013, 0.04, 0.78);
const paper = finish("Cream", 0xffe3a8, 0.01, 0.64);
const red = finish("Vermilion", 0xe52904, 0.05, 0.48);
const amber = finish("Marigold", 0xef7201, 0.04, 0.53);
const axle = -44;

// Model the hardware in millimetres and export the assemblies in metres.
function assembly(scene, name, x, y, z = 0) {
	const group = part(scene, name, x / 1000, y / 1000, z / 1000);
	group.scale.setScalar(0.001);
	return group;
}

function cylinder(group, mat, x, y, z, radius, height, steps = 40) {
	return mesh(
		group,
		mat,
		new T.CylinderGeometry(radius, radius, height, steps),
		x,
		y,
		z,
	);
}

function turned(group, mat, x, z, profile, steps = 48) {
	const points = profile.map(([r, y]) => new T.Vector2(r, y));
	return mesh(group, mat, new T.LatheGeometry(points, steps), x, 0, z);
}

function band(group, mat, x, y, z, inner, outer, steps = 96) {
	return mesh(
		group,
		mat,
		new T.RingGeometry(inner, outer, steps).rotateX(-Math.PI / 2),
		x,
		y,
		z,
	);
}

function chassis(scene) {
	const feet = assembly(scene, "Isolators", 0, -135);
	const base = assembly(scene, "Subframe", 0, -65);
	const top = assembly(scene, "Plinth", 0, 0);
	function layer(group, mat, y, w, d, h, bevel) {
		const corner = 17;
		const a = w / 2 - corner;
		const b = d / 2 - corner;
		const shape = new T.Shape();
		for (const [i, [x, z]] of [
			[a, b],
			[-a, b],
			[-a, -b],
			[a, -b],
		].entries())
			shape.absarc(x, z, corner - bevel, (i * tau) / 4, ((i + 1) * tau) / 4);
		const panel = new T.ExtrudeGeometry(shape, {
			depth: h - 2 * bevel,
			bevelSize: bevel,
			bevelThickness: bevel,
			bevelSegments: 3,
			curveSegments: 6,
		});
		mesh(group, mat, panel.rotateX(-Math.PI / 2), 0, y + bevel, 0);
	}
	layer(base, dark, 18, 418, 334, 11, 2);
	layer(base, rubber, 29, 429, 345, 2, 0.7);
	layer(top, alloy, 31, 435, 351, 3, 1);
	layer(top, paint, 34, 436, 352, 34, 3);
	for (const sx of sides) {
		for (const sz of sides) {
			const x = 174 * sx;
			const z = 133 * sz;
			turned(
				feet,
				rubber,
				x,
				z,
				[
					[0, 0],
					[21, 0],
					[24, 2],
					[24, 7],
					[22, 8],
					[22, 18],
					[0, 18],
				],
				32,
			);
			cylinder(feet, alloy, x, 10, z, 25, 6, 32);
			cylinder(feet, black, x, 13.5, z, 24, 1.2, 32);
			cylinder(base, black, x, 18, z, 25, 1, 32);
			cylinder(base, alloy, x, 17.3, z, 5, 1, 16);
			cylinder(base, rubber, x, 16.8, z, 2.5, 0.3, 6);
		}
		for (let i = 0; i < 11; i++)
			box(base, rubber, sx * 90, 18, i * 9 - 45, 68, 1, 4);
	}
	// The fixing collars stay in the plinth when the hardware lifts out.
	for (const [x, z, r] of [
		[axle, 0, 158],
		[159, -79, 43],
		[-181, 135, 22],
		[172, 135, 26],
		[-181, -135, 23],
	]) {
		cylinder(top, rubber, x, 68.3, z, r, 1.2, r > 100 ? 128 : 48);
		band(top, dark, x, 69, z, r - 3, r - 1, r > 100 ? 128 : 48);
	}
	box(top, black, 172, 68.2, 39, 40, 1.2, 113, 0.55);
	for (const x of [-142, -114]) box(top, black, x, 68.1, 158, 26, 1, 17, 0.4);
	for (let i = -6; i <= 6; i++) {
		const a = i * 0.35;
		box(
			top,
			paper,
			172 + Math.sin(a) * 30,
			68.3,
			135 - Math.cos(a) * 30,
			1,
			0.7,
			i % 3 ? 3 : 6,
		).rotation.y = -a;
	}
	// Stereo outputs, ground and power socket on the rear rail.
	box(top, dark, 98, 51, -176, 146, 25, 3, 1.4);
	for (const [x, mat] of [
		[52, paper],
		[74, red],
		[101, dark],
		[147, black],
	]) {
		disc(top, rubber, x, 51, -178, 8, 1, 24);
		disc(top, mat, x, 51, -180, 6, 4, 24);
		disc(top, x === 147 ? dark : brass, x, 51, -184, 4.6, 6, 24);
		disc(top, rubber, x, 51, -187, x === 147 ? 3.5 : 2, 0.5, 16);
	}
	for (const x of [32, 164]) disc(top, chrome, x, 51, -178, 2, 1.2, 12);
}

function drivetrain(scene) {
	const motor = assembly(scene, "DirectDrive", 0, 52);
	const platter = assembly(scene, "Platter", 0, 118);
	const mat = assembly(scene, "Slipmat", 0, 207);
	cylinder(motor, rubber, axle, 69, 0, 139, 2, 96);
	cylinder(motor, dark, axle, 71, 0, 119, 3, 96);
	cylinder(motor, alloy, axle, 72.5, 0, 83, 1.5, 80);
	band(motor, chrome, axle, 73.4, 0, 78, 80);
	band(motor, dark, axle, 73.4, 0, 42, 68);
	for (let i = 0; i < 12; i++) {
		const a = (i * tau) / 12;
		const x = axle + Math.sin(a) * 101;
		const z = Math.cos(a) * 101;
		cylinder(motor, alloy, x, 73, z, 3.5, 1, 12);
		cylinder(motor, rubber, x, 73.6, z, 1.6, 0.4, 6);
	}
	turned(motor, brass, axle, 0, [
		[0, 73],
		[24, 73],
		[24, 74],
		[11, 74],
		[10, 76],
		[10, 82],
		[0, 82],
	]);
	turned(
		motor,
		chrome,
		axle,
		0,
		[
			[0, 82],
			[3.6, 82],
			[3.6, 108],
			[3.1, 109.5],
			[2, 110],
			[0, 110],
		],
		32,
	);
	turned(
		platter,
		alloy,
		axle,
		0,
		[
			[12, 74],
			[151, 74],
			[154, 74],
			[157, 76],
			[157, 78],
			[155, 80],
			[155, 88],
			[157, 89],
			[157, 91],
			[155, 93],
			[153, 93],
			[4, 93],
			[4, 84],
			[12, 84],
			[12, 74],
		],
		128,
	);
	turned(
		platter,
		black,
		axle,
		0,
		[
			[155, 78],
			[156, 78],
			[156, 89],
			[155, 89],
		],
		128,
	);
	band(platter, chrome, axle, 93.12, 0, 151.6, 154, 128);
	// The staggered strobe marks follow the cylindrical face of the rim.
	for (const [height, count, size] of [
		[80.3, 134, 1.5],
		[83.5, 118, 2.6],
		[86.7, 124, 1.5],
	]) {
		for (let i = 0; i < count; i++) {
			const segment = new T.CylinderGeometry(
				156.15,
				156.15,
				size,
				1,
				1,
				true,
				(i * tau) / count,
				(0.5 * tau) / count,
			);
			mesh(platter, alloy, segment, axle, height);
		}
	}
	turned(
		mat,
		rubber,
		axle,
		0,
		[
			[4, 93],
			[150, 93],
			[151, 94],
			[151, 96],
			[150, 97],
			[4, 97],
			[4, 93],
		],
		128,
	);
	for (let i = 0; i < 8; i++)
		band(mat, black, axle, 97.07, 0, 60 + 12 * i, 63 + 12 * i);
}

function vinyl(scene) {
	const lp = assembly(scene, "Record", 0, 311);
	const edge = finish("Runout", 0x101015, 0.12, 0.19);
	const tracks = new T.MeshPhysicalMaterial({
		name: "Grooves",
		color: 0x111115,
		metalness: 0.18,
		roughness: 0.29,
		anisotropy: 0.78,
		anisotropyRotation: Math.PI / 2,
	});
	turned(
		lp,
		edge,
		axle,
		0,
		[
			[3.7, 97.1],
			[149, 97.1],
			[150, 97.6],
			[150, 98.9],
			[149, 99.5],
			[148, 99.5],
			[147.3, 99.2],
			[53, 99.2],
			[50, 99.5],
			[3.7, 99.5],
			[3.7, 97.1],
		],
		144,
	);
	// Set circumferential tangents explicitly so highlights follow the grooves without UVs.
	for (const [start, end] of [
		[61, 75],
		[76.5, 93],
		[94.5, 108],
		[109, 125],
		[126.5, 135],
		[136.5, 146],
	]) {
		const steps = Math.round((end - start) / 0.85);
		const profile = Array.from({ length: steps + 1 }, (_, i) => [
			end - (i * (end - start)) / steps,
			99.38 + Math.sin(i * 2.65) * 0.065,
		]);
		const surface = turned(lp, tracks, axle, 0, profile, 112).geometry;
		const p = surface.attributes.position;
		const tangent = [];
		for (let i = 0; i < p.count; i++) {
			const x = p.getX(i),
				z = p.getZ(i);
			const r = Math.hypot(x, z);
			tangent.push(z / r, 0, -x / r, 1);
		}
		surface.setAttribute("tangent", new T.Float32BufferAttribute(tangent, 4));
	}
	band(lp, red, axle, 99.64, 0, 3.7, 50);
	band(lp, red, axle, 97.02, 0, 3.7, 50).rotation.z = Math.PI;
	band(lp, paper, axle, 99.72, 0, 47.6, 48.3);
	band(lp, amber, axle, 99.72, 0, 6, 7.5);

	const sky = new T.RingGeometry(8.4, 46, 64, 1, -0.26, Math.PI);
	mesh(lp, amber, sky.rotateX(-Math.PI / 2), axle, 99.77);
	mesh(
		lp,
		paper,
		new T.CircleGeometry(15.7, 44).rotateX(-Math.PI / 2),
		axle - 5,
		99.85,
		-26,
	);
	for (let i = 0; i < 6; i++) {
		const z = 13 + i * 5;
		const length = 2 * Math.sqrt(44 ** 2 - z ** 2);
		box(lp, paper, axle, 99.83, z, length, 0.16, 0.8 + 0.46 * i);
	}
}

function controls(scene) {
	const switches = assembly(scene, "Transport", -56, 66, 34);
	const pitch = assembly(scene, "Pitch", 93, 79, 18);
	// Removable 45 rpm adapter with a recessed grip.
	turned(switches, alloy, -181, -135, [
		[3.8, 69],
		[18.5, 69],
		[19, 70],
		[19, 72],
		[17, 73],
		[13, 73],
		[12, 75],
		[12, 81],
		[10, 82],
		[3.8, 82],
		[3.8, 69],
	]);
	band(switches, chrome, -181, 82.1, -135, 5, 10, 48);
	cylinder(switches, black, -181, 75, -135, 3.5, 12, 16);
	const x = -181;
	const z = 135;
	cylinder(switches, black, x, 69, z, 21, 2.8);
	cylinder(switches, alloy, x, 71, z, 19, 3.4);
	cylinder(switches, black, x, 73, z, 16.6, 1);
	cylinder(switches, amber, x, 73.7, z, 6.8, 0.6, 3).rotation.y = Math.PI / 2;
	for (const dx of [-142, -114]) {
		box(switches, black, dx, 68.8, 158, 25, 2, 16, 1);
		box(switches, alloy, dx, 71.4, 158, 22, 4.8, 13, 1.8);
		box(switches, dx === -142 ? amber : dark, dx - 7, 73.8, 158, 2, 0.5, 5);
		const digits = dx === -142 ? [3, 3] : [4, 5];
		for (const [j, digit] of digits.entries()) {
			const cx = dx + j * 6 - 1;
			if (digit !== 4) {
				for (const sign of sides)
					box(switches, black, cx, 73.9, 158 + 3 * sign, 4, 0.3, 1);
			}
			box(switches, black, cx, 73.9, 158, 4, 0.3, 1);
			box(
				switches,
				black,
				cx + (digit === 5 ? -1.6 : 1.6),
				73.9,
				156.5,
				0.9,
				0.3,
				3.6,
			);
			box(switches, black, cx + 1.6, 73.9, 159.5, 0.9, 0.3, 3.6);
			if (digit === 4)
				box(switches, black, cx - 1.6, 73.9, 156.5, 0.9, 0.3, 3.6);
		}
	}
	// Centre detent and calibrated scale alongside the pitch fader.
	box(pitch, dark, 172, 68.6, 39, 37, 2, 111, 1);
	box(pitch, rubber, 172, 69.7, 39, 5.5, 0.6, 94);
	for (let i = -10; i <= 10; i++) {
		const w = i % 5 ? 4 : 8;
		for (const s of sides)
			box(
				pitch,
				i === 0 ? amber : alloy,
				172 + s * (6 + w / 2),
				69.8,
				39 + i * 4.5,
				w,
				0.7,
				1,
			);
	}
	box(pitch, black, 172, 74, 31, 30, 9, 15, 2.4);
	box(pitch, chrome, 172, 78, 31, 28, 2, 10, 1);
	box(pitch, red, 172, 79, 31, 23, 0.7, 1.5);
	cylinder(pitch, rubber, 172, 69, 135, 25, 2);
	cylinder(pitch, black, 172, 78, 135, 21, 16, 64);
	for (let i = 0; i < 48; i++) {
		const a = (i * tau) / 48;
		box(
			pitch,
			dark,
			172 + Math.sin(a) * 21,
			78,
			135 + Math.cos(a) * 21,
			1.3,
			13,
			1.4,
		).rotation.y = a;
	}
	cylinder(pitch, chrome, 172, 86, 135, 21.3, 1.2, 64);
	cylinder(pitch, alloy, 172, 87, 135, 20, 0.9, 64);
	band(pitch, chrome, 172, 87.55, 135, 18.2, 18.9, 64);
	box(pitch, black, 172, 87.6, 120, 1.6, 0.5, 9);
}

function tonearm(scene) {
	const stand = assembly(scene, "TonearmBase", 105, 96, -21);
	const arm = assembly(scene, "Tonearm", 176, 370, -15);
	const head = assembly(scene, "Cartridge", 148, 370, 46);
	for (const group of [stand, arm]) {
		group.position.set(0.159, 0, -0.079);
		group.rotation.y = -0.668;
	}
	turned(
		stand,
		dark,
		0,
		0,
		[
			[0, 68],
			[40, 68],
			[42, 70],
			[42, 74],
			[40, 76],
			[34, 76],
			[34, 81],
			[31, 83],
			[0, 83],
		],
		56,
	);
	cylinder(stand, alloy, 0, 76, 0, 40, 2, 56);
	cylinder(stand, black, 0, 90, 0, 24, 15);
	cylinder(stand, chrome, 0, 99, 0, 23, 4);
	box(stand, dark, 0, 103, 0, 56, 7, 18, 2);
	for (const s of sides) {
		box(stand, alloy, s * 25, 115, 0, 8, 33, 18, 3.9);
		for (const [mat, x, r, h] of [
			[black, 26, 10, 8],
			[chrome, 31, 7, 3],
			[dark, 33, 4, 1.6],
		]) {
			cylinder(stand, mat, s * x, 124, 0, r, h, 24).rotation.z = Math.PI / 2;
		}
		box(stand, alloy, s * 33.8, 124, 0, 0.6, 1.1, 5).rotation.x = 0.7 * s;
	}
	// Arm rest and cue lever, offset towards the outside of the plinth.
	cylinder(stand, black, 45, 71, 86, 10, 6, 24);
	cylinder(stand, alloy, 45, 94, 86, 4, 43, 20);
	box(stand, black, 45, 116, 86, 20, 5, 10, 2);
	for (const s of sides) box(stand, black, 45 + s * 8, 121, 86, 4, 11, 10, 1.9);
	tube(
		stand,
		chrome,
		[
			[29, 84, 6],
			[39, 100, 6],
			[51, 113, 6],
			[63, 115, 6],
		],
		2.2,
		12,
	);
	box(stand, black, 62, 115, 6, 21, 7, 8, 3.3);
	cylinder(arm, dark, 0, 124, 0, 17, 36);
	cylinder(arm, chrome, 0, 143, 0, 16, 3);
	cylinder(arm, black, 0, 145, 0, 13, 2);
	cylinder(arm, alloy, 0, 146, 0, 7, 2);
	cylinder(arm, rubber, 0, 147, 0, 2.9, 0.6, 6);
	cylinder(arm, chrome, 0, 124, 0, 4, 45, 24).rotation.z = Math.PI / 2;
	disc(arm, alloy, 0, 124, -31, 6, 61, 24);
	disc(arm, black, 0, 124, -47, 20, 32, 48);
	disc(arm, alloy, 0, 124, -49, 20.6, 17, 48);
	disc(arm, chrome, 0, 124, -63, 20.5, 2, 48);
	disc(arm, dark, 0, 124, -65, 18, 2, 48);
	disc(arm, brass, 0, 124, -66, 5, 1, 24);
	for (let i = 0; i < 38; i++) {
		const a = (i * tau) / 38;
		box(
			arm,
			paper,
			Math.sin(a) * 20,
			124 + Math.cos(a) * 20,
			-35,
			0.7,
			0.5,
			i % 4 ? 3.5 : 7,
		).rotation.z = -a;
	}
	const bend = new T.CatmullRomCurve3(
		[
			[0, 0],
			[0, 42],
			[-6, 77],
			[7, 116],
			[22, 150],
			[22.8, 174],
			[17.5, 191],
		].map(([x, z]) => new T.Vector3(x, 124, z)),
	);
	mesh(arm, chrome, new T.TubeGeometry(bend, 42, 5.45, 14));
	disc(arm, black, 0, 124, 19, 7.2, 11, 24);
	disc(arm, brass, 0, 124, 25, 6.6, 2, 24);

	// Keep the stylus on the record with a 232 mm effective arm and 23° offset.
	head.position.copy(arm.localToWorld(new T.Vector3(0, 0, 232)));
	head.rotation.y = arm.rotation.y - 0.4;
	disc(head, dark, 0, 124, -44, 7.5, 14, 28);
	disc(head, brass, 0, 124, -49, 7.7, 2.3, 28);
	box(head, black, 0, 123, -16, 20, 9, 47, 3);
	box(head, alloy, 0, 127, -10, 19, 2.7, 32, 1);
	for (const s of sides) {
		box(head, dark, s * 6, 128.5, -11, 4, 0.4, 23);
		cylinder(head, chrome, 6 * s, 129, -6, 2.7, 2, 16);
		box(head, black, 6 * s, 130, -6, 0.9, 0.3, 3).rotation.y = s * 0.4;
	}
	tube(
		head,
		alloy,
		[
			[9, 123, -12],
			[15, 124, -12],
			[24, 133, -16],
			[36, 134, -22],
		],
		2.4,
		17,
	);
	box(head, dark, 0, 114, -5, 16, 11, 24, 2);
	box(head, red, 0, 108, -3, 17, 7, 19, 2);
	tube(
		head,
		chrome,
		[
			[0, 105, -7],
			[0, 102, -1],
			[0, 99.35, 0],
		],
		0.85,
		5,
	);
}

export function turntable(scene) {
	chassis(scene);
	drivetrain(scene);
	vinyl(scene);
	controls(scene);
	tonearm(scene);
}
