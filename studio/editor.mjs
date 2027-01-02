import { mountDraft } from "./draft.mjs";
import { examples } from "./examples.mjs";
import { mountFinishes } from "./finishes-ui.mjs";
import { createHotspots, MAX_HOTSPOTS, validateHotspots } from "./hotspots.mjs";
import { LIGHT_DEFAULTS, LIGHT_LIMITS } from "./lighting.mjs";
import { mapBytes } from "./maps.mjs";
import { mountParts } from "./parts-ui.mjs";
import { decodeProject, encodeProject, MAX_PROJECT_BYTES } from "./project.mjs";
import { mountTour } from "./tour-ui.mjs";

const byId = (id) => document.getElementById(id);
const { body } = document;
const canvas = document.querySelector("canvas");
const status = byId("status");
const title = byId("title");
const metrics = byId("metrics");
const play = byId("play");
const addPin = byId("add-hotspot");
const pinList = byId("hotspot-select");
const pinTitle = byId("hotspot-title");
const pinText = byId("hotspot-text");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const fileLimit = 32 * 1024 * 1024;
const defaultTitle = "Untitled scene";
const swatches = [
	["Silver", "#d5d5ce"],
	["Graphite", "#333536"],
	["Tangerine", "#ff622e"],
	["Cobalt", "#3657a1"],
	["Olive", "#778366"],
	["Rose", "#da9188"],
];

let viewer,
	defaults,
	initial,
	source,
	busy = false,
	lost = false;
let messageTimer;
function notify(message, error = false) {
	clearTimeout(messageTimer);
	status.toggleAttribute("data-error", error);
	status.textContent = message;
	if (!error && !busy)
		messageTimer = setTimeout(() => {
			status.textContent = "";
		}, 3400);
}

function updateControls() {
	const ready = Boolean(viewer && source && !busy && !lost);
	body.toggleAttribute("data-ready", ready);
	byId("import").disabled = !viewer || busy || lost;
	byId("open-project").disabled = !viewer || busy || lost;
	for (const id of ["controls", "export", "save-project", "reset", "title"])
		byId(id).disabled = !ready;
	updateHistory();
	canvas.inert = !ready;
}

function range(section, id, label, min, max, step, unit = "") {
	const row = document.createElement("label");
	row.className = "line";
	row.htmlFor = id;
	const control = document.createElement("input");
	Object.assign(control, { id, type: "range", min, max, step });
	const value = document.createElement("span");
	value.className = "value";
	value.setAttribute("aria-hidden", "true");
	value.dataset.unit = unit;
	row.append(label, control, value);
	byId(section).append(row);
}
range("lighting", "light", "Intensity", 0, 3, 0.01, "×");
range(
	"lighting-controls",
	"lightAngle",
	"Direction",
	...LIGHT_LIMITS.lightAngle,
	1,
	"°",
);
range(
	"lighting-controls",
	"lightHeight",
	"Key height",
	...LIGHT_LIMITS.lightHeight,
	0.1,
);
range(
	"lighting-controls",
	"exposure",
	"Exposure",
	...LIGHT_LIMITS.exposure,
	0.01,
	"×",
);
range("lighting-controls", "shadow", "Shadow", ...LIGHT_LIMITS.shadow, 0.01);
byId("reset-lighting").onclick = () => apply(LIGHT_DEFAULTS);
range("finish", "roughness", "Roughness", 0, 1, 0.01);
range("finish", "metalness", "Metalness", 0, 1, 0.01);
range("finish", "clearcoat", "Clearcoat", 0, 1, 0.01);
range("finish", "clearcoatRoughness", "Coat roughness", 0, 1, 0.01);
range("camera", "azimuth", "Azimuth", -180, 180, 1, "°");
range("camera", "elevation", "Elevation", -80, 80, 1, "°");
range("camera", "zoom", "Zoom", 0.5, 2, 0.01, "×");
range("assembly", "explode", "Explode", 0, 1, 0.01);

const presets = new Map();
function bindPreset(button, patch) {
	presets.set(button, patch);
	button.onclick = () => apply(patch);
}
bindPreset(byId("default-light"), { lightPreset: 0 });
bindPreset(byId("soft-fill"), { lightPreset: 1 });
bindPreset(byId("rim"), { lightPreset: 2 });
byId("rim-reset").onclick = () => apply({ rimColor: null });
const uncoated = { tint: true, clearcoat: 0, clearcoatRoughness: 0.15 };
const matte = { ...uncoated, metalness: 0, roughness: 0.98 };
bindPreset(byId("matte"), matte);
bindPreset(byId("chrome"), {
	...uncoated,
	color: "#ced5db",
	metalness: 1,
	roughness: 0.14,
});
for (const [name, color] of swatches) {
	const button = document.createElement("button");
	button.type = "button";
	button.title = name;
	button.setAttribute("aria-label", name);
	button.style.backgroundColor = color;
	button.dataset.color = color;
	bindPreset(button, { color, tint: true });
	byId("color").before(button);
}
function sync(values) {
	for (const [id, value] of Object.entries(values)) {
		const field = byId(id);
		if (!field) continue;
		if (field.type === "checkbox") {
			field.checked = value;
			field.setAttribute("aria-checked", String(value));
		} else {
			field.value = value;
			if (id === "speed" && !field.value) {
				const option = new Option(`${value}×`, String(value), false, true);
				option.dataset.custom = "";
				field.add(option);
			}
		}
		if (field.type === "range") {
			const output = field.nextElementSibling;
			const ratio = (field.valueAsNumber - field.min) / (field.max - field.min);
			field.style.setProperty("--percent", `${ratio * 100}%`);
			output.textContent =
				field.valueAsNumber.toFixed(field.step === "1" ? 0 : 2) +
				output.dataset.unit;
			field.setAttribute("aria-valuetext", output.textContent);
		}
	}
	if ("background" in values) {
		const { background } = values;
		byId("bg-text").textContent = background;
		const [r, g, b] = background
			.slice(1)
			.match(/../g)
			.map((c) => {
				const n = Number.parseInt(c, 16) / 255;
				return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
			});
		const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
		const panel = document.querySelector(".workspace");
		panel.style.setProperty("--stage", background);
		panel.style.setProperty("--ink", luminance > 0.179 ? "#000" : "#fff");
	}
	if ("tint" in values || "lightPreset" in values) {
		finishUI.sync(values);
		byId("rim-controls").hidden = !viewer?.rim();
		byId("rim-reset").disabled = !values.rimColor;
		byId("rimColor").value = values.rimColor ?? viewer?.rim() ?? "#999999";
		for (const [button, patch] of presets) {
			const active = Object.entries(patch).every(
				([key, value]) => values[key] === value,
			);
			button.setAttribute("aria-pressed", String(active));
		}
	}
	if (values.spin === false) delete metrics.dataset.fps;
	if ("playing" in values) {
		play.textContent = values.playing ? "Pause" : "Play";
		play.setAttribute("aria-pressed", String(values.playing));
	}
	if ("scroll" in values) {
		const touring = values.scroll && !reduced.matches;
		if (body.hasAttribute("data-scroll") !== touring) window.scrollTo(0, 0);
		body.toggleAttribute("data-scroll", touring);
		byId("hint").textContent = !touring
			? "Drag to orbit"
			: tour.length > 1
				? "Scroll through shots"
				: "Scroll to orbit";
	}
}

function apply(values, group) {
	if (!busy) {
		tourUI.stop();
		if (
			tour.length > 1 &&
			viewer.get().scroll &&
			!reduced.matches &&
			("azimuth" in values ||
				"elevation" in values ||
				"zoom" in values ||
				values.spin ||
				values.scroll === false)
		)
			values = { ...viewer.view(), scroll: false, ...values };
		if (tour.length > 1 && values.scroll) values = { ...values, spin: false };
	}
	viewer.set(values);
	sync(viewer.get());
	if (source) partsUI.update(viewer.parts(), parts);
	if (!busy) remember(group);
}

let hotspots = [];
let parts = [],
	maps = [],
	layout = [],
	finishes = [],
	tour = [],
	initialEdits = {},
	previewing = false;
const partsUI = mountParts(byId("parts-controls"), {
	onSelect(part) {
		byId("map-panel").hidden = !part.uv;
		if (part.uv) refreshImage("map", part.id);
	},
	onChange(next, group) {
		if (busy || lost) return;
		tourUI.stop();
		try {
			viewer.setParts(next);
			parts = next;
			remember(group);
		} catch (error) {
			notify(error.message, true);
		}
		partsUI.update(viewer.parts(), parts);
	},
});
byId("part-color").closest("label").after(byId("map-panel"));

function refreshImage(prefix, slot) {
	const map = maps.find((item) => item.slot === slot);
	const load = byId(`${prefix}-load`);
	byId(`${prefix}-clear`).hidden = !map;
	load.textContent = map
		? "Replace"
		: slot === "environment"
			? "Choose panorama"
			: "Choose image";
	byId(`${prefix}-info`).textContent = map
		? `${map.width} × ${map.height} · ${map.format === "rgba16f" ? "HDR" : "sRGB"}`
		: slot === "environment"
			? "2:1 HDR, PNG or JPEG · up to 2048 × 1024"
			: "PNG or JPEG · up to 2048 × 2048";
}

async function changeImage(slot, file) {
	if (!source || busy || lost) return;
	tourUI.stop();
	busy = true;
	updateControls();
	notify("Updating scene…");
	const selected = partsUI.selected();
	const model = modelUI.selected();
	try {
		const next = slot === null ? [] : maps.filter((item) => item.slot !== slot);
		if (file) {
			const { readImage } = await import("./read-image.mjs");
			next.push(await readImage(file, slot));
		}
		const previous = viewer.get();
		const stats = await viewer.load(source, { ...edits(), maps: next });
		maps = next;
		installModel(source, stats, body.dataset.source);
		apply(previous);
		modelUI.update(viewer.models(), layout);
		modelUI.select(model);
		partsUI.select(selected);
		endEdit();
		remember();
		notify("");
	} catch (error) {
		notify(error.message, true);
	} finally {
		busy = false;
		updateControls();
	}
}
byId("images-clear").onclick = async () => {
	await changeImage(null);
	if (!maps.length) byId("undo").focus();
};
for (const prefix of ["map", "environment"]) {
	const slot = () => (prefix === "map" ? partsUI.selected() : "environment");
	const input = byId(`${prefix}-file`);
	byId(`${prefix}-load`).onclick = () => input.click();
	byId(`${prefix}-clear`).onclick = () => changeImage(slot());
	input.onchange = () => {
		const file = input.files[0];
		input.value = "";
		if (file) changeImage(slot(), file);
	};
}
const modelUI = mountParts(byId("model-controls"), {
	groups: true,
	onChange(next, group) {
		if (busy || lost) return;
		tourUI.stop();
		viewer.setLayout(next);
		layout = next;
		remember(group);
		modelUI.update(viewer.models(), layout);
	},
});
function switchScope(models) {
	byId("edit-models").setAttribute("aria-pressed", String(models));
	byId("edit-parts").setAttribute("aria-pressed", String(!models));
	byId("model-controls").hidden = !models;
	byId("parts-controls").hidden = models;
}
byId("edit-models").onclick = () => {
	modelUI.select(viewer.parts()[partsUI.selected()]?.model ?? 0);
	switchScope(true);
};
byId("edit-parts").onclick = () => {
	const id = modelUI.selected();
	if (viewer.parts()[partsUI.selected()]?.model !== id)
		partsUI.select(viewer.parts().findIndex((part) => part.model === id));
	switchScope(false);
};
const finishUI = mountFinishes({
	get: () => viewer.get(),
	apply,
	onChange(next) {
		tourUI.stop();
		finishes = next;
		finishUI.update(next);
		remember();
		notify("");
	},
	report: (message) => notify(message, true),
});
const tourUI = mountTour(byId("tour-controls"), {
	getView: () => viewer.view(),
	onChange(next, group) {
		if (busy || lost) return;
		viewer.setTour(next);
		tour = next;
		refreshTour();
		if (next.length > 1 && viewer.get().scroll) viewer.set({ spin: false });
		sync(viewer.get());
		remember(group);
	},
	onView(view) {
		if (busy || lost) return;
		pins.close();
		viewer.set({ ...view, spin: false, scroll: false });
		sync(viewer.get());
		if (!previewing) remember();
	},
	onPlaying(active) {
		previewing = active;
		if (!active && !busy && source) remember();
	},
});

function refreshTour() {
	tourUI.update(tour);
	byId("shot-count").textContent = tour.length ? String(tour.length) : "";
	byId("scroll-label").textContent =
		tour.length > 1 ? "Tour on scroll" : "Rotate on scroll";
}

function restoreEdits(data) {
	parts = data.parts ?? [];
	finishes = data.finishes ?? [];
	finishUI.update(finishes);
	layout = data.layout ?? [];
	modelUI.update(viewer.models(), layout);
	tour = data.tour ?? [];
	refreshTour();
}

function edits() {
	return {
		...(parts.length && { parts }),
		// Keep compositions in format 2 even before the first object moves.
		...((layout.length || viewer.models().length > 1) && { layout }),
		...(finishes.length && { finishes }),
		...(tour.length && { tour }),
	};
}
function scene() {
	return { title: title.value, settings: viewer.get(), hotspots, ...edits() };
}

// Steps share a buffer until a second model is added. Keep the two most
// recent complete compositions undoable without retaining 50 large files.
const steps = [];
const draft = mountDraft({
	current: () => steps[cursor],
	serialize: projectFile,
	restore: async (file) => {
		if (
			steps.length > 1 &&
			!confirm(
				"Replace this scene with the local draft? Save any changes you want to keep first.",
			)
		)
			return false;
		return Boolean(await loadModel(file, null, "project-file"));
	},
});
let cursor = -1,
	editing,
	wheelTimer;
function updateHistory() {
	const ready = body.hasAttribute("data-ready");
	byId("undo").disabled = !ready || cursor < 1;
	byId("redo").disabled = !ready || cursor >= steps.length - 1;
}
function endEdit() {
	clearTimeout(wheelTimer);
	editing = null;
}
function remember(group) {
	const data = JSON.stringify(scene());
	const same = (step) =>
		step?.data === data && step.source === source && step.maps === maps;
	if (same(steps[cursor])) return;
	steps.length = cursor + 1;
	if (group && group === editing) steps.pop();
	if (!same(steps.at(-1))) {
		steps.push({
			data,
			source,
			maps,
			part: partsUI.selected(),
			model: modelUI.selected(),
			kind: body.dataset.source,
			pin: pinList.selectedIndex,
		});
		editing = group;
	} else endEdit();
	if (steps.length > 51) steps.shift();
	if (steps.at(-2)?.source !== source || steps.at(-2)?.maps !== maps) {
		const buffers = new Set();
		let bytes = 0;
		for (let i = steps.length - 1; i >= 0; i--) {
			const step = steps[i];
			for (const buffer of [
				step.source,
				...step.maps.map((map) => map.pixels),
			]) {
				if (buffers.has(buffer)) continue;
				buffers.add(buffer);
				bytes += buffer.byteLength;
			}
			if (bytes > fileLimit * 2) {
				steps.splice(0, i + 1);
				break;
			}
		}
	}
	cursor = steps.length - 1;
	updateHistory();
	draft.changed();
}
function restoreSettings(settings) {
	return reduced.matches ? { ...settings, playing: false } : settings;
}
async function restore(delta) {
	if (busy || lost) return;
	tourUI.stop();
	const step = steps[cursor + delta];
	if (!step) return;
	endEdit();
	setPlacement(false);
	pins.close();
	const saved = JSON.parse(step.data);
	const reload = step.source !== source || step.maps !== maps;
	if (reload) {
		busy = true;
		updateControls();
		try {
			const stats = await viewer.load(step.source, {
				...saved,
				maps: step.maps,
			});
			maps = step.maps;
			installModel(step.source, stats, step.kind);
		} catch (error) {
			notify(error.message, true);
			return;
		} finally {
			busy = false;
			updateControls();
		}
	} else {
		viewer.setParts(saved.parts ?? []);
		viewer.setLayout(saved.layout ?? []);
		viewer.setTour(saved.tour ?? []);
	}
	cursor += delta;
	restoreEdits(saved);
	title.value = saved.title;
	hotspots = saved.hotspots;
	refreshPins(step.pin);
	viewer.set({ rimColor: null, ...restoreSettings(saved.settings) });
	sync(viewer.get());
	partsUI.update(viewer.parts(), parts);
	if (reload) {
		partsUI.select(step.part);
		modelUI.select(step.model);
	}
	updateHistory();
	draft.changed();
	notify(delta < 0 ? "Change undone." : "Change redone.");
}
byId("undo").onclick = () => restore(-1);
byId("redo").onclick = () => restore(1);
title.oninput = () => remember(title);
document.addEventListener("focusout", ({ target }) => {
	if (target === editing) endEdit();
});
document.addEventListener("pointerdown", endEdit, true);
document.addEventListener("pointerup", endEdit);
document.addEventListener("keyup", ({ target }) => {
	if (target === canvas || target.type === "range") endEdit();
});
canvas.addEventListener(
	"wheel",
	() => {
		clearTimeout(wheelTimer);
		wheelTimer = setTimeout(endEdit, 300);
	},
	{ passive: true },
);
document.addEventListener("keydown", (event) => {
	const { target } = event;
	if (
		!(event.ctrlKey || event.metaKey) ||
		event.altKey ||
		event.isComposing ||
		(event.code !== "KeyZ" && event.key.toLowerCase() !== "z") ||
		target.matches('input[type="text"], input[type="number"], textarea') ||
		target.isContentEditable
	)
		return;
	event.preventDefault();
	byId(event.shiftKey ? "redo" : "undo").click();
});

const pins = createHotspots(canvas, {
	onOpen(index) {
		tourUI.stop();
		if (viewer.get().spin) apply({ spin: false });
		selectPin(index);
	},
});

function selectPin(index) {
	pinList.selectedIndex = index;
	pinTitle.value = hotspots[index].title;
	pinText.value = hotspots[index].text;
}

function refreshPins(index = 0) {
	pins.set(hotspots);
	pinList.replaceChildren(
		...hotspots.map((item, i) => new Option(`${i + 1}. ${item.title}`, i)),
	);
	byId("hotspot-editor").hidden = !hotspots.length;
	byId("hotspot-count").textContent = `${hotspots.length}/${MAX_HOTSPOTS}`;
	addPin.disabled = hotspots.length >= MAX_HOTSPOTS;
	if (hotspots.length) selectPin(index);
	else pinTitle.value = pinText.value = "";
}

function setPlacement(active) {
	body.toggleAttribute("data-placing", active);
	addPin.setAttribute("aria-pressed", String(active));
	byId("hotspot-guide").hidden = !active;
	if (active) {
		pins.close();
		apply({ spin: false, playing: false });
		canvas.setAttribute("aria-describedby", "hotspot-guide");
		canvas.focus({ preventScroll: true });
	} else canvas.removeAttribute("aria-describedby");
}

function placePin(x, y) {
	const surface = viewer.pickHotspot(x, y);
	if (!surface) {
		notify("No surface here. Choose a point on the model.");
		return;
	}
	const index = hotspots.length;
	try {
		hotspots = validateHotspots([
			...hotspots,
			{ ...surface, title: `Hotspot ${index + 1}`, text: "" },
		]);
	} catch (error) {
		notify(error.message);
		return;
	}
	setPlacement(false);
	notify("");
	refreshPins(index);
	pins.open(index);
	remember();
	pinTitle.focus();
	pinTitle.select();
}

addPin.onclick = () => setPlacement(!body.hasAttribute("data-placing"));
let press;
canvas.onpointerdown = (event) => {
	if (event.isPrimary) press = event;
};
canvas.onclick = ({ clientX, clientY }) => {
	if (!press || busy || lost) return;
	// A drag that orbits the model can still end in a click.
	const moved = Math.hypot(clientX - press.clientX, clientY - press.clientY);
	press = null;
	if (moved >= 6) return;
	if (body.hasAttribute("data-placing")) return placePin(clientX, clientY);
	const index = viewer.pickPart(clientX, clientY);
	if (index < 0) return;
	tourUI.stop();
	partsUI.select(index);
	modelUI.select(viewer.parts()[index].model);
	byId("parts-panel").open = true;
	byId("parts-panel").closest("aside").scrollTop = 0;
};
document.addEventListener("keydown", (event) => {
	if (!body.hasAttribute("data-placing")) return;
	if (event.key === "Escape") {
		setPlacement(false);
		addPin.focus();
	} else if (event.target === canvas && event.key === "Enter") {
		event.preventDefault();
		const rect = canvas.getBoundingClientRect();
		placePin(rect.left + rect.width / 2, rect.top + rect.height / 2);
	}
});
pinList.onchange = () => {
	setPlacement(false);
	selectPin(pinList.selectedIndex);
	pins.close();
	if (!pins.open(pinList.selectedIndex))
		notify("This hotspot is out of view. Rotate the model to see it.");
};
pinTitle.oninput = pinText.oninput = ({ target }) => {
	const index = pinList.selectedIndex;
	steps[cursor].pin = index;
	const item = hotspots[index];
	item.title = pinTitle.value.trim() || `Hotspot ${index + 1}`;
	item.text = pinText.value;
	pinList.options[index].text = `${index + 1}. ${item.title}`;
	pins.set(hotspots);
	remember(target);
};
pinTitle.onblur = () => {
	if (hotspots.length) pinTitle.value = hotspots[pinList.selectedIndex].title;
};
byId("delete-hotspot").onclick = () => {
	setPlacement(false);
	const index = pinList.selectedIndex;
	steps[cursor].pin = index;
	hotspots.splice(index, 1);
	refreshPins(Math.min(index, hotspots.length - 1));
	remember();
	(hotspots.length ? pinList : addPin).focus();
	notify("Hotspot deleted.");
};

byId("controls").oninput = ({ target }) => {
	if (
		target.closest(
			"#hotspot-editor, #parts-panel, #tour-panel, #finish-panel, #draft-panel, #environment-panel",
		)
	)
		return;
	const { id, type } = target;
	let value = target.value;
	if (type === "checkbox") value = target.checked;
	if (type === "range") value = target.valueAsNumber;
	if (type === "select-one") value = Number(value);
	const patch = { [id]: value };
	if (id === "color" || target.closest("#finish")) patch.tint = true;
	apply(patch, type === "range" || type === "color" ? target : null);
};
play.onclick = () => apply({ playing: !viewer.get().playing });
byId("reset").onclick = () => {
	tourUI.stop();
	setPlacement(false);
	pins.close();
	window.scrollTo(0, 0);
	restoreEdits(initialEdits);
	viewer.setParts(parts);
	viewer.setLayout(layout);
	viewer.setTour(tour);
	apply(restoreSettings(initial));
	viewer.rewind();
	notify(
		maps.length
			? "Settings reset. Imported images kept."
			: "Scene settings reset.",
	);
};
for (const size of ["desktop", "mobile"]) {
	byId(size).onclick = () => {
		body.toggleAttribute("data-mobile", size === "mobile");
		for (const id of ["desktop", "mobile"])
			byId(id).setAttribute("aria-pressed", String(size === id));
	};
}

function installModel(buffer, stats, kind) {
	source = buffer;
	byId("custom-images").hidden = !maps.length;
	byId("image-count").textContent = maps.length;
	refreshImage("environment", "environment");
	body.dataset.source = kind;
	const clips = viewer.clips();
	byId("clip").replaceChildren(...clips.map((name, i) => new Option(name, i)));
	byId("animation-panel").hidden = !clips.length;
	byId("rotor").hidden = clips.length > 0;
	byId("part-count").textContent = String(viewer.parts().length);
	byId("object-scope").hidden = viewer.models().length < 2;
	if (byId("object-scope").hidden) switchScope(false);
	byId("speed").querySelector("option[data-custom]")?.remove();
	const size =
		buffer.byteLength < 1048576
			? `${Math.ceil(buffer.byteLength / 1024)} KiB`
			: `${(buffer.byteLength / 1048576).toFixed(2)} MiB`;
	metrics.textContent = `${stats.triangles.toLocaleString("en-US")} tris · ${size}`;
	if (maps.length)
		metrics.title = `${(mapBytes(maps) / 1048576).toFixed(2)} MiB of extra textures`;
	else metrics.removeAttribute("title");
}

async function loadModel(file, template, mode) {
	if (!viewer || busy || lost) return;
	const opening = mode === "project-file";
	const adding = mode === "append-model";
	tourUI.stop();
	busy = true;
	updateControls();
	notify(
		opening ? "Opening project…" : adding ? "Adding model…" : "Loading model…",
	);
	let message;
	try {
		if (!adding && !(await draft.canReplace()))
			throw new Error(
				"Could not save your draft. Use Save project before opening another file.",
			);
		if (opening) {
			if (!/\.web3d$/i.test(file.name))
				throw new Error("Choose a .web3d project.");
			if (file.size > MAX_PROJECT_BYTES)
				throw new Error("Choose a Web3D project no larger than 33 MiB.");
		} else if (file) {
			if (!/\.glb$/i.test(file.name)) throw new Error("Choose a .glb file.");
			if (file.size > fileLimit)
				throw new Error("The GLB exceeds 32 MiB. Choose a smaller file.");
		}
		const bytes = file ? await file.arrayBuffer() : await loadSample(template);
		if (adding) {
			const { mergeModels } = await import("./merge.mjs");
			const position = await viewer.placement(bytes);
			const buffer = mergeModels(source, bytes, position);
			const previous = viewer.get();
			const first = viewer.parts().length;
			const stats = await viewer.load(buffer, { ...edits(), maps });
			setPlacement(false);
			pins.close();
			installModel(buffer, stats, "composition");
			apply(previous);
			partsUI.select(first);
			modelUI.update(viewer.models(), layout);
			modelUI.select(viewer.models().length - 1);
			endEdit();
			remember();
			message = "Model added. Use Undo to remove it.";
			return;
		}
		const project = opening ? decodeProject(bytes) : null;
		const buffer = project?.buffer ?? bytes;
		const nextPins = project?.hotspots ?? validateHotspots(template?.hotspots);
		const settings = project ?? template ?? {};
		const stats = await viewer.load(buffer, settings);
		draft.pause();
		maps = project?.maps ?? [];
		setPlacement(false);
		pins.close();
		hotspots = nextPins;
		refreshPins();
		installModel(
			buffer,
			stats,
			project ? "project" : file ? "local" : (template?.id ?? "kino"),
		);
		restoreEdits(settings);
		initialEdits = edits();
		initial = {
			rimColor: null,
			...defaults,
			...template?.view,
			...project?.settings,
		};
		matte.color = initial.color;
		title.value =
			project?.title ?? template?.title ?? (file ? defaultTitle : "Kino 35");
		apply(restoreSettings(initial));
		partsUI.select(0);
		endEdit();
		cursor = -1;
		remember();
		message = project ? "Project opened." : file ? "GLB loaded." : "";
		return true;
	} catch (error) {
		notify(error.message, true);
	} finally {
		busy = false;
		updateControls();
		if (!lost && message !== undefined) notify(message);
	}
}

for (const [button, field] of [
	["import", "file"],
	["open-project", "project-file"],
	["append-button", "append-model"],
]) {
	const input = byId(field);
	byId(button).onclick = () => input.click();
	input.onchange = () => {
		const file = input.files[0];
		input.value = "";
		if (file) loadModel(file, null, field);
	};
}
window.addEventListener("dragover", (event) => {
	if (!event.dataTransfer.types.includes("Files")) return;
	event.preventDefault();
	if (!byId("import").disabled) body.dataset.drag = "";
});
window.addEventListener("dragleave", (event) => {
	if (!event.relatedTarget) delete body.dataset.drag;
});
window.addEventListener("drop", (event) => {
	event.preventDefault();
	delete body.dataset.drag;
	if (byId("import").disabled) return;
	if (event.dataTransfer.files.length !== 1) {
		notify("Drop one .glb or .web3d file at a time.", true);
		return;
	}
	const file = event.dataTransfer.files[0];
	loadModel(file, null, /\.web3d$/i.test(file.name) ? "project-file" : "file");
});

function projectFile(data = scene(), buffer = source, images = maps) {
	// Omit untouched additions to keep 1.x projects portable.
	for (const [key, fallback] of Object.entries(LIGHT_DEFAULTS))
		if (data.settings[key] === fallback) delete data.settings[key];
	return encodeProject({
		buffer,
		...data,
		...(images.length && { maps: images }),
		title: data.title.trim() || defaultTitle,
	});
}

byId("save-project").onclick = async () => {
	if (!source || busy || lost) return;
	tourUI.stop();
	busy = true;
	updateControls();
	notify("Saving project…");
	try {
		const { downloadBlob } = await import("./export.mjs");
		const file = projectFile();
		downloadBlob(new Blob([file]), "Web3D-project.web3d");
		busy = false;
		notify("Project saved. Use Open project to keep editing.");
	} catch (error) {
		notify(`Save failed. ${error.message}`, true);
	} finally {
		busy = false;
		updateControls();
	}
};

byId("export").onclick = () => saveSite("zip");
byId("save-html").onclick = () => saveSite("html");
async function saveSite(format) {
	if (!source || busy || lost) return;
	tourUI.stop();
	busy = true;
	updateControls();
	notify(format === "html" ? "Preparing offline page…" : "Preparing ZIP…");
	try {
		const { downloadSite } = await import("./export.mjs");
		const settings = viewer.get();
		// A browser may be unable to encode JPEGs even when the scene is valid.
		const poster = await viewer.poster().catch(() => undefined);
		await downloadSite(
			source,
			settings,
			title.value.trim() || defaultTitle,
			hotspots,
			{ ...edits(), maps },
			poster,
			format,
		);
		busy = false;
		notify(
			!poster
				? "Downloaded without a JPEG preview. The interactive scene is included."
				: format === "html"
					? "Open the downloaded HTML file in a browser."
					: "ZIP ready. See the included instructions to run your site.",
		);
	} catch (error) {
		notify(`Download failed. ${error.message}`, true);
	} finally {
		busy = false;
		updateControls();
	}
}

byId("save-poster").onclick = async () => {
	if (!source || busy || lost) return;
	tourUI.stop();
	busy = true;
	updateControls();
	try {
		const { downloadBlob } = await import("./export.mjs");
		downloadBlob(await viewer.poster(), "Web3D-preview.jpg");
	} catch (error) {
		notify(error.message, true);
	} finally {
		busy = false;
		updateControls();
	}
};

canvas.addEventListener("webglcontextlost", (event) => {
	event.preventDefault();
	tourUI.stop();
	setPlacement(false);
	lost = true;
	updateControls();
	notify("3D paused. Waiting for WebGL to recover.", true);
});
canvas.addEventListener("webglcontextrestored", () => {
	lost = false;
	updateControls();
	notify("WebGL restored.");
});

async function loadSample(template) {
	const path = (id) => `../models/templates/${id}.glb`;
	async function read(url) {
		const response = await fetch(url, { redirect: "error" });
		if (!response.ok)
			throw new Error("Sample unavailable. Import your own GLB.");
		return response.arrayBuffer();
	}
	const url =
		template?.path ??
		(template ? path(template.model ?? template.id) : "../models/kino.glb");
	if (!template?.add) return read(url);
	const [{ mergeModels }, base, ...extra] = await Promise.all([
		import("./merge.mjs"),
		read(url),
		...template.add.map(({ model }) => read(path(model))),
	]);
	return extra.reduce(
		(combined, bytes, i) => mergeModels(combined, bytes, template.add[i]),
		base,
	);
}

function sampleControls(templates) {
	const picker = byId("sample-select");
	byId("sample-model").hidden = !templates.length;
	for (const item of templates) picker.add(new Option(item.title, item.id));
	byId("sample-add").onclick = () => {
		const model = templates.find((item) => item.id === picker.value);
		if (model) loadModel(null, model, "append-model");
	};
	const dialog = byId("scene-browser");
	byId("examples").hidden = !templates.length;
	byId("examples").onclick = () => dialog.showModal();
	byId("close-examples").onclick = () => dialog.close();
	for (const item of examples) {
		const link = document.createElement("a");
		link.href = `?scene=${item.id}`;
		link.target = "_blank";
		link.rel = "noopener";
		const image = new Image();
		image.alt = "";
		image.loading = "lazy";
		image.src = `./previews/${item.id}.jpg`;
		image.style.backgroundColor = item.view.background;
		const title = document.createElement("strong");
		title.textContent = item.title;
		const description = document.createElement("span");
		description.append(title, item.description);
		link.append(image, description);
		byId("example-list").append(link);
	}
}

async function start() {
	const [{ createViewer, DEFAULTS }, { templates }] = await Promise.all([
		import("./engine.mjs"),
		import("./catalog.mjs"),
	]);
	byId("gallery").hidden = !templates.length;
	sampleControls(templates);
	const params = new URLSearchParams(location.search);
	const model = params.get("model");
	const example = examples.find((item) => item.id === params.get("scene"));
	const template =
		model === "rotor"
			? { id: "rotor", title: "Rotor", path: "../fixtures/rotor.glb" }
			: templates.find((item) => item.id === model);
	defaults = DEFAULTS;
	sync(defaults);
	viewer = createViewer(canvas, {
		homeView: () => initial,
		onRender: pins.update,
		onCamera(current, progress) {
			sync(current);
			tourUI.follow(progress);
		},
		onChange(values) {
			tourUI.stop();
			sync(values);
			if (source && !busy) remember(canvas);
		},
		onStats: ({ fps }) => {
			if (byId("spin").checked && !reduced.matches)
				metrics.dataset.fps = String(fps);
		},
		onError: (error) => notify(error.message, true),
	});
	reduced.addEventListener("change", () => {
		delete metrics.dataset.fps;
		sync(viewer.get());
	});
	if (await loadModel(null, example ?? template)) {
		if (example) byId("tour-panel").open = true;
	}
	window.addEventListener("pagehide", (event) => {
		tourUI.stop();
		if (!event.persisted) {
			pins.dispose();
			viewer.dispose();
		}
	});
}

start().catch(() => {
	notify(
		"Studio could not start. Check that WebGL 2 is available and reload the page.",
		true,
	);
});
