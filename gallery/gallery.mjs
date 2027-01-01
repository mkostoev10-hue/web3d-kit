import { templates } from "../studio/catalog.mjs";

const find = (selector) => document.querySelector(selector);
const nav = find("#templates");
const controls = find("#controls");
const canvas = find("canvas");
const poster = find("#poster");
const status = find("#status");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let selected, viewer, initial, pending;

function label(template) {
	const [name, ...type] = template.title.split(" ");
	const category = document.createElement("span");
	category.textContent = type.join(" ");
	const text = document.createElement("div");
	text.append(`${name} `, category);
	return text;
}

for (const item of templates) {
	const link = document.createElement("a");
	link.href = `?model=${item.id}`;
	link.setAttribute("aria-label", item.title);
	const image = document.createElement("img");
	image.alt = "";
	image.src = `../models/templates/${item.id}.webp`;
	image.style.backgroundColor = item.view.background;
	link.append(image, label(item));
	link.addEventListener("click", (event) => {
		if (
			event.ctrlKey ||
			event.metaKey ||
			event.shiftKey ||
			event.altKey ||
			event.button !== 0
		)
			return;
		event.preventDefault();
		if (selected === item) {
			if (!pending && !paused && canvas.hidden) show(item);
			return;
		}
		history.pushState(null, "", link.href);
		show(item);
	});
	nav.append(link);
}

function toggle(selector, value) {
	find(selector).setAttribute("aria-pressed", String(value));
}

function choose(key, value) {
	for (const button of controls.querySelectorAll(`[data-${key}]`)) {
		button.setAttribute("aria-pressed", String(button.dataset[key] === value));
	}
}

function reflectCamera() {
	const view = viewer.get();
	if (selected.id === "headphones") {
		toggle("#spin", view.spin);
		find("#orbit").value = Math.round(view.azimuth);
		find("#orbit").style.setProperty(
			"--fill",
			`${((view.azimuth + 180) / 360) * 100}%`,
		);
		find("#degrees").value = `${Math.round(view.azimuth)}°`;
	}
	for (const button of controls.querySelectorAll("[data-angle]")) {
		const active =
			!view.scroll &&
			(view.azimuth - Number(button.dataset.angle)) % 360 === 0 &&
			view.elevation === Number(button.dataset.elevation);
		button.setAttribute("aria-pressed", String(active));
	}
}

function tour(on) {
	document.body.classList.toggle("tour", on);
	toggle("#scroll", on);
	find("#hint").textContent = on ? "Scroll to rotate" : "Drag to rotate";
}

function reset() {
	tour(false);
	viewer.set({ ...initial, rimColor: null });
	reflectCamera();
	find("#explode").value = 0;
	find("#explode").style.setProperty("--fill", "0%");
	find("#separation").value = "0%";
	choose("material", "original");
	choose("color", "");
	choose("rim", "");
	find("#paint").textContent = "Original";
}

find("#reset").onclick = reset;

find("#explode").oninput = ({ target }) => {
	const amount = target.valueAsNumber / 100;
	target.style.setProperty("--fill", `${target.value}%`);
	find("#separation").value = `${target.value}%`;
	viewer.set({
		explode: amount,
		azimuth: initial.azimuth + (59 - initial.azimuth) * amount,
	});
};
find("#orbit").oninput = ({ target }) => {
	viewer.set({ azimuth: target.valueAsNumber, spin: false });
	reflectCamera();
};
find("#spin").onclick = () => {
	viewer.set({ spin: !viewer.get().spin });
	reflectCamera();
};
find("#scroll").onclick = () => {
	const scroll = !viewer.get().scroll;
	tour(scroll);
	viewer.set({ scroll });
	reflectCamera();
};

for (const button of controls.querySelectorAll("[data-angle]")) {
	button.onclick = () => {
		tour(false);
		viewer.set({
			azimuth: Number(button.dataset.angle),
			elevation: Number(button.dataset.elevation),
			scroll: false,
		});
		reflectCamera();
	};
}

for (const button of controls.querySelectorAll("[data-color]")) {
	const { color } = button.dataset;
	button.style.setProperty(
		"--paint",
		color || templates.find((t) => t.id === "car").accent,
	);
	button.onclick = () => {
		choose("color", color);
		find("#paint").textContent = button.getAttribute("aria-label");
		viewer.set(
			color
				? { tint: true, color, metalness: 0.72, roughness: 0.21 }
				: { tint: false },
		);
	};
}

for (const button of controls.querySelectorAll("[data-rim]")) {
	const { rim } = button.dataset;
	button.onclick = () => {
		choose("rim", rim);
		viewer.set({ rimColor: rim || null });
	};
}

for (const button of controls.querySelectorAll("[data-material]")) {
	const { material } = button.dataset;
	button.onclick = () => {
		choose("material", material);
		const finishes = {
			original: { tint: false },
			matte: {
				tint: true,
				color: selected.accent,
				metalness: 0,
				roughness: 0.98,
			},
			chrome: { tint: true, color: "#ced5db", metalness: 1, roughness: 0.14 },
		};
		viewer.set(finishes[material]);
	};
}

function motionPreference() {
	for (const button of controls.querySelectorAll(".motion"))
		button.hidden = reduced.matches;
	if (reduced.matches && viewer) {
		tour(false);
		viewer.set({ scroll: false, spin: false });
		reflectCamera();
	}
}
motionPreference();
reduced.addEventListener("change", motionPreference);

let state;
let paused = false;
function available(ready, message) {
	state = { ready, message };
	if (paused) {
		ready = false;
		message = "3D paused. Waiting for WebGL…";
	}
	document.body.toggleAttribute("data-ready", ready);
	controls.disabled = find("#reset").disabled = !ready;
	canvas.hidden = !ready;
	poster.hidden = ready;
	status.textContent = message;
}

function unavailable() {
	tour(false);
	available(false, "3D unavailable. Static preview.");
}

canvas.addEventListener("webglcontextlost", () => {
	paused = true;
	available(state.ready, state.message);
});
canvas.addEventListener("webglcontextrestored", () => {
	paused = false;
	available(state.ready, state.message);
});

async function show(item) {
	pending?.abort();
	viewer?.set({ spin: false, scroll: false });
	pending = new AbortController();
	const { signal } = pending;
	selected = item;
	const base = `../models/templates/${item.id}`;
	for (const link of nav.children) {
		if (link.search === `?model=${item.id}`)
			link.setAttribute("aria-current", "page");
		else link.removeAttribute("aria-current");
	}

	document.title = `${item.title} · 3D template gallery | Web3D Kit`;
	find("#title").replaceChildren(...label(item).childNodes);
	find("#description").textContent = item.description;
	find("#edit").href = `../studio/?model=${item.id}`;
	find("#download").href = `${base}.glb`;
	poster.src = `${base}.webp`;
	poster.alt = item.title;
	find(".stage").style.backgroundColor = item.view.background;
	canvas.setAttribute("aria-label", `${item.title} in 3D`);
	for (const panel of controls.querySelectorAll("[data-panel]"))
		panel.hidden = !panel.dataset.panel.split(" ").includes(item.id);
	find("#material-label").textContent =
		item.id === "speaker" ? "Cabinet finish" : "Upper finish";
	tour(false);
	available(false, `Loading ${item.title}…`);
	find("main").hidden = false;

	try {
		// Load Three.js only after the buttons, poster and download links are usable.
		const { createViewer, DEFAULTS } = await import("../studio/engine.mjs");
		if (signal.aborted) return;
		viewer ??= createViewer(canvas, {
			homeView: () => initial,
			onChange: reflectCamera,
			onError: unavailable,
		});
		const result = await fetch(`${base}.glb`, { signal });
		if (!result.ok) throw new Error("Model unavailable");
		const glb = await result.arrayBuffer();
		if (signal.aborted) return;
		await viewer.load(glb);
		if (signal.aborted) return;
		initial = {
			...DEFAULTS,
			...item.view,
			scroll: false,
			spin: false,
			explode: 0,
		};
		reset();
		available(true, "");
	} catch {
		if (!signal.aborted) unavailable();
	} finally {
		if (!signal.aborted) pending = null;
	}
}

function restore() {
	const id = new URLSearchParams(location.search).get("model");
	show(templates.find((item) => item.id === id) || templates[0]);
}
window.addEventListener("popstate", restore);
window.addEventListener("pagehide", (event) => {
	if (!event.persisted) {
		pending?.abort();
		viewer?.dispose();
	}
});
restore();
