const byId = (id) => document.getElementById(id);
const { body } = document;
const canvas = document.querySelector("canvas");
const status = byId("status");
const title = byId("title");
const metrics = byId("metrics");
const play = byId("play");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const input = byId("file");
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
	for (const id of ["controls", "export", "reset", "title"])
		byId(id).disabled = !ready;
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
const matte = { tint: true, metalness: 0, roughness: 0.98 };
bindPreset(byId("matte"), matte);
bindPreset(byId("chrome"), {
	tint: true,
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
		} else field.value = value;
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

function apply(values) {
	viewer.set(values);
	sync(viewer.get());
}

byId("controls").oninput = ({ target }) => {
	const { id, type } = target;
	let value = target.value;
	if (type === "checkbox") value = target.checked;
	if (type === "range") value = target.valueAsNumber;
	if (type === "select-one") value = Number(value);
	const patch = { [id]: value };
	if (["color", "roughness", "metalness"].includes(id)) patch.tint = true;
	apply(patch);
};
play.onclick = () => apply({ playing: !viewer.get().playing });
byId("reset").onclick = () => {
	window.scrollTo(0, 0);
	apply(initial);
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

async function loadModel(file, template) {
	if (!viewer || busy || lost) return;
	busy = true;
	updateControls();
	notify("Loading model…");
	let message;
	try {
		if (file) {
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
		const buffer = await model.arrayBuffer();
		const stats = await viewer.load(buffer);
		const clips = viewer.clips();
		byId("clip").replaceChildren(
			...clips.map((name, i) => new Option(name, i)),
		);
		byId("animation-panel").hidden = !clips.length;
		byId("rotor").hidden = clips.length > 0;
		source = buffer;
		body.dataset.source = file ? "local" : (template?.id ?? "kino");
		initial = { ...defaults, ...template?.view };
		matte.color = initial.color;
		title.value = file ? defaultTitle : (template?.title ?? "Kino 35");
		apply(initial);
		const size =
			buffer.byteLength < 1048576
				? `${Math.ceil(buffer.byteLength / 1024)} KiB`
				: `${(buffer.byteLength / 1048576).toFixed(2)} MiB`;
		metrics.textContent = `${stats.triangles.toLocaleString("en-US")} tris · ${size}`;
		message = file ? "GLB loaded." : "";
	} catch (error) {
		notify(error.message, true);
	} finally {
		busy = false;
		updateControls();
		if (!lost && message !== undefined) notify(message);
	}
}

byId("import").onclick = () => input.click();
input.onchange = () => {
	const file = input.files[0];
	input.value = "";
	if (file) loadModel(file);
};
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
		notify("Drop one .glb file at a time.", true);
		return;
	}
	loadModel(event.dataTransfer.files[0]);
});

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
		onChange: sync,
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
		if (!event.persisted) viewer.dispose();
	});
}

start().catch(() => {
	notify(
		"Studio could not start. Check that WebGL 2 is available and reload the page.",
		true,
	);
});
