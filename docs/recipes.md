# Two controls for the minimal GLB viewer

Start with the [live viewer](https://mkostoev10-hue.github.io/web3d-kit/example/). Both examples use its existing cube, camera and lights. No extra packages are needed. Try one at a time or combine them.

For each example, place the HTML after the range input in [example/index.html](../example/index.html). Place the JavaScript inside `start()` in [example/viewer.js](../example/viewer.js), immediately before the final `ready();` call. Run `npm run dev`, or rebuild and reload if your preview is already running.

## Compare two lighting setups

A product page can use the same mesh to show how highlights change under different lights. Add a native button with a pressed state.

```html
<button id="side" type="button" aria-pressed="false">Side lighting</button>
```

```js
const side = document.querySelector("#side");
side.onclick = () => {
	const enabled = side.getAttribute("aria-pressed") !== "true";
	side.setAttribute("aria-pressed", String(enabled));
	if (enabled) key.position.set(-5, 2, 3);
	else key.position.set(4, 6, 2);
	render();
};
```

Use Tab and Space. On the second press the original lighting returns, while the slider keeps its angle.

## Switch between front and top views

Offer exact angles for inspecting a part. The viewing direction for the top view uses a tiny Z offset to keep the camera away from the pole.

```html
<label for="view">Camera angle</label>
<select id="view">
  <option value="studio">Studio</option>
  <option value="front">Front</option>
  <option value="top">Top</option>
</select>
```

```js
const view = document.querySelector("#view");
view.onchange = () => {
	if (view.value === "front") camera.position.set(0, 0, 3.35);
	else if (view.value === "top") camera.position.set(0, 3.35, 0.01);
	else camera.position.set(0, 1.38, 3.05);
	camera.lookAt(0, 0, 0);
	render();
};
```

Select Top, change the rotation, then choose Studio. The model stays centered and keeps the selected rotation. For assembly motion and surface finishes, see the [scene guide](guide.md).

## Embed a Studio export in Vue 3

[Use the Vue 3 + Vite recipe](../integrations/vue/README.md) to embed a downloaded product viewer in an existing app without bundling Three.js in the parent.
