const $ = (selector) => document.querySelector(selector);
const canvas = $("canvas");
const view = $(".studio");
const links = [...document.querySelectorAll("nav a")];
const choices = [...document.querySelectorAll("[data-color]")];
const [minus, plus, reset] = document.querySelectorAll(".tools button");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const state = {
	step: 0,
	yaw: 0,
	pitch: 0,
	zoom: 1,
	color: choices[0].dataset.color,
};
const chapters = [
	["Film camera", "Kino 35", $("#description").textContent, "Explore lens"],
	[
		"Optics",
		"35 mm",
		"Look straight into the coated glass. Drag to catch reflections from the studio lights across the curved front element.",
		"See assembly",
	],
	[
		"Exploded view",
		"Inside",
		"Follow the lens from its metal mount through the barrel and focus ring to the front element. Drag to see the gaps.",
		"Back to start",
	],
];
let draw;
let current = -1;
let frame = 0;
function requestDraw() {
	if (frame || !draw || document.hidden) return;
	frame = requestAnimationFrame(() => {
		frame = 0;
		draw(state);
	});
}
let chapterHeight = view.offsetHeight;
let position = 0;
function update(event) {
	const height = view.offsetHeight;
	if (height !== chapterHeight) {
		chapterHeight = height;
		window.scrollTo({ top: position * height, behavior: "instant" });
	}
	const step = Math.max(0, Math.min(2, scrollY / height));
	position = step;
	const index = Math.round(step);
	if (index !== current) {
		current = index;
		const [category, name, text, action] = chapters[index];
		$("#category").textContent = category;
		$("h1").textContent = name;
		$("#description").textContent = view.hasAttribute("data-static")
			? staticText[index]
			: text;
		$(".next span").textContent = action;
		$(".next").href = links[(index + 1) % links.length].hash;
		$("#number").textContent = `0${index + 1}`;
		links.forEach((link, i) => {
			if (i === index) link.setAttribute("aria-current", "step");
			else link.removeAttribute("aria-current");
		});
	}
	$(".track span").style.transform = `scaleX(${(1 + step) / 3})`;
	const nextStep = reduced.matches ? index : step;
	// Reduced motion holds the same pose within a chapter. Resize still needs a draw.
	if (event?.type === "scroll" && nextStep === state.step) return;
	state.step = nextStep;
	requestDraw();
}
const limit = (value, min, max) => Math.max(min, Math.min(max, value));
function orbit(x, y) {
	state.yaw += x;
	state.pitch = limit(state.pitch + y, -1.1, 1.1);
	requestDraw();
}
function zoom(value) {
	state.zoom = limit(Math.round(value * 10) / 10, 0.7, 1.6);
	minus.disabled = state.zoom === 0.7;
	plus.disabled = state.zoom === 1.6;
	requestDraw();
}
function restore() {
	state.yaw = 0;
	state.pitch = 0;
	zoom(1);
}
minus.onclick = () => zoom(state.zoom - 0.1);
plus.onclick = () => zoom(state.zoom + 0.1);
reset.onclick = restore;
choices.forEach((button) => {
	button.onclick = () => {
		for (const item of choices)
			item.setAttribute("aria-pressed", String(item === button));
		state.color = button.dataset.color;
		$("#finish").textContent = button.getAttribute("aria-label");
		requestDraw();
	};
});
$("#guide").onclick = () => $("dialog").showModal();
canvas.onkeydown = (event) => {
	const keys = {
		ArrowLeft: [0.17, 0],
		ArrowRight: [-0.17, 0],
		ArrowUp: [0, -0.12],
		ArrowDown: [0, 0.12],
	};
	if (event.key === "Home") restore();
	else if (Object.hasOwn(keys, event.key)) orbit(...keys[event.key]);
	else return;
	event.preventDefault();
};
let pointer = null;
canvas.onpointerdown = (event) => {
	if (!event.isPrimary || event.button !== 0) return;
	canvas.setPointerCapture(event.pointerId);
	pointer = event;
};
canvas.onpointermove = (event) => {
	if (!pointer || pointer.pointerId !== event.pointerId) return;
	const dx = pointer.clientX - event.clientX;
	const dy = event.clientY - pointer.clientY;
	if (event.pointerType === "touch") {
		if (Math.abs(dx) < Math.max(4, Math.abs(dy))) return;
		orbit(dx * 0.009, 0);
	} else orbit(dx * 0.009, dy * 0.006);
	pointer = event;
};
canvas.onlostpointercapture = () => {
	pointer = null;
};
addEventListener("scroll", update, { passive: true });
addEventListener("resize", update);
document.addEventListener("visibilitychange", requestDraw);
reduced.addEventListener("change", update);
const staticText = [
	"A 35 mm concept camera with a textured grip, a metal body and a coated lens.",
	"The lens uses a curved front element and a printed focus scale. The blue tint comes from its simulated coating.",
	"The mount holds three movable groups. The lens barrel, focus ring and front element slide along one axis.",
];
function fallback() {
	draw = null;
	cancelAnimationFrame(frame);
	delete view.dataset.ready;
	view.dataset.static = "";
	$("#description").textContent = staticText[current];
	$("#status").textContent = "Still image · 3D unavailable";
}
canvas.addEventListener("webglcontextlost", fallback);
update();
try {
	const { createStudio } = await import("./studio.js");
	const render = await createStudio(canvas);
	if (!view.hasAttribute("data-static")) {
		draw = render;
		draw(state);
		view.dataset.ready = "";
		canvas.inert = false;
		for (const fieldset of document.querySelectorAll("fieldset"))
			fieldset.disabled = false;
	}
} catch {
	fallback();
}
