import { validateGLB } from "./validate.mjs";

const align = (n) => Math.ceil(n / 4) * 4;
const tables = [
	"scenes",
	"nodes",
	"meshes",
	"materials",
	"accessors",
	"bufferViews",
	"images",
	"textures",
	"samplers",
	"cameras",
	"skins",
	"animations",
];
const supported = new Set([
	"KHR_mesh_quantization",
	"KHR_texture_transform",
	"EXT_materials_bump",
	"KHR_materials_unlit",
	"KHR_materials_emissive_strength",
	"KHR_materials_ior",
	"KHR_materials_clearcoat",
	"KHR_materials_sheen",
	"KHR_materials_specular",
	"KHR_materials_transmission",
	"KHR_materials_volume",
	"KHR_materials_dispersion",
	"KHR_materials_anisotropy",
	"KHR_materials_iridescence",
	"KHR_materials_diffuse_roughness",
]);

function check(ok) {
	if (!ok)
		throw new Error(
			"Invalid GLB references. Re-export the model as glTF Binary 2.0.",
		);
}

function read(buffer) {
	validateGLB(buffer);
	const size = new DataView(buffer).getUint32(12, true);
	const text = new TextDecoder().decode(new Uint8Array(buffer, 20, size));
	const doc = JSON.parse(text, (key, value) => {
		// Reject unknown references even if the exporter omitted extensionsUsed.
		if (
			key === "extensions" ||
			key === "extensionsUsed" ||
			key === "extensionsRequired"
		) {
			const names = key === "extensions" ? Object.keys(value) : value;
			if (names.some((name) => !supported.has(name)))
				throw new Error(
					"This GLB uses an extension that Studio cannot merge. Export without lights or material variants.",
				);
		}
		if (Number.isInteger(value) && !Number.isSafeInteger(value))
			throw new Error(
				"Cannot merge GLB metadata outside the safe numeric range.",
			);
		return value;
	});
	return {
		doc,
		bin: new Uint8Array(buffer, size + 28, doc.buffers[0].byteLength),
	};
}

// Resolve every reference against its own file before joining tables. A dangling
// index in the first GLB must never start pointing into the appended model.
function remap(doc, base = {}, offset = 0) {
	check(
		doc.asset.copyright === undefined ||
			typeof doc.asset.copyright === "string",
	);
	for (const key of tables) {
		const list = doc[key];
		if (list !== undefined)
			check(
				Array.isArray(list) &&
					list.every((v) => v && typeof v === "object" && !Array.isArray(v)),
			);
	}
	function shift(item, key, table) {
		const i = item[key];
		if (i === undefined) return;
		check(Number.isInteger(i) && i >= 0 && i < doc[table]?.length);
		item[key] = i + (base[table]?.length ?? 0);
	}
	function nodes(ids = []) {
		for (const key of ids.keys()) shift(ids, key, "nodes");
	}
	for (const scene of doc.scenes) nodes(scene.nodes);
	for (const node of doc.nodes) {
		nodes(node.children);
		shift(node, "mesh", "meshes");
		shift(node, "camera", "cameras");
		shift(node, "skin", "skins");
	}
	for (const skin of doc.skins ?? []) {
		check(
			Array.isArray(skin.joints) &&
				skin.joints.length > 0 &&
				skin.joints.length <= doc.nodes.length &&
				new Set(skin.joints).size === skin.joints.length,
		);
		if (skin.inverseBindMatrices !== undefined) {
			const matrices = doc.accessors[skin.inverseBindMatrices];
			check(
				matrices?.type === "MAT4" &&
					matrices.componentType === 5126 &&
					matrices.count >= skin.joints.length,
			);
		}
		nodes(skin.joints);
		shift(skin, "skeleton", "nodes");
		shift(skin, "inverseBindMatrices", "accessors");
	}
	for (const clip of doc.animations ?? []) {
		for (const channel of clip.channels) shift(channel.target, "node", "nodes");
		// Channel sampler indices are local to their clip.
		for (const sampler of clip.samplers) {
			shift(sampler, "input", "accessors");
			shift(sampler, "output", "accessors");
		}
	}
	for (const mesh of doc.meshes) {
		for (const part of mesh.primitives) {
			shift(part, "indices", "accessors");
			shift(part, "material", "materials");
			const targets = part.targets ?? [];
			check(Array.isArray(targets) && targets.length <= 256);
			for (const attrs of [part.attributes, ...targets]) {
				check(attrs && typeof attrs === "object" && !Array.isArray(attrs));
				for (const key of Object.keys(attrs)) shift(attrs, key, "accessors");
			}
		}
	}
	for (const material of doc.materials ?? []) {
		const blocks = [
			material,
			material.pbrMetallicRoughness ?? {},
			...Object.values(material.extensions ?? {}),
		];
		for (const block of blocks) {
			check(block && typeof block === "object");
			for (const [key, info] of Object.entries(block)) {
				if (!key.endsWith("Texture")) continue;
				check(info?.index !== undefined);
				shift(info, "index", "textures");
			}
		}
	}
	for (const texture of doc.textures ?? []) {
		shift(texture, "source", "images");
		shift(texture, "sampler", "samplers");
	}
	for (const image of doc.images ?? [])
		shift(image, "bufferView", "bufferViews");
	for (const accessor of doc.accessors)
		shift(accessor, "bufferView", "bufferViews");
	if (offset)
		for (const view of doc.bufferViews)
			view.byteOffset = (view.byteOffset ?? 0) + offset;
}

function wrap(doc, children, placement) {
	const { translation, scale, name } = placement ?? {};
	if (
		!Array.isArray(translation) ||
		translation.length !== 3 ||
		![...translation].every(Number.isFinite) ||
		!Number.isFinite(scale) ||
		scale <= 0 ||
		typeof name !== "string"
	)
		throw new Error(
			"Invalid model placement. Use a finite translation and positive scale.",
		);
	const clean = name
		.slice(0, 160)
		.replace(/[\p{C}<>[\].:/\\]/gu, " ")
		.trim();
	const node = {
		name: Array.from(clean).slice(0, 80).join("").trim() || "Model",
		children,
		extras: { web3dModel: true },
		translation: [...translation],
		scale: [scale, scale, scale],
	};
	return doc.nodes.push(node) - 1;
}

function write(doc, a, b, offset) {
	const length = offset + b.length;
	doc.buffers[0].byteLength = length;
	const json = new TextEncoder().encode(JSON.stringify(doc));
	const bin = 20 + align(json.length);
	const size = bin + 8 + align(length);
	if (size > 32 * 1024 * 1024)
		throw new Error("The combined GLB exceeds 32 MiB.");
	const bytes = new Uint8Array(size);
	const header = new DataView(bytes.buffer);
	const word = (i, value) => header.setUint32(i, value, true);
	word(0, 0x46546c67);
	word(4, 2);
	word(8, size);
	word(12, align(json.length));
	word(16, 0x4e4f534a);
	bytes.set(json, 20);
	bytes.fill(0x20, 20 + json.length, bin);
	word(bin, align(length));
	word(bin + 4, 0x004e4942);
	bytes.set(a, bin + 8);
	bytes.set(b, bin + 8 + offset);
	validateGLB(bytes.buffer);
	return bytes.buffer;
}

export function mergeModels(first, second, placement) {
	const { doc, bin: a } = read(first);
	const { doc: added, bin: b } = read(second);
	const offset = align(a.length);
	remap(doc);
	remap(added, doc, offset);
	const [scene] = added.scenes.splice(added.scene ?? 0, 1);
	if (placement !== undefined && added.scenes.length) {
		const roots = new Set(scene.nodes);
		if (added.scenes.some((s) => s.nodes?.some((id) => roots.has(id))))
			throw new Error(
				"This GLB shares root nodes between scenes. Export the default scene separately to place it.",
			);
	}
	for (const key of tables)
		if (added[key]?.length) doc[key] = (doc[key] ?? []).concat(added[key]);
	for (const key of ["extensionsUsed", "extensionsRequired"])
		if (added[key])
			doc[key] = [...new Set([...(doc[key] ?? []), ...added[key]])];
	const credit = added.asset.copyright;
	if (credit && credit !== doc.asset.copyright)
		doc.asset.copyright = [doc.asset.copyright, credit]
			.filter(Boolean)
			.join("\n");
	const roots = doc.scenes[doc.scene ?? 0].nodes;
	if (placement === undefined) roots.push(...scene.nodes);
	else roots.push(wrap(doc, scene.nodes, placement));
	return write(doc, a, b, offset);
}
