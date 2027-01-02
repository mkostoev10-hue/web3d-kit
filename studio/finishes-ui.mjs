import {
	captureFinish,
	MAX_FINISHES,
	matchingFinish,
	validateFinishes,
} from "./finishes.mjs";

export function mountFinishes({ get, apply, onChange, report }) {
	const list = document.getElementById("finish-list");
	const name = document.getElementById("finish-name");
	const add = document.getElementById("finish-add");
	let options = [];

	function sync(settings) {
		const active = matchingFinish(options, settings);
		for (const [i, row] of Array.from(list.children).entries())
			row.firstElementChild.setAttribute("aria-pressed", String(i === active));
	}

	function update(next) {
		options = next;
		name.value = "";
		name.disabled = add.disabled = options.length >= MAX_FINISHES;
		document.getElementById("finish-count").textContent =
			`${options.length}/${MAX_FINISHES}`;
		list.replaceChildren();
		for (const [index, option] of options.entries()) {
			const row = document.createElement("div");
			row.className = "line";
			const swatch = document.createElement("button");
			swatch.type = "button";
			swatch.textContent = option.label;
			swatch.dir = "auto";
			if (option.tint) swatch.style.setProperty("--swatch", option.color);
			swatch.onclick = () => apply(option);
			const remove = document.createElement("button");
			remove.type = "button";
			remove.textContent = "×";
			remove.title = `Remove ${option.label}`;
			remove.setAttribute("aria-label", remove.title);
			remove.onclick = () => {
				onChange(options.filter((_, i) => i !== index));
				(
					list.children[Math.min(index, options.length - 1)]
						?.lastElementChild ?? name
				).focus();
			};
			row.append(swatch, remove);
			list.append(row);
		}
		sync(get());
	}

	add.onclick = () => {
		const label = name.value.trim();
		if (!label) {
			name.focus();
			report("Enter a name for this finish.");
			return;
		}
		try {
			onChange(validateFinishes([...options, captureFinish(get(), label)]));
			list.lastElementChild.firstElementChild.focus();
		} catch (error) {
			report(error.message);
		}
	};
	name.onkeydown = (event) => {
		if (event.key === "Enter" && !event.isComposing) add.click();
	};
	return { update, sync };
}
