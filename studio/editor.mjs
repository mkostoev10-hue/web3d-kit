import { createHotspots, MAX_HOTSPOTS, validateHotspots } from "./hotspots.mjs";
import { decodeProject, encodeProject, MAX_PROJECT_BYTES } from "./project.mjs";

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
		byId("hint").textContent = touring ? "Scroll to orbit" : "Drag to orbit";
	}
}

function apply(values, group) {
	viewer.set(values);
	sync(viewer.get());
	if (!busy) remember(group);
}

let hotspots = [];
function scene() {
	return { title: title.value, settings: viewer.get(), hotspots };
}

// Store only editable data. All steps share the currently loaded GLB.
const steps = [];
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
	if (steps[cursor]?.data === data) return;
	steps.length = cursor + 1;
	if (group && group === editing) steps.pop();
	if (steps.at(-1)?.data !== data) {
		steps.push({ data, pin: pinList.selectedIndex });
		editing = group;
	} else endEdit();
	if (steps.length > 51) steps.shift();
	cursor = steps.length - 1;
	updateHistory();
}
function restoreSettings(settings) {
	return reduced.matches ? { ...settings, playing: false } : settings;
}
function restore(delta) {
	endEdit();
	setPlacement(false);
	pins.close();
	cursor += delta;
	const { data, pin } = steps[cursor];
	const saved = JSON.parse(data);
	title.value = saved.title;
	hotspots = saved.hotspots;
	refreshPins(pin);
	viewer.set({ rimColor: null, ...restoreSettings(saved.settings) });
	sync(viewer.get());
	updateHistory();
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
		target.matches('input[type="text"], textarea') ||
		target.isContentEditable
	)
		return;
	event.preventDefault();
	byId(event.shiftKey ? "redo" : "undo").click();
});

const pins = createHotspots(canvas, {
	onOpen(index) {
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
	const point = viewer.pick(x, y);
	if (!point) {
		notify("No surface here. Choose a point on the model.");
		return;
	}
	const index = hotspots.length;
	try {
		hotspots = validateHotspots([
			...hotspots,
			{ point, title: `Hotspot ${index + 1}`, text: "" },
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
	if (!body.hasAttribute("data-placing") || !press) return;
	// A drag that orbits the model can still end in a click.
	if (Math.hypot(clientX - press.clientX, clientY - press.clientY) < 6)
		placePin(clientX, clientY);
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
	if (target.closest("#hotspot-editor")) return;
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
	setPlacement(false);
	pins.close();
	window.scrollTo(0, 0);
	apply(restoreSettings(initial));
	viewer.rewind();
	notify("Scene settings reset.");
};
for (const size of ["desktop", "mobile"]) {
	byId(size).onclick = () => {
		body.toggleAttribute("data-mobile", size === "mobile");
		for (const id of ["desktop", "mobile"])
			byId(id).setAttribute("aria-pressed", String(size === id));
	};
}

async function loadModel(file, template, opening = false) {
	if (!viewer || busy || lost) return;
	busy = true;
	updateControls();
	notify(opening ? "Opening project…" : "Loading model…");
	let message;
	try {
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
		const path =
			template?.path ??
			(template
				? `../models/templates/${template.id}.glb`
				: "../models/kino.glb");
		const model = file ?? (await fetch(path));
		if (!file && !model.ok)
			throw new Error("Sample unavailable. Import your own GLB.");
		const bytes = await model.arrayBuffer();
		const project = opening ? decodeProject(bytes) : null;
		const buffer = project?.buffer ?? bytes;
		const nextPins = project?.hotspots ?? validateHotspots(template?.hotspots);
		const stats = await viewer.load(buffer);
		setPlacement(false);
		pins.close();
		hotspots = nextPins;
		refreshPins();
		const clips = viewer.clips();
		byId("clip").replaceChildren(
			...clips.map((name, i) => new Option(name, i)),
		);
		byId("animation-panel").hidden = !clips.length;
		byId("rotor").hidden = clips.length > 0;
		source = buffer;
		body.dataset.source = project
			? "project"
			: file
				? "local"
				: (template?.id ?? "kino");
		initial = {
			rimColor: null,
			...defaults,
			...template?.view,
			...project?.settings,
		};
		byId("speed").querySelector("option[data-custom]")?.remove();
		matte.color = initial.color;
		title.value =
			project?.title ?? template?.title ?? (file ? defaultTitle : "Kino 35");
		apply(restoreSettings(initial));
		endEdit();
		cursor = -1;
		remember();
		const size =
			buffer.byteLength < 1048576
				? `${Math.ceil(buffer.byteLength / 1024)} KiB`
				: `${(buffer.byteLength / 1048576).toFixed(2)} MiB`;
		metrics.textContent = `${stats.triangles.toLocaleString("en-US")} tris · ${size}`;
		message = project ? "Project opened." : file ? "GLB loaded." : "";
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
]) {
	const input = byId(field);
	byId(button).onclick = () => input.click();
	input.onchange = () => {
		const file = input.files[0];
		input.value = "";
		if (file) loadModel(file, null, field === "project-file");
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
	loadModel(file, null, /\.web3d$/i.test(file.name));
});

byId("save-project").onclick = async () => {
	if (!source || busy || lost) return;
	busy = true;
	updateControls();
	notify("Saving project…");
	try {
		const { downloadBlob } = await import("./export.mjs");
		const file = encodeProject({
			buffer: source,
			...scene(),
			title: title.value.trim() || defaultTitle,
		});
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

byId("export").onclick = async () => {
	if (!source || busy || lost) return;
	busy = true;
	updateControls();
	notify("Preparing ZIP…");
	try {
		const { downloadSite } = await import("./export.mjs");
		await downloadSite(
			source,
			viewer.get(),
			title.value.trim() || defaultTitle,
			hotspots,
		);
		busy = false;
		notify("ZIP ready. See the included instructions to run your site.");
	} catch (error) {
		notify(`Download failed. ${error.message}`, true);
	} finally {
		busy = false;
		updateControls();
	}
};

canvas.addEventListener("webglcontextlost", (event) => {
	event.preventDefault();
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

async function start() {
	const [{ createViewer, DEFAULTS }, { templates }] = await Promise.all([
		import("./engine.mjs"),
		import("./catalog.mjs"),
	]);
	byId("gallery").hidden = !templates.length;
	const model = new URLSearchParams(location.search).get("model");
	const template =
		model === "rotor"
			? { id: "rotor", title: "Rotor", path: "../fixtures/rotor.glb" }
			: templates.find((item) => item.id === model);
	defaults = DEFAULTS;
	sync(defaults);
	viewer = createViewer(canvas, {
		homeView: () => initial,
		onRender: pins.update,
		onChange(values) {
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
	await loadModel(null, template);
	window.addEventListener("pagehide", (event) => {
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
