// Resource checks for Studio's self-contained GLB subset, not a full glTF linter.
const MiB = 1024 * 1024;
const componentBytes = new Map([
	[5120, 1],
	[5121, 1],
	[5122, 2],
	[5123, 2],
	[5125, 4],
	[5126, 4],
]);
const widths = new Map([
	["SCALAR", 1],
	["VEC2", 2],
	["VEC3", 3],
	["VEC4", 4],
	["MAT2", 4],
	["MAT3", 9],
	["MAT4", 16],
]);
const unsupported =
	"Export an uncompressed GLB with geometry and PNG or JPEG textures embedded in the binary buffer.";
const invalid = "Invalid GLB. Re-export the model as glTF Binary 2.0.";
const complex =
	"This model is too complex for Studio. Simplify the mesh or reduce its textures.";

function check(ok, message = invalid) {
	if (!ok) throw new Error(message);
}

function integer(n, min = 0) {
	return Number.isSafeInteger(n) && n >= min;
}

function list(items = [], max = 32768) {
	check(Array.isArray(items));
	check(items.length <= max, complex);
	return items;
}

function at(items, index) {
	check(integer(index) && index < items.length);
	return items[index];
}

function readGLB(buffer) {
	check(buffer instanceof ArrayBuffer && buffer.byteLength >= 32);
	check(buffer.byteLength <= 32 * MiB, "Choose a GLB no larger than 32 MiB.");
	const header = new DataView(buffer);
	const word = (offset) => header.getUint32(offset, true);
	check(
		word(0) === 0x46546c67 && word(4) === 2 && word(8) === buffer.byteLength,
	);
	const size = word(12);
	const bin = 20 + size;
	check(size <= 4 * MiB, complex);
	check(
		size % 4 === 0 && word(16) === 0x4e4f534a && bin + 8 <= buffer.byteLength,
	);
	const length = word(bin);
	check(
		word(bin + 4) === 0x004e4942 &&
			length % 4 === 0 &&
			bin + 8 + length === buffer.byteLength,
		unsupported,
	);
	let doc;
	try {
		const decoder = new TextDecoder("utf-8", { fatal: true });
		doc = JSON.parse(decoder.decode(new Uint8Array(buffer, 20, size)));
	} catch {
		// Never include parser diagnostics: they can echo private file contents.
		throw new Error(invalid);
	}
	check(doc?.asset?.version === "2.0");
	check(list(doc.buffers).length === 1, unsupported);
	const bytes = doc.buffers[0]?.byteLength;
	check(integer(bytes, 1) && bytes <= length && length - bytes < 4);
	return { doc, data: new DataView(buffer, bin + 8, bytes) };
}

// Check even unused resources and extensions: the loader can parse multiple scenes.
function checkJSON(value, depth = 0) {
	if (typeof value === "number") check(Number.isFinite(value));
	if (!value || typeof value !== "object") return;
	check(depth <= 64, complex);
	for (const key of Object.keys(value)) {
		check(key !== "__proto__" && key !== "constructor" && key !== "prototype");
		check(key !== "uri", unsupported);
		if (
			key === "extensions" ||
			key === "extensionsUsed" ||
			key === "extensionsRequired"
		) {
			check(value[key] && typeof value[key] === "object");
			const names =
				key === "extensions" ? Object.keys(value[key]) : list(value[key]);
			for (const name of names)
				check(
					typeof name === "string" &&
						/^(KHR_materials_\w+|KHR_texture_transform|KHR_mesh_quantization|KHR_lights_punctual|EXT_materials_bump)$/.test(
							name,
						),
					unsupported,
				);
		}
		checkJSON(value[key], depth + 1);
	}
}

function checkGeometry(data, views, accessors) {
	// The loader slices each bufferView. Overlapping views can multiply memory use.
	let bytes = 0;
	for (const view of views) {
		const start = view?.byteOffset ?? 0;
		check(
			view?.buffer === 0 &&
				integer(start) &&
				integer(view.byteLength, 1) &&
				start + view.byteLength <= data.byteLength,
		);
		const stride = view.byteStride;
		if (stride !== undefined)
			check(integer(stride, 4) && stride <= 252 && stride % 4 === 0);
		bytes += view.byteLength;
		check(bytes <= 64 * MiB, complex);
	}
	const largestIndex = new Map();
	let samples = 0;
	for (const a of accessors) {
		check(
			a && a.sparse === undefined && a.bufferView !== undefined,
			unsupported,
		);
		const view = at(views, a.bufferView);
		const step = componentBytes.get(a.componentType);
		const width = widths.get(a.type);
		check(step && width && integer(a.count, 1));
		const packed = step * width;
		const stride = view.byteStride ?? packed;
		const offset = a.byteOffset ?? 0;
		check(integer(offset));
		const start = (view.byteOffset ?? 0) + offset;
		check(
			offset % step === 0 &&
				start % step === 0 &&
				stride >= packed &&
				offset + (a.count - 1) * stride + packed <= view.byteLength,
		);
		samples += packed * a.count;
		check(samples <= 64 * MiB, complex);
		if (a.componentType === 5126) {
			for (let i = 0; i < a.count; i++)
				for (let j = 0; j < packed; j += 4)
					check(Number.isFinite(data.getFloat32(start + i * stride + j, true)));
		} else if (
			a.type === "SCALAR" &&
			[5121, 5123, 5125].includes(a.componentType)
		) {
			const read = { 1: data.getUint8, 2: data.getUint16, 4: data.getUint32 }[
				step
			];
			let max = 0;
			for (let i = 0; i < a.count; i++)
				max = Math.max(max, read.call(data, start + i * stride, true));
			largestIndex.set(a, max);
		}
	}
	return largestIndex;
}

export function dimensions(image, bytes) {
	if (
		image.mimeType === "image/png" &&
		bytes.byteLength >= 33 &&
		bytes.getUint32(0) === 0x89504e47 &&
		bytes.getUint32(4) === 0x0d0a1a0a &&
		bytes.getUint32(8) === 13 &&
		bytes.getUint32(12) === 0x49484452
	)
		return [bytes.getUint32(16), bytes.getUint32(20)];
	if (
		image.mimeType === "image/jpeg" &&
		bytes.byteLength >= 4 &&
		bytes.getUint16(0) === 0xffd8
	) {
		// Skip metadata segments to the first baseline or progressive frame.
		let p = 2;
		while (p + 4 <= bytes.byteLength && bytes.getUint8(p) === 0xff) {
			const marker = bytes.getUint8(++p);
			if (marker === 0xff) continue;
			const size = bytes.getUint16(++p);
			check(size >= 2 && p + size <= bytes.byteLength);
			if ([0xc0, 0xc1, 0xc2].includes(marker) && size >= 8)
				return [bytes.getUint16(p + 5), bytes.getUint16(p + 3)];
			if (marker === 0xda || marker === 0xd9) break;
			p += size;
		}
	}
	throw new Error(unsupported);
}

function checkTextures(doc, data, views) {
	let pixels = 0;
	const images = list(doc.images, 128);
	for (const image of images) {
		const view = at(views, image?.bufferView);
		const bytes = new DataView(
			data.buffer,
			data.byteOffset + (view.byteOffset ?? 0),
			view.byteLength,
		);
		const [width, height] = dimensions(image, bytes);
		check(width > 0 && height > 0);
		pixels += width * height;
		check(width <= 4096 && height <= 4096 && pixels <= 4096 ** 2, complex);
	}
	for (const texture of list(doc.textures, 128)) at(images, texture?.source);
}

function countTriangles(doc, accessors, materials, largestIndex) {
	const meshes = list(doc.meshes, 4096);
	let primitives = 0;
	const sizes = meshes.map((mesh) => {
		let count = 0;
		for (const p of list(mesh?.primitives, 4096)) {
			check(++primitives <= 4096, complex);
			const positions = at(accessors, p?.attributes?.POSITION);
			check(positions.type === "VEC3");
			for (const i of Object.values(p.attributes))
				check(at(accessors, i).count === positions.count);
			if (p.material !== undefined) at(materials, p.material);
			let n = positions.count;
			if (p.indices !== undefined) {
				const index = at(accessors, p.indices);
				check(
					largestIndex.has(index) &&
						largestIndex.get(index) < positions.count &&
						!index.normalized &&
						!at(doc.bufferViews, index.bufferView).byteStride,
				);
				n = index.count;
			}
			const mode = p.mode ?? 4;
			check(
				[4, 5, 6].includes(mode),
				"Export triangles instead of lines or points.",
			);
			check(n >= 3 && (mode !== 4 || n % 3 === 0));
			count += mode === 4 ? n / 3 : n - 2;
		}
		check(count > 0);
		return count;
	});
	const nodes = list(doc.nodes, 8192);
	const parents = new Set();
	let draws = 0;
	for (const node of nodes) {
		check(node && typeof node === "object");
		if (node.mesh !== undefined) {
			draws += at(meshes, node.mesh).primitives.length;
			check(draws <= 4096, complex);
		}
		for (const id of list(node.children, 8192)) {
			at(nodes, id);
			check(!parents.has(id));
			parents.add(id);
		}
	}
	// Every node must be reachable from a root, including nodes outside the active scene.
	let visited = 0;
	function visit(i, depth) {
		check(depth <= 128, complex);
		visited++;
		const node = nodes[i];
		let triangles = node.mesh === undefined ? 0 : sizes[node.mesh];
		for (const child of node.children ?? [])
			triangles += visit(child, depth + 1);
		return triangles;
	}
	const totals = nodes.map((_, i) => (parents.has(i) ? 0 : visit(i, 1)));
	check(visited === nodes.length);
	const scenes = list(doc.scenes, 64);
	const active = at(scenes, doc.scene ?? 0);
	let result = 0;
	for (const scene of scenes) {
		const roots = list(scene?.nodes, 8192);
		check(new Set(roots).size === roots.length);
		let triangles = 0;
		for (const i of roots) {
			check(!parents.has(i));
			triangles += at(totals, i);
		}
		check(triangles <= 1_000_000, complex);
		if (scene === active) result = triangles;
	}
	check(result > 0, "Choose a GLB containing a visible triangle mesh.");
	return result;
}

// GLTFLoader builds every track before the first clip is selected. Count
// repeated references as well as distinct accessors to bound that work.
function checkAnimations(doc, data, views, accessors, playableOnly) {
	const clips = list(doc.animations, 512);
	if (!clips.length) return 0;
	const checkedTimes = new Map();
	const active = new Set();
	function include(index) {
		active.add(index);
		for (const child of doc.nodes[index].children ?? []) include(child);
	}
	for (const root of doc.scenes[doc.scene ?? 0].nodes) include(root);
	let playable = 0;
	let tracks = 0;
	let components = 0;
	for (const clip of clips) {
		const samplers = list(clip?.samplers, 4096);
		const channels = list(clip?.channels, 4096);
		check(samplers.length && channels.length && clip.parameters === undefined);
		for (const sampler of samplers) {
			const times = at(accessors, sampler?.input);
			const values = at(accessors, sampler.output);
			const view = views[times.bufferView];
			check(
				!view.byteStride && !views[values.bufferView].byteStride,
				unsupported,
			);
			check(
				times.type === "SCALAR" &&
					times.componentType === 5126 &&
					!times.normalized,
			);
			check(
				[undefined, "LINEAR", "STEP", "CUBICSPLINE"].includes(
					sampler.interpolation,
				),
			);
			if (sampler.interpolation === "CUBICSPLINE") check(times.count >= 2);
			if (checkedTimes.has(times)) continue;
			const start = (view.byteOffset ?? 0) + (times.byteOffset ?? 0);
			let previous = -1;
			for (let i = 0; i < times.count; i++) {
				const time = data.getFloat32(start + i * 4, true);
				check(time >= 0 && time > previous);
				previous = time;
			}
			checkedTimes.set(times, previous);
		}
		let available = false;
		const targets = new Set();
		for (const channel of channels) {
			const sampler = at(samplers, channel?.sampler);
			const path = channel.target?.path;
			check(["translation", "rotation", "scale", "weights"].includes(path));
			// glTF permits unbound channels. Three skips them during loading.
			if (channel.target.node === undefined) continue;
			const node = at(doc.nodes, channel.target.node);
			const key = `${channel.target.node}:${path}`;
			check(!targets.has(key));
			targets.add(key);
			const input = accessors[sampler.input],
				output = accessors[sampler.output];
			const normalized =
				output.normalized === true &&
				[5120, 5121, 5122, 5123].includes(output.componentType);
			check(
				(output.componentType === 5126 && !output.normalized) ||
					(normalized && (path === "rotation" || path === "weights")),
			);
			let count =
				input.count * (sampler.interpolation === "CUBICSPLINE" ? 3 : 1);
			if (path === "weights") {
				const parts = at(doc.meshes, node.mesh).primitives;
				const size = list(parts[0].targets, 256).length;
				check(size && output.type === "SCALAR");
				tracks += parts.length;
				check(tracks <= 4096, complex);
				for (const part of parts) check(list(part.targets).length === size);
				count *= size;
			} else {
				check(output.type === (path === "rotation" ? "VEC4" : "VEC3"));
				tracks++;
			}
			check(output.count === count);
			if (active.has(channel.target.node) && checkedTimes.get(input) > 0)
				available = true;
			components += input.count + count * widths.get(output.type);
			check(tracks <= 4096 && components <= 8 * MiB, complex);
		}
		if (available) playable++;
	}
	return playableOnly ? playable : clips.length;
}

export function validateGLB(buffer, { playableOnly = false } = {}) {
	const { doc, data } = readGLB(buffer);
	checkJSON(doc);
	const views = list(doc.bufferViews);
	const accessors = list(doc.accessors);
	const materials = list(doc.materials, 1024);
	const largestIndex = checkGeometry(data, views, accessors);
	checkTextures(doc, data, views);
	return {
		triangles: countTriangles(doc, accessors, materials, largestIndex),
		meshes: doc.meshes.length,
		materials: materials.length,
		animations: checkAnimations(doc, data, views, accessors, playableOnly),
		textures: doc.textures?.length ?? 0,
	};
}
