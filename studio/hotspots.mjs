export const MAX_HOTSPOTS = 12;

function validPoint(value) {
	return (
		Array.isArray(value) &&
		value.length === 3 &&
		[...value].every((n) => Number.isFinite(n) && Math.abs(n) <= 1000)
	);
}

function sameLocation(a, b) {
	const anchored = a.anchor && b.anchor;
	if (anchored && a.anchor.id !== b.anchor.id) return false;
	const x = anchored ? a.anchor.point : a.point;
	const y = anchored ? b.anchor.point : b.point;
	return x.every((n, i) => Math.abs(n - y[i]) < 1e-9);
}

export function validateHotspots(value = []) {
	if (!Array.isArray(value) || value.length > MAX_HOTSPOTS)
		throw new Error(`Expected a list of up to ${MAX_HOTSPOTS} hotspots.`);
	return Array.from(value, (item, index) => {
		const { point, title, text, anchor } = item ?? {};
		if (
			!validPoint(point) ||
			(anchor !== undefined &&
				(!anchor ||
					typeof anchor !== "object" ||
					!Number.isInteger(anchor.id) ||
					anchor.id < 0 ||
					anchor.id >= 4096 ||
					!validPoint(anchor.point) ||
					Object.keys(anchor).length !== 2)) ||
			typeof title !== "string" ||
			title.length > 80 ||
			!title.trim() ||
			typeof text !== "string" ||
			text.length > 360
		)
			throw new Error(
				`Invalid hotspot ${index + 1}. Check its position, title and description.`,
			);
		if (value.slice(0, index).some((other) => sameLocation(item, other)))
			throw new Error("A hotspot is already here. Choose another point.");
		const pin = { point: [...point], title, text };
		if (anchor) pin.anchor = { id: anchor.id, point: [...anchor.point] };
		return pin;
	});
}

let nextId = 0;

export function createHotspots(canvas, { onOpen } = {}) {
	const layer = document.createElement("div");
	layer.className = "hotspots";
	const card = document.createElement("div");
	card.className = "hotspot-card";
	card.id = `hotspot-card-${++nextId}`;
	card.hidden = true;
	const content = document.createElement("div");
	content.tabIndex = 0;
	content.setAttribute("role", "status");
	const heading = document.createElement("strong");
	const description = document.createElement("p");
	heading.dir = description.dir = "auto";
	content.append(heading, description);
	const dismiss = document.createElement("button");
	dismiss.type = "button";
	dismiss.setAttribute("aria-label", "Close hotspot");
	dismiss.onclick = close;
	card.append(content, dismiss);
	layer.append(card);
	canvas.after(layer);

	let pins = [];
	let active, project;

	function close() {
		if (!active) return;
		const { button } = active;
		active = null;
		button.setAttribute("aria-expanded", "false");
		button.removeAttribute("aria-describedby");
		if (card.contains(document.activeElement))
			button.focus({ preventScroll: true });
		card.hidden = true;
	}

	function positionCard({ x, y }, height) {
		const above = y > height / 2;
		card.toggleAttribute("data-above", above);
		card.style.setProperty("--x", `${x}px`);
		card.style.setProperty("--anchor", `${above ? height - y : y}px`);
	}

	function showCaption({ title, text }) {
		heading.textContent = title;
		description.textContent = text;
	}

	function open(index) {
		const pin = pins[index];
		if (!pin?.position) return false;
		if (pin === active) return true;
		close();
		active = pin;
		const { button } = pin;
		positionCard(pin.position, canvas.clientHeight);
		button.after(card);
		button.setAttribute("aria-expanded", "true");
		button.setAttribute("aria-describedby", card.id);
		card.hidden = false;
		showCaption(pin);
		content.scrollTop = 0;
		onOpen?.(index);
		return true;
	}

	// The viewer supplies a projection after drawing, including on resize.
	function update(projection) {
		project = projection;
		if (!project || !pins.length) return;
		const width = canvas.clientWidth;
		const height = canvas.clientHeight;
		for (const pin of pins) pin.position = project(pin.point, pin.anchor);
		layer.style.width = `${width}px`;
		layer.style.height = `${height}px`;
		for (const pin of pins) {
			const { button, position } = pin;
			if (!position) {
				if (active === pin) close();
				if (document.activeElement === button)
					canvas.focus({ preventScroll: true });
				if (!button.hidden) button.hidden = true;
				continue;
			}
			if (button.hidden) button.hidden = false;
			button.style.transform = `translate(${position.x}px, ${position.y}px)`;
			if (active === pin) positionCard(position, height);
		}
	}

	function makePin({ point, anchor }, index) {
		const button = document.createElement("button");
		button.className = "hotspot";
		button.type = "button";
		button.hidden = true;
		button.textContent = String(index + 1);
		button.setAttribute("aria-expanded", "false");
		button.setAttribute("aria-controls", card.id);
		button.onclick = () => (active?.button === button ? close() : open(index));
		layer.append(button);
		return { point, anchor, button };
	}

	function set(value) {
		const items = validateHotspots(value);
		// Caption edits preserve focus and skip projection and occlusion queries.
		const moved =
			items.length !== pins.length ||
			items.some(
				(item, i) =>
					Boolean(item.anchor) !== Boolean(pins[i].anchor) ||
					!sameLocation(item, pins[i]),
			);
		if (moved) {
			close();
			layer.replaceChildren(card);
			pins = items.map(makePin);
		}
		items.forEach(({ title, text }, index) => {
			const pin = pins[index];
			if (pin.title === title && pin.text === text) return;
			pin.title = title;
			pin.text = text;
			pin.button.setAttribute("aria-label", `Hotspot ${index + 1}: ${title}`);
			if (pin === active) showCaption(pin);
		});
		if (moved) update(project);
	}

	function onKeydown(event) {
		if (event.key === "Escape") close();
	}
	document.addEventListener("keydown", onKeydown);
	canvas.addEventListener("pointerdown", close);

	return {
		set,
		update,
		open,
		close,
		dispose() {
			document.removeEventListener("keydown", onKeydown);
			canvas.removeEventListener("pointerdown", close);
			close();
			pins = [];
			project = null;
			layer.remove();
		},
	};
}
