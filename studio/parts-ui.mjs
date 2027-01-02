import { MAX_PARTS, PART_LIMITS } from "./parts.mjs";

function element(tag, className, ...children) {
	const node = document.createElement(tag);
	node.className = className;
	node.append(...children);
	return node;
}

export function mountParts(container, { onChange, onSelect, groups = false }) {
	const prefix = groups ? "model-" : "part-";
	const noun = groups ? "model" : "object";
	const fields = {};
	function input(key, type, label) {
		const field = document.createElement("input");
		Object.assign(field, { id: prefix + key, type });
		if (key === "scale") field.className = "part-scale";
		if (label) field.setAttribute("aria-label", label);
		if (PART_LIMITS[key]) {
			[field.min, field.max] = PART_LIMITS[key];
			field.step = type === "range" ? "0.01" : "any";
		}
		fields[key] = field;
		return field;
	}

	function range(key, label) {
		const value = element("span", "value");
		value.setAttribute("aria-hidden", "true");
		return element(
			"label",
			"line",
			label,
			input(key, "range", `Object ${key}`),
			value,
		);
	}

	function axes(prefix, label) {
		const group = element("div", "part-axes");
		for (const axis of ["X", "Y", "Z"]) {
			const key = prefix + axis.toLowerCase();
			const field = input(key, "number", `${label} ${axis}`);
			group.append(element("label", "", axis, field));
		}
		return element("fieldset", "", element("legend", "", label), group);
	}

	const picker = document.createElement("select");
	picker.id = `${prefix}select`;
	picker.className = "part-select";
	picker.setAttribute("aria-label", `Selected ${noun}`);
	const reset = element("button", "part-reset", `Reset ${noun}`);
	reset.type = "button";
	reset.id = `${prefix}reset`;
	const visible = input("visible", "checkbox");
	visible.setAttribute("role", "switch");
	const hex = element("span", "");
	hex.setAttribute("aria-hidden", "true");
	const color = input("color", "color", "Object color");
	// Some WebKit builds use a text field when a native color picker is unavailable.
	if (color.type === "text") {
		color.className = "part-color-text";
		color.maxLength = 7;
		color.spellcheck = false;
		color.autocomplete = "off";
		hex.className = "part-chip";
	}
	const swatch = element("span", "picker", hex, color);
	const transform = element(
		"fieldset",
		"part-transform",
		axes("", "Position offset"),
		axes("r", "Rotation (°)"),
		element("label", "line", "Uniform scale", input("scale", "number")),
	);
	const locked = element(
		"p",
		"part-note",
		"Animation or skinning controls this object’s transform.",
	);
	const message = element("p", "part-note part-message");
	message.id = `${prefix}message`;
	message.setAttribute("role", "status");
	const editor = element(
		"fieldset",
		"",
		element(
			"div",
			"line",
			element("label", "toggle", "Visible", visible),
			reset,
		),
		element("label", "line", "Color", swatch),
		range("roughness", "Roughness"),
		range("metalness", "Metalness"),
		transform,
		locked,
	);
	if (groups) {
		for (const name of ["color", "roughness", "metalness"]) {
			fields[name].closest("label").remove();
			delete fields[name];
		}
	}
	editor.setAttribute(
		"aria-label",
		groups ? "Model settings" : "Object settings",
	);
	container.replaceChildren(picker, editor, message);

	let list = [];
	let edits = [];
	const selected = () => picker.selectedIndex;
	const current = () => edits.find(({ id }) => id === selected());

	function baseline(key) {
		return list[selected()][key] ?? (key === "scale" ? 1 : 0);
	}

	function render() {
		const part = list[selected()];
		if (!part) return;
		onSelect?.(part);
		const edit = current();
		editor.disabled = !edit && edits.length >= MAX_PARTS;
		message.textContent = editor.disabled
			? `Up to ${MAX_PARTS} objects can have edits. Reset one to edit another.`
			: "";
		reset.disabled = !edit;
		transform.hidden = transform.disabled = !part.transformable;
		locked.hidden = part.transformable;
		for (const [key, field] of Object.entries(fields)) {
			const value = edit?.[key] ?? baseline(key);
			if (field.type === "checkbox") {
				field.checked = value;
				field.setAttribute("aria-checked", String(value));
			} else if (key === "color") {
				if (field.value !== value) field.value = value;
				if (field.type === "text") hex.style.backgroundColor = value;
				else hex.textContent = value;
				field.removeAttribute("aria-invalid");
			} else if (field.type === "range") {
				field.parentElement.hidden = field.disabled = !(key in part);
				field.value = value;
				field.style.setProperty("--percent", `${value * 100}%`);
				const text = value.toFixed(2);
				field.nextElementSibling.textContent = text;
				field.setAttribute("aria-valuetext", text);
			} else {
				// Reassigning while typing would swallow decimal points and move the caret.
				if (field.valueAsNumber !== value) field.value = value;
				field.removeAttribute("aria-invalid");
			}
		}
	}

	function select(id) {
		if (!Number.isInteger(id) || !list[id]) return;
		picker.selectedIndex = id;
		render();
	}

	function labelFor({ id, name }) {
		return groups ? name : `${id + 1}. ${name}`;
	}

	function update(parts, next = []) {
		if (list !== parts) {
			list = parts;
			picker.replaceChildren(
				...list.map((part) => new Option(labelFor(part), part.id)),
			);
		}
		for (const id of new Set([...edits, ...next].map((item) => item.id))) {
			if (!list[id]) continue;
			const edit = next.find((item) => item.id === id);
			const status =
				edit?.visible === false ? " · hidden" : edit ? " · edited" : "";
			const label = labelFor(list[id]) + status;
			const option = picker.options[id];
			if (option.text !== label) option.text = label;
		}
		edits = next;
		render();
	}

	function change(event) {
		event.stopPropagation();
		const field = event.target;
		if (field === picker) return render();
		if (field.matches(":disabled")) return;
		const key = field.id.slice(prefix.length);
		if (fields[key] !== field) return;
		if (key === "color" && !/^#[\da-f]{6}$/i.test(field.value)) {
			field.setAttribute("aria-invalid", "true");
			message.textContent = "Enter a six-digit color such as #2457af.";
			return;
		}
		if (field.type === "number" && (!field.value || !field.validity.valid)) {
			field.setAttribute("aria-invalid", "true");
			message.textContent = `Enter a number from ${field.min} to ${field.max}.`;
			return;
		}
		const value =
			field.type === "checkbox"
				? field.checked
				: key === "color"
					? field.value
					: field.valueAsNumber;
		const before = current();
		if ((before?.[key] ?? baseline(key)) === value) {
			if (field.hasAttribute("aria-invalid")) render();
			return;
		}
		const id = selected();
		const edit = { id, ...before, [key]: value };
		if (value === baseline(key)) delete edit[key];
		const next = edits.filter((item) => item.id !== id);
		if (Object.keys(edit).length > 1) next.push(edit);
		onChange(next, field.type === "checkbox" ? null : field);
	}

	container.oninput = container.onchange = change;
	editor.addEventListener("focusout", ({ target }) => {
		if (target.hasAttribute("aria-invalid")) render();
	});
	reset.onclick = () => {
		onChange(
			edits.filter(({ id }) => id !== selected()),
			null,
		);
		picker.focus({ preventScroll: true });
	};
	return { update, select, selected };
}
