import * as T from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { LIGHT_DEFAULTS, LIGHT_LIMITS } from "./lighting.mjs";
import { describeMaps } from "./maps.mjs";
import { createParts, validateLayout, validateParts } from "./parts.mjs";
import { sampleTour, validateTour } from "./tour.mjs";
import { validateGLB } from "./validate.mjs";

export const DEFAULTS = Object.freeze({
	...LIGHT_DEFAULTS,
	background: "#e1e9f5",
	color: "#ff622e",
	tint: false,
	metalness: 0.5,
	roughness: 0.32,
	clearcoat: 0,
	clearcoatRoughness: 0.15,
	light: 1,
	lightPreset: 0,
	azimuth: 25,
	elevation: 14,
	zoom: 1.1,
	explode: 0,
	scroll: false,
	spin: false,
	clip: 0,
	playing: false,
	speed: 1,
});

export const SPEED_RANGE = Object.freeze([0.25, 2]);

export function isClip(index, count) {
	return Number.isInteger(index) && index >= 0 && index < Math.max(1, count);
}

// Indices are saved in settings.json. Keep the original lighting at index 0.
const lightPresets = [
	{ environment: 0.88, key: 1.9, rim: 2.5 },
	{ environment: 1.35, key: 0.6, rim: 0.75 },
	{ environment: 0.48, key: 1.2, rim: 6 },
];

export function isLightPreset(value) {
	return Number.isInteger(value) && value >= 0 && value < lightPresets.length;
}

const limits = {
	...LIGHT_LIMITS,
	light: [0, 3],
	azimuth: [-180, 180],
	elevation: [-80, 80],
	zoom: [0.5, 2],
	metalness: [0, 1],
	roughness: [0, 1],
	clearcoat: [0, 1],
	clearcoatRoughness: [0, 1],
	explode: [0, 1],
	speed: SPEED_RANGE,
};
const { clamp, degToRad, euclideanModulo } = T.MathUtils;
const wrapAngle = (angle) => euclideanModulo(angle + 180, 360) - 180;

function environment(renderer) {
	const room = new RoomEnvironment();
	const pmrem = new T.PMREMGenerator(renderer);
	try {
		return pmrem.fromScene(room, 0.035);
	} finally {
		room.dispose();
		pmrem.dispose();
	}
}

// A GLB may share geometry, materials and bitmap sources across its scenes.
function release(scenes, closeImages = true, materials = []) {
	const resources = new Set();
	const images = new Set();
	for (const scene of scenes) {
		scene.traverse((object) => {
			if (object.geometry) resources.add(object.geometry);
			if (object.skeleton) resources.add(object.skeleton);
			if (object.isInstancedMesh) resources.add(object);
			if (!object.material) return;
			for (const material of [object.material].flat()) {
				if (resources.has(material)) continue;
				resources.add(material);
				for (const map of Object.values(material)) {
					if (!map?.isTexture) continue;
					resources.add(map);
					images.add(map.image);
				}
			}
		});
	}
	// Inactive finishes share the mounted textures but own separate shader programs.
	for (const material of materials) resources.add(material);
	for (const item of resources) item.dispose();
	if (closeImages) for (const image of images) image?.close?.();
}

async function decode(buffer) {
	const manager = new T.LoadingManager();
	const blobs = new Set();
	let failed = false;
	manager.onError = () => {
		failed = true;
	};
	manager.setURLModifier((url) => {
		if (!url.startsWith("blob:"))
			throw new Error("Only embedded files are supported.");
		blobs.add(url);
		return url;
	});
	try {
		const gltf = await new GLTFLoader(manager).parseAsync(buffer, "");
		if (failed) {
			release(gltf.scenes);
			throw new Error(
				"A texture could not be decoded. Export with embedded PNG or JPEG images.",
			);
		}
		return gltf;
	} finally {
		for (const url of blobs) URL.revokeObjectURL(url);
	}
}

function finishCopy(material) {
	if (!material.isMeshStandardMaterial || material.isMeshPhysicalMaterial)
		return material.clone();
	const copy = new T.MeshPhysicalMaterial();
	// Standard.copy preserves all texture bindings but replaces the shader defines.
	T.MeshStandardMaterial.prototype.copy.call(copy, material);
	copy.defines.PHYSICAL = "";
	return copy;
}

// Measure in file units before normalizing the scene for the camera.
function modelBounds(scene) {
	const box = new T.Box3().setFromObject(scene);
	const radius = box.getBoundingSphere(new T.Sphere()).radius;
	if (!Number.isFinite(radius) || radius <= 0)
		throw new Error(
			"The default scene needs visible geometry with nonzero size.",
		);
	return box;
}

async function placement(bounds, buffer) {
	validateGLB(buffer);
	const gltf = await decode(buffer);
	try {
		const other = modelBounds(gltf.scene);
		const base = bounds.getSize(new T.Vector3());
		const size = other.getSize(new T.Vector3());
		const fit = base.length() / size.length();
		const scale = Math.min(fit, base.y && size.y ? base.y / size.y : fit);
		const offset = bounds.getCenter(new T.Vector3());
		offset.x =
			bounds.max.x + 0.12 * size.length() * scale - other.min.x * scale;
		const center = other.getCenter(new T.Vector3());
		offset.y -= center.y * scale;
		offset.z -= center.z * scale;
		return { translation: offset.toArray(), scale, name: "Added model" };
	} finally {
		release(gltf.scenes);
	}
}

// Merged files keep the original roots first, followed by one marked group
// per appended model. Keep that exact mesh order for saved part IDs.
function modelGroups(scene) {
	const roots = [...scene.children];
	const first = roots.findIndex((node) => node.userData.web3dModel === true);
	if (
		first < 1 ||
		roots.slice(first).some((node) => node.userData.web3dModel !== true)
	)
		return [];
	return [
		roots.slice(0, first),
		...roots.slice(first).map((node) => [node]),
	].map((nodes) => {
		const model = new T.Group();
		const content = new T.Group();
		content.add(...nodes);
		const box = modelBounds(content);
		box.getCenter(model.position);
		content.position.copy(model.position).negate();
		model.add(content);
		scene.add(model);
		return model;
	});
}

function textureFrom({ width, height, slot, format, pixels }) {
	const hdr = format === "rgba16f";
	const texture = new T.DataTexture(
		hdr ? new Uint16Array(pixels) : new Uint8Array(pixels),
		width,
		height,
		T.RGBAFormat,
		hdr ? T.HalfFloatType : T.UnsignedByteType,
	);
	texture.colorSpace = hdr ? T.LinearSRGBColorSpace : T.SRGBColorSpace;
	texture.magFilter = T.LinearFilter;
	if (slot === "environment") {
		texture.flipY = true;
		texture.mapping = T.EquirectangularReflectionMapping;
		texture.minFilter = T.LinearFilter;
	} else {
		texture.wrapS = texture.wrapT = T.RepeatWrapping;
		texture.generateMipmaps = true;
		texture.minFilter = T.LinearMipmapLinearFilter;
	}
	texture.needsUpdate = true;
	return texture;
}

function isVisible(object) {
	for (let node = object; node; node = node.parent)
		if (!node.visible) return false;
	return true;
}

function prepare({ scene, scenes, parser, animations }, maps) {
	const models = modelGroups(scene);
	const box = modelBounds(scene);
	const bounds = box.clone();
	const center = box.getCenter(new T.Vector3());
	const radius = box.getBoundingSphere(new T.Sphere()).radius;

	// Authors can set extras.explode to a local [x, y, z] offset per part.
	let group = scene;
	while (group.children.length === 1 && !group.children[0].geometry)
		group = group.children[0];
	const origin = group.worldToLocal(center.clone());
	const parts = group.children.map((part) => {
		const rest = part.position.clone();
		const bounds = new T.Box3().setFromObject(part);
		const offset = new T.Vector3();
		const vector = part.userData.explode;
		if (
			Array.isArray(vector) &&
			vector.length === 3 &&
			vector.every(Number.isFinite) &&
			new T.Vector3()
				.fromArray(vector)
				.applyMatrix3(new T.Matrix3().setFromMatrix4(group.matrixWorld))
				.length() <=
				32 * radius
		)
			offset.fromArray(vector);
		else if (!bounds.isEmpty() && group.children.length > 1)
			offset
				.copy(group.worldToLocal(bounds.getCenter(new T.Vector3())))
				.sub(origin);
		return { part, rest, offset };
	});
	const targets = new Map();
	const animated = new Set();
	if (animations.length)
		scene.traverse((node) => targets.set(node.name || node.uuid, node));
	const clips = animations.filter((clip) => {
		// A GLB can include animations for other scenes.
		clip.tracks = clip.tracks.filter((track) => {
			const [name, path] = track.name.split(".");
			const node = targets.get(name);
			if (!node) return false;
			if (path !== "morphTargetInfluences") animated.add(node);
			const size =
				path === "morphTargetInfluences"
					? node.morphTargetInfluences?.length
					: path === "quaternion"
						? 4
						: path === "position" || path === "scale"
							? 3
							: 0;
			const cubic =
				track.createInterpolant.isInterpolantFactoryMethodGLTFCubicSpline;
			if (!size || track.getValueSize() !== size * (cubic ? 3 : 1))
				throw new Error("Invalid GLB animation track.");
			return true;
		});
		clip.resetDuration();
		return Number.isFinite(clip.duration) && clip.duration > 0;
	});
	const names = clips.map(({ name }, index) => {
		const label =
			typeof name === "string" &&
			name
				.slice(0, 96)
				.replace(/[\p{C}<>]/gu, " ")
				.trim();
		return label || `Clip ${index + 1}`;
	});
	const mixer = clips.length ? new T.AnimationMixer(scene) : null;
	let action;

	const pivot = new T.Group();
	pivot.add(scene);
	const half = new T.Vector3();
	const layout = createParts(models, { groups: true });
	// Share one contact shadow material. Keep draw calls bounded on dense imports.
	const contacts =
		models.length <= 12
			? models.map((model) => ({ model, box: new T.Box3() }))
			: [];
	let offsets = [];
	let spread;
	function arrange(amount, changes = offsets) {
		if (amount === spread && changes === offsets) return;
		if (changes !== offsets) offsets = validateLayout(changes, layout.list);
		spread = amount;
		// Refit from the rest pose, even if a clip is paused mid-motion.
		const time = action?.time;
		action?.stop();
		layout.clear();
		for (const { part, rest, offset } of parts)
			part.position.copy(rest).addScaledVector(offset, amount);
		layout.apply(offsets);
		// Measure in the original coordinate system, then normalize to a unit sphere.
		pivot.scale.setScalar(1);
		pivot.position.setScalar(0);
		pivot.updateMatrixWorld(true);
		box.setFromObject(scene);
		box.getSize(half).multiplyScalar(0.5);
		const scale = 1 / half.length();
		pivot.scale.setScalar(scale);
		box.getCenter(pivot.position).multiplyScalar(-scale);
		half.multiplyScalar(scale);
		if (contacts.length) {
			pivot.updateMatrixWorld(true);
			for (const item of contacts) item.box.setFromObject(item.model);
		}
		if (action) {
			action.time = time;
			action.play();
			mixer.update(0);
		}
	}
	arrange(0);

	const meshes = [];
	scene.traverse((o) => {
		if (o.isMesh) meshes.push(o);
		if (o.isLight) o.visible = false;
	});
	if (!meshes.length)
		throw new Error("Choose a GLB with a mesh in its default scene.");
	const textures = new Map();
	for (const map of maps) {
		if (map.slot === "environment") {
			if (map.width < 64)
				throw new Error("Use a panorama at least 64 pixels wide.");
		} else if (!meshes[map.slot]?.geometry.attributes.uv)
			throw new Error(
				"Choose a part with UV coordinates to apply a color texture.",
			);
		textures.set(map.slot, textureFrom(map));
	}
	// GLTFLoader may replace the source mesh name with its node's name
	// or create a parent group for a mesh with several primitives.
	const paintable = (mesh, material) => {
		const id = parser.associations.get(mesh)?.meshes;
		return (
			mesh.name.startsWith("Paint") ||
			parser.json.meshes[id]?.name?.startsWith?.("Paint") ||
			mesh.parent?.name.startsWith("Paint") ||
			material.name === "Finish"
		);
	};
	// Paint/Finish opt-in applies only to the model that declares it.
	const fallback = new Set();
	for (const model of models.length ? models : [scene]) {
		const surfaces = [];
		model.traverse((node) => {
			if (node.isMesh) surfaces.push(node);
		});
		if (
			!surfaces.some((mesh) =>
				[mesh.material].flat().some((material) => paintable(mesh, material)),
			)
		)
			for (const mesh of surfaces) fallback.add(mesh);
	}
	// Clone only the editable surfaces. Painted and unpainted parts can share a material.
	const variants = new Map();
	const rims = new Map();
	const slots = [];
	for (const mesh of meshes) {
		const paintAll = fallback.has(mesh);
		function register(target, key) {
			const material = target[key];
			const isRim =
				!paintAll && (mesh.name.startsWith("Rim") || material.name === "Rim");
			if (!isRim && !paintAll && !paintable(mesh, material)) return;
			const list = isRim ? rims : variants;
			if (!list.has(material))
				list.set(material, isRim ? material.clone() : finishCopy(material));
			slots.push({ target, key, isRim, material, copy: list.get(material) });
		}
		if (Array.isArray(mesh.material)) {
			mesh.material = mesh.material.slice();
			for (const index of mesh.material.keys()) register(mesh.material, index);
		} else register(mesh, "material");
	}
	const materials = [...variants, ...rims].flat();

	// Keep exploded offsets independent of animated local translations.
	if (mixer) {
		for (const entry of parts) {
			if (!entry.offset.lengthSq()) continue;
			const mount = new T.Group();
			group.add(mount);
			mount.add(entry.part);
			entry.part = mount;
			entry.rest.setScalar(0);
		}
	}

	const objects = createParts(meshes, { animated, textures });
	let meshIndex = 0;
	for (const [index, model] of models.entries()) {
		const from = meshIndex;
		model.traverse((node) => {
			if (node.isMesh) objects.list[meshIndex++].model = index;
		});
		const count = meshIndex - from;
		layout.list[index].name =
			`Model ${index + 1} · ${count} ${count === 1 ? "part" : "parts"}`;
	}
	let edits = [];
	return {
		pivot,
		half,
		bounds,
		contacts,
		objects,
		originalRim: rims.size
			? `#${rims.keys().next().value.color.getHexString()}`
			: null,
		environment: textures.get("environment"),
		layout,
		meshes,
		materials,
		skinned: meshes.filter((mesh) => mesh.isSkinnedMesh),
		mixer,
		names,
		select(index) {
			if (!mixer || action?.getClip() === clips[index]) return;
			action?.stop();
			action = mixer.clipAction(clips[index]).play();
			mixer.update(0);
		},
		style(settings, changes = edits, positions) {
			if (changes !== edits) edits = validateParts(changes, objects.list);
			objects.clear();
			arrange(settings.explode, positions);
			this.finish(settings);
			objects.apply(edits);
			this.hasSurface = meshes.some(isVisible);
		},
		finish(settings) {
			for (const { target, key, isRim, material, copy } of slots) {
				const edited = isRim ? settings.rimColor : settings.tint;
				target[key] = edited ? copy : material;
			}
			if (settings.rimColor)
				for (const rim of rims.values()) rim.color.set(settings.rimColor);
			if (!settings.tint) return;
			for (const m of variants.values()) {
				m.color.set(settings.color);
				if (!m.isMeshPhysicalMaterial) continue;
				m.metalness = settings.metalness;
				m.roughness = settings.roughness;
				m.clearcoat = settings.clearcoat;
				m.clearcoatRoughness = settings.clearcoatRoughness;
			}
		},
		dispose() {
			objects.dispose();
			for (const texture of textures.values()) texture.dispose();
			layout.dispose();
			mixer?.stopAllAction();
			mixer?.uncacheRoot(scene);
			pivot.removeFromParent();
			release(scenes, true, materials);
		},
	};
}

function floorShadow() {
	// Fade the ground at the viewport edge, so it never draws a hard line
	// against the surrounding page when a close view crops the shadow.
	const shadow = new T.Mesh(
		new T.PlaneGeometry(1, 1),
		new T.ShaderMaterial({
			uniforms: { strength: { value: 1 } },
			vertexShader: `
				varying vec2 local;
				varying vec3 clip;
				void main() {
					local = uv * 2.0 - 1.0;
					gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
					clip = gl_Position.xyw;
				}`,
			fragmentShader: `
				varying vec2 local;
				varying vec3 clip;
				uniform float strength;
				void main() {
					vec2 position = abs(clip.xy / clip.z);
					float edge = 1.0 - smoothstep(0.76, 1.0, max(position.x, position.y));
					float falloff = max(0.0, 1.0 - length(local));
					gl_FragColor = vec4(0.0, 0.0, 0.0, strength * edge * 0.33 * falloff * sqrt(falloff));
				}`,
			transparent: true,
			depthWrite: false,
			toneMapped: false,
		}),
	);
	shadow.rotation.x = -Math.PI / 2;
	return shadow;
}

export function createViewer(
	canvas,
	{ onChange, onError, onStats, onRender, onCamera, homeView } = {},
) {
	const gl = canvas.getContext("webgl2", { antialias: true });
	if (!gl) throw new Error("WebGL 2 is required for this viewer.");
	const renderer = new T.WebGLRenderer({
		canvas,
		context: gl,
		antialias: true,
	});
	renderer.toneMapping = T.ACESFilmicToneMapping;
	const scene = new T.Scene();
	const camera = new T.PerspectiveCamera(32);
	const key = new T.DirectionalLight(0xfff5eb);
	const rim = new T.DirectionalLight(0xe1eaff);
	const up = new T.Vector3(0, 1, 0);
	const shadow = floorShadow();
	const shadows = [shadow];
	scene.add(key, rim, shadow);
	scene.background = new T.Color();
	let studio = environment(renderer);
	scene.environment = studio.texture;

	const settings = { ...DEFAULTS };
	let tour = [];
	const coarse = matchMedia("(pointer: coarse)");
	const reduced = matchMedia("(prefers-reduced-motion: reduce)");
	const events = new AbortController();
	const { signal } = events;
	let active,
		generation = 0,
		lost = false,
		visible = true;
	let request = 0,
		spin = 0,
		scroll = 0,
		last = 0,
		sample = 0,
		frames = 0;

	const raycaster = new T.Raycaster();
	const ndc = new T.Vector3();
	const forward = new T.Vector3();
	const world = new T.Vector3();
	let boundsDirty = false;

	function surface(maxDistance = Infinity) {
		// Three caches skin bounds across poses. Refresh only for the first ray of a frame.
		if (boundsDirty) {
			for (const mesh of active.skinned) {
				mesh.boundingBox = null;
				mesh.computeBoundingSphere();
			}
			boundsDirty = false;
		}
		raycaster.setFromCamera(ndc, camera);
		// Near and far are plane depths, while ray distances are measured along the ray.
		const cosine = raycaster.ray.direction.dot(
			camera.getWorldDirection(forward),
		);
		raycaster.near = camera.near / cosine;
		raycaster.far = Math.min(camera.far / cosine, maxDistance);
		return raycaster
			.intersectObjects(active.meshes, false)
			.find(({ object }) => isVisible(object));
	}

	function hitAt(clientX, clientY) {
		if (
			!active ||
			lost ||
			gl.isContextLost() ||
			!Number.isFinite(clientX) ||
			!Number.isFinite(clientY)
		)
			return null;
		const rect = canvas.getBoundingClientRect();
		const x = (clientX - rect.left - canvas.clientLeft) / canvas.clientWidth;
		const y = (clientY - rect.top - canvas.clientTop) / canvas.clientHeight;
		if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return null;
		ndc.set(x * 2 - 1, 1 - y * 2, 0);
		return surface();
	}

	function project(point, anchor) {
		if (
			!active ||
			lost ||
			!Array.isArray(point) ||
			point.length !== 3 ||
			!point.every(Number.isFinite)
		)
			return null;
		const reference = anchor ? active.meshes[anchor.id] : active.pivot;
		if (!reference || !isVisible(reference)) return null;
		world.fromArray(anchor?.point ?? point).applyMatrix4(reference.matrixWorld);
		ndc.copy(world).project(camera);
		const { x, y, z } = ndc;
		if (!(Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) <= 1)) return null;
		// Leave a small gap at the pinned surface in the normalized scene.
		if (surface(world.distanceTo(camera.position) - 0.0001)) return null;
		return {
			x: ((x + 1) * canvas.clientWidth) / 2,
			y: ((1 - y) * canvas.clientHeight) / 2,
		};
	}

	function followsTour() {
		return settings.scroll && !reduced.matches && tour.length > 1;
	}

	function view() {
		if (followsTour()) return sampleTour(tour, scroll / 180);
		const { azimuth, elevation, zoom } = settings;
		return {
			azimuth: wrapAngle(azimuth + spin + scroll),
			elevation,
			zoom,
		};
	}

	function draw(moving = false) {
		const w = canvas.clientWidth,
			h = canvas.clientHeight;
		if (!w || !h || !active || lost || gl.isContextLost()) return;
		// Reduce overdraw on dense touchscreens. Always render the final frame at full detail.
		const dpr = Math.min(
			devicePixelRatio,
			moving && coarse.matches ? 1.5 : 2,
			Math.sqrt(2000000 / (w * h)),
			renderer.capabilities.maxTextureSize / Math.max(w, h),
		);
		const width = Math.max(1, Math.floor(w * dpr)),
			height = Math.max(1, Math.floor(h * dpr));
		if (canvas.width !== width || canvas.height !== height)
			renderer.setSize(width, height, false);
		scene.background.set(settings.background);
		const preset = lightPresets[settings.lightPreset];
		scene.environmentIntensity = settings.light * preset.environment;
		const rotation = degToRad(settings.lightAngle);
		key.position.set(-4, settings.lightHeight, 5).applyAxisAngle(up, rotation);
		rim.position.set(3, 3, -4).applyAxisAngle(up, rotation);
		scene.environmentRotation.y = rotation;
		renderer.toneMappingExposure = settings.exposure;
		shadow.material.uniforms.strength.value = settings.shadow;
		key.intensity = settings.light * preset.key;
		rim.intensity = settings.light * preset.rim;

		const { x, y, z } = active.half;
		while (shadows.length < active.contacts.length) {
			const copy = shadow.clone();
			scene.add(copy);
			shadows.push(copy);
		}
		for (const [i, plane] of shadows.entries()) {
			const item = active.contacts[i];
			plane.visible =
				settings.shadow > 0 &&
				active.hasSurface &&
				(item ? item.model.visible : !i);
			if (!plane.visible) continue;
			if (item) {
				const { min, max } = item.box;
				plane.position.set(
					(min.x + max.x) / 2,
					min.y - 0.004,
					(min.z + max.z) / 2,
				);
				plane.scale.set(
					Math.max((max.x - min.x) * 1.65, 0.25),
					Math.max((max.z - min.z) * 1.65, 0.25),
					1,
				);
			} else {
				plane.position.set(0, -y - 0.004, 0);
				plane.scale.set(Math.max(x * 3.3, 0.4), Math.max(z * 3.3, 0.4), 1);
			}
		}
		const current = view();
		const pitch = degToRad(current.elevation);
		const yaw = degToRad(current.azimuth);
		// Fit the projected bounds for a full horizontal orbit, including portrait canvases.
		const across = Math.hypot(x, z);
		const rise = Math.min(
			1,
			y * Math.cos(pitch) + across * Math.abs(Math.sin(pitch)),
		);
		camera.aspect = w / h;
		const span = Math.max(across / camera.aspect, rise, 0.15);
		const distance = 1 + (span * 1.08) / Math.tan(degToRad(camera.fov / 2));
		camera.position.setFromSphericalCoords(distance, Math.PI / 2 - pitch, yaw);
		// The soft contact shadow extends beyond the model's unit sphere.
		camera.near = Math.max(0.01, distance - 2);
		camera.far = distance + 2;
		camera.zoom = current.zoom;
		camera.lookAt(0, 0, 0);
		camera.updateProjectionMatrix();
		renderer.render(scene, camera);
		boundsDirty = true;
		onRender?.(project);
		if (followsTour()) onCamera?.(current, scroll / 180);
	}

	function schedule() {
		if (
			active &&
			!request &&
			!signal.aborted &&
			!lost &&
			visible &&
			!document.hidden
		)
			request = requestAnimationFrame(frame);
	}

	function frame(now) {
		request = 0;
		if (
			signal.aborted ||
			!active ||
			lost ||
			!visible ||
			document.hidden ||
			gl.isContextLost() ||
			!canvas.clientWidth ||
			!canvas.clientHeight
		)
			return;
		const dt = last ? Math.min((now - last) / 1000, 0.08) : 0;
		if (now - last > 250) {
			sample = now;
			frames = 0;
		}
		last = now;
		const spinning = settings.spin && !reduced.matches && !followsTour();
		spin = spinning ? (spin + dt * 24) % 360 : 0;
		let target = 0;
		if (settings.scroll && !reduced.matches) {
			const range = document.documentElement.scrollHeight - innerHeight;
			if (range > 0) target = 180 * clamp(scrollY / range, 0, 1);
			scroll = T.MathUtils.damp(scroll, target, 12, dt);
		} else scroll = 0;
		if (Math.abs(target - scroll) < 0.05) scroll = target;
		const moving = settings.playing || spinning || scroll !== target;
		try {
			if (settings.playing) active.mixer.update(dt * settings.speed);
			draw(moving || drag?.horizontal);
		} catch (error) {
			if (onError) onError(error);
			else throw error;
			return;
		}
		frames++;
		if (onStats && now - sample >= 500) {
			onStats({ fps: Math.round((1000 * frames) / (now - sample)) });
			frames = 0;
			sample = now;
		}
		if (moving) schedule();
	}

	function set(patch) {
		if (signal.aborted) return;
		const { playing, clip } = settings;
		const count = active?.names.length ?? 0;
		// Pause on the visible frame. Explicit camera presets still win.
		if (settings.spin && patch.spin === false && patch.azimuth === undefined)
			settings.azimuth = wrapAngle(settings.azimuth + spin);
		for (const [key, value] of Object.entries(patch)) {
			if (key === "rimColor") {
				if (value === null) delete settings.rimColor;
				if (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value))
					settings.rimColor = value;
				continue;
			}
			if (!Object.hasOwn(DEFAULTS, key)) continue;
			if (key === "lightPreset") {
				if (isLightPreset(value)) settings.lightPreset = value;
			} else if (key === "clip") {
				if (isClip(value, count)) settings.clip = value;
			} else if (Object.hasOwn(limits, key)) {
				if (Number.isFinite(value))
					settings[key] = clamp(value, ...limits[key]);
			} else if (typeof DEFAULTS[key] === "boolean") {
				if (typeof value === "boolean") settings[key] = value;
			} else if (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value))
				settings[key] = value;
		}
		if (!count) settings.playing = false;
		if (clip !== settings.clip) active.select(settings.clip);
		if (settings.playing && (!playing || clip !== settings.clip)) last = 0;
		if (!settings.spin) spin = 0;
		if (!settings.scroll) scroll = 0;
		if (
			"explode" in patch ||
			"tint" in patch ||
			"color" in patch ||
			"metalness" in patch ||
			"roughness" in patch ||
			"clearcoat" in patch ||
			"clearcoatRoughness" in patch ||
			"rimColor" in patch
		)
			active?.style(settings);
		schedule();
	}

	function manual(patch) {
		if (!active || lost) return;
		if (followsTour()) {
			patch = { ...view(), spin: false, scroll: false, ...patch };
		}
		if (settings.spin && patch.spin !== false) {
			patch.spin = false;
			patch.azimuth = (patch.azimuth ?? settings.azimuth) + spin;
		}
		if (patch.azimuth !== undefined) patch.azimuth = wrapAngle(patch.azimuth);
		set(patch);
		onChange?.(
			Object.fromEntries(Object.keys(patch).map((key) => [key, settings[key]])),
		);
	}

	const touchAction = canvas.style.touchAction;
	canvas.style.touchAction = "pan-y pinch-zoom";
	let drag;
	canvas.addEventListener(
		"pointerdown",
		(e) => {
			if (!active || e.button !== 0 || !e.isPrimary) return;
			canvas.setPointerCapture(e.pointerId);
			drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
		},
		{ signal },
	);
	canvas.addEventListener(
		"lostpointercapture",
		(event) => {
			if (!drag || event.pointerId !== drag.id) return;
			if (drag.horizontal) schedule();
			drag = null;
		},
		{ signal },
	);
	canvas.addEventListener(
		"pointermove",
		(e) => {
			if (!drag || drag.id !== e.pointerId) return;
			const dx = e.clientX - drag.x,
				dy = e.clientY - drag.y;
			if (e.pointerType === "touch" && !drag.horizontal) {
				if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(dy)) return;
				drag.horizontal = true;
			}
			drag.x = e.clientX;
			drag.y = e.clientY;
			const factor =
				180 / Math.max(180, Math.min(canvas.clientHeight, canvas.clientWidth));
			const current = followsTour() ? view() : settings;
			manual({
				azimuth: current.azimuth - dx * factor,
				elevation: current.elevation + dy * factor,
			});
		},
		{ signal },
	);
	canvas.addEventListener(
		"wheel",
		(e) => {
			if (
				!active ||
				e.ctrlKey ||
				settings.scroll ||
				document.activeElement !== canvas
			)
				return;
			e.preventDefault();
			manual({ zoom: settings.zoom * Math.exp(-Math.sign(e.deltaY) * 0.08) });
		},
		{ passive: false, signal },
	);
	canvas.addEventListener(
		"keydown",
		(e) => {
			if (e.ctrlKey || e.metaKey || e.altKey || !active) return;
			const home = homeView?.() ?? DEFAULTS;
			const { azimuth, elevation, zoom } = followsTour() ? view() : settings;
			const changes = {
				ArrowLeft: { azimuth: azimuth - 5 },
				ArrowRight: { azimuth: azimuth + 5 },
				ArrowUp: { elevation: elevation + 5 },
				ArrowDown: { elevation: elevation - 5 },
				"+": { zoom: zoom + 0.1 },
				"=": { zoom: zoom + 0.1 },
				"-": { zoom: zoom - 0.1 },
				Home: {
					azimuth: home.azimuth,
					elevation: home.elevation,
					zoom: home.zoom,
					spin: false,
				},
			};
			if (!Object.hasOwn(changes, e.key)) return;
			e.preventDefault();
			manual(changes[e.key]);
		},
		{ signal },
	);
	canvas.addEventListener(
		"webglcontextlost",
		(e) => {
			e.preventDefault();
			lost = true;
			last = 0;
			// Discard GPU handles before Three creates a new context. Keep CPU-side images.
			studio.dispose();
			release([scene], false, active?.materials);
		},
		{ signal },
	);
	canvas.addEventListener(
		"webglcontextrestored",
		() => {
			studio = environment(renderer);
			scene.environment = active?.environment ?? studio.texture;
			lost = false;
			schedule();
		},
		{ signal },
	);
	reduced.addEventListener(
		"change",
		() => {
			if (reduced.matches && settings.playing) {
				settings.playing = false;
				onChange?.({ playing: false });
			}
			schedule();
		},
		{ signal },
	);
	window.addEventListener(
		"scroll",
		() => {
			if (settings.scroll) schedule();
		},
		{ passive: true, signal },
	);
	window.addEventListener("resize", schedule, { signal });
	document.addEventListener(
		"visibilitychange",
		() => {
			last = 0;
			schedule();
		},
		{ signal },
	);
	const size = new ResizeObserver(schedule);
	size.observe(canvas);
	const viewport = new IntersectionObserver(([entry]) => {
		visible = entry.isIntersecting;
		if (!visible) last = 0;
		schedule();
	});
	viewport.observe(canvas);

	return {
		set,
		view,
		async poster() {
			if (
				!active ||
				lost ||
				gl.isContextLost() ||
				!canvas.clientWidth ||
				!canvas.clientHeight
			)
				throw new Error("Wait for a visible 3D preview.");
			// The drawing buffer is transient. Snapshot it in the render task,
			// without forcing expensive preserveDrawingBuffer on every frame.
			draw(false);
			const blob = await new Promise((resolve) =>
				canvas.toBlob(resolve, "image/jpeg", 0.92),
			);
			if (!blob?.size || blob.type !== "image/jpeg")
				throw new Error("The browser could not capture the 3D preview.");
			return blob;
		},
		pick(clientX, clientY) {
			const hit = hitAt(clientX, clientY);
			return hit ? active.pivot.worldToLocal(hit.point).toArray() : null;
		},
		pickHotspot(clientX, clientY) {
			const hit = hitAt(clientX, clientY);
			if (!hit) return null;
			const { object, point } = hit;
			const pin = { point: active.pivot.worldToLocal(point.clone()).toArray() };
			// Rigid nodes keep a stable local position across model and part edits.
			// Deforming geometry needs a barycentric anchor, so keep its scene point.
			if (!object.isSkinnedMesh && !object.morphTargetInfluences?.length) {
				const local = object.worldToLocal(point).toArray();
				if (local.every((n) => Math.abs(n) <= 1000))
					pin.anchor = { id: active.meshes.indexOf(object), point: local };
			}
			return pin;
		},
		pickPart(clientX, clientY) {
			const hit = hitAt(clientX, clientY);
			return hit ? active.meshes.indexOf(hit.object) : -1;
		},
		parts: () => active?.objects.list ?? [],
		rim: () => active?.originalRim,
		models: () => active?.layout.list ?? [],
		setLayout(layout) {
			active?.style(settings, undefined, layout);
			schedule();
		},
		setParts(edits) {
			active?.style(settings, edits);
			schedule();
		},
		setTour(shots) {
			tour = validateTour(shots);
			schedule();
		},
		placement: (buffer) => placement(active.bounds, buffer),
		get: () => ({ ...settings }),
		clips: () => active?.names.slice() ?? [],
		rewind() {
			if (!active?.mixer) return;
			active.mixer.setTime(0);
			last = 0;
			schedule();
		},
		async load(
			buffer,
			{
				parts = [],
				layout = [],
				tour: shots = [],
				maps = [],
				hotspots = [],
			} = {},
		) {
			if (signal.aborted) throw new Error("Viewer has been disposed.");
			const nextTour = validateTour(shots);
			const version = ++generation;
			const stats = validateGLB(buffer);
			describeMaps(maps, buffer.byteLength);
			const gltf = await decode(buffer);
			const previous = active;
			const previousTour = tour;
			try {
				if (signal.aborted || version !== generation)
					throw new DOMException("Model load superseded.", "AbortError");
				active = prepare(gltf, maps);
				if (hotspots.some((pin) => pin.anchor && !active.meshes[pin.anchor.id]))
					throw new Error("A hotspot refers to a missing object.");
				scene.environment = active.environment ?? studio.texture;
				active.style(settings, parts, layout);
				tour = nextTour;
				active.select(0);
				scene.add(active.pivot);
				previous?.pivot.removeFromParent();
				draw();
			} catch (error) {
				if (active !== previous) active.dispose();
				else release(gltf.scenes);
				active = previous;
				tour = previousTour;
				scene.environment = active?.environment ?? studio.texture;
				if (active) scene.add(active.pivot);
				schedule();
				throw error;
			}
			previous?.dispose();
			settings.clip = 0;
			settings.playing = false;
			settings.speed = 1;
			if (settings.spin || settings.scroll) schedule();
			return stats;
		},
		dispose() {
			if (signal.aborted) return;
			events.abort();
			cancelAnimationFrame(request);
			size.disconnect();
			viewport.disconnect();
			canvas.style.touchAction = touchAction;
			active?.dispose();
			active = null;
			release([shadow]);
			studio.dispose();
			renderer.dispose();
			if (!gl.isContextLost()) {
				gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
				gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
			}
		},
	};
}
