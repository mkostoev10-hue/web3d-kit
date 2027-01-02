// GLB validation bounds the number of draw calls (including repeated meshes).
const maxMeshes = 4096;
export const MAX_PARTS = 128;
export const PART_LIMITS = {
	roughness: [0, 1],
	metalness: [0, 1],
	x: [-1000, 1000],
	y: [-1000, 1000],
	z: [-1000, 1000],
	rx: [-360, 360],
	ry: [-360, 360],
	rz: [-360, 360],
	scale: [0.01, 10],
};

function valid(key, value, part) {
	if (key === "visible") return typeof value === "boolean";
	if (key === "color")
		return typeof value === "string" && /^#[\da-f]{6}$/i.test(value);
	if (!Object.hasOwn(PART_LIMITS, key) || !Number.isFinite(value)) return false;
	const [min, max] = PART_LIMITS[key];
	if (value < min || value > max) return false;
	if (!part) return true;
	if (key === "roughness" || key === "metalness") return key in part;
	return part.transformable;
}

// Validate the file first, then verify mesh IDs and capabilities after decoding.
export function validateParts(value = [], list) {
	if (!Array.isArray(value) || value.length > MAX_PARTS)
		throw new Error(`Expected up to ${MAX_PARTS} object edits.`);
	const seen = new Set();
	return Array.from(value, (item, index) => {
		const error = `Invalid object edit ${index + 1}.`;
		if (!item || typeof item !== "object" || Array.isArray(item))
			throw new Error(error);
		const { id, ...fields } = item;
		if (
			!Object.hasOwn(item, "id") ||
			!Number.isInteger(id) ||
			id < 0 ||
			id >= maxMeshes ||
			(list && !list[id]) ||
			seen.has(id) ||
			!Object.keys(fields).length
		)
			throw new Error(error);
		seen.add(id);
		for (const [key, value] of Object.entries(fields))
			if (!valid(key, value, list?.[id])) throw new Error(error);
		return { id, ...fields };
	});
}

// A whole model can move as a unit but has no single material.
export function validateLayout(value, list) {
	const edits = validateParts(value, list);
	if (
		edits.some(
			(edit) => "color" in edit || "metalness" in edit || "roughness" in edit,
		)
	)
		throw new Error("Choose a part to edit its material.");
	return edits;
}

function canTransform(mesh, animated) {
	if (animated === true || animated?.has?.(mesh)) return false;
	for (let node = mesh; node; node = node.parent)
		if (node.isSkinnedMesh) return false;
	return true;
}

function readMaterial(part, material) {
	const slots = Array.isArray(material) ? material : [material];
	part.color = `#${slots[0].color.getHexString()}`;
	const pbr = slots.find((slot) => slot.isMeshStandardMaterial);
	if (pbr) {
		part.roughness = pbr.roughness;
		part.metalness = pbr.metalness;
	}
}

function transform(mesh, edit, saved) {
	const { x = 0, y = 0, z = 0, rx, ry, rz, scale } = edit;
	if (x || y || z) {
		saved.position = mesh.position.clone();
		mesh.position.x += x;
		mesh.position.y += y;
		mesh.position.z += z;
	}
	if (rx || ry || rz) {
		saved.quaternion = mesh.quaternion.clone();
		const radians = Math.PI / 180;
		if (rx) mesh.rotateX(rx * radians);
		if (ry) mesh.rotateY(ry * radians);
		if (rz) mesh.rotateZ(rz * radians);
	}
	if (scale && scale !== 1) {
		saved.scale = mesh.scale.clone();
		mesh.scale.multiplyScalar(scale);
	}
}

export function createParts(
	meshes,
	{ animated, groups = false, textures = new Map() } = {},
) {
	const list = meshes.map((mesh, id) => {
		// GLTFLoader names primitives of a multi-material node mesh_0, mesh_1, ...
		const labels =
			!groups && /^mesh_\d+$/.test(mesh.name)
				? [mesh.parent?.name, mesh.material.name]
				: [mesh.name];
		const name = labels
			.filter((label) => typeof label === "string")
			.map((label) => label.slice(0, 96).trim())
			.filter(Boolean)
			.join(" · ")
			.slice(0, 96)
			.replace(/[\p{C}<>]/gu, " ")
			.trim();
		const part = {
			id,
			name: name || `Object ${id + 1}`,
			visible: mesh.visible,
			transformable: canTransform(mesh, animated),
		};
		if (!groups) readMaterial(part, mesh.material);
		if (!groups) part.uv = Boolean(mesh.geometry?.attributes?.uv);
		return part;
	});
	const saved = [];
	let copies = new Map();

	function clear() {
		for (const {
			mesh,
			material,
			visible,
			position,
			quaternion,
			scale,
		} of saved) {
			if (material) mesh.material = material;
			if (visible !== undefined) mesh.visible = visible;
			if (position) mesh.position.copy(position);
			if (quaternion) mesh.quaternion.copy(quaternion);
			if (scale) mesh.scale.copy(scale);
		}
		saved.length = 0;
	}

	function apply(edits) {
		clear();
		// Capture the current global finish and exploded pose, never a prior edit.
		if (!groups)
			for (const part of list) readMaterial(part, meshes[part.id].material);
		const next = new Map();
		const changes = [...edits];
		for (const id of textures.keys()) {
			if (id !== "environment" && !edits.some((item) => item.id === id))
				changes.push({ id });
		}
		for (const edit of changes) {
			const { id, visible, color, roughness, metalness } = edit;
			const mesh = meshes[id];
			const original = { mesh };
			saved.push(original);
			if (visible !== undefined) {
				original.visible = mesh.visible;
				mesh.visible = visible;
			}
			if (list[id].transformable) transform(mesh, edit, original);
			if (groups) continue;
			const map = textures.get(id);
			if (!map && !color && roughness === undefined && metalness === undefined)
				continue;

			// Reuse private materials while dragging, leaving textures shared.
			function paint(source) {
				if (!map && !color && !source.isMeshStandardMaterial) return source;
				const key = `${id}:${source.id}`;
				const copy = next.get(key) ?? copies.get(key) ?? source.clone();
				copies.delete(key);
				next.set(key, copy);
				if (map) copy.map = map;
				if (color) copy.color.set(color);
				else copy.color.copy(source.color);
				if (source.isMeshStandardMaterial) {
					copy.roughness = roughness ?? source.roughness;
					copy.metalness = metalness ?? source.metalness;
				}
				if (source.isMeshPhysicalMaterial) {
					copy.clearcoat = source.clearcoat;
					copy.clearcoatRoughness = source.clearcoatRoughness;
				}
				return copy;
			}
			original.material = mesh.material;
			mesh.material = Array.isArray(mesh.material)
				? mesh.material.map(paint)
				: paint(mesh.material);
		}
		for (const material of copies.values()) material.dispose();
		copies = next;
	}

	return {
		list,
		clear,
		apply,
		dispose() {
			clear();
			for (const material of copies.values()) material.dispose();
			copies.clear();
		},
	};
}
