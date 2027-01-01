# From a Blender mesh to a product page

Start with [the small viewer](../example/viewer.js). It fits a static mesh around a pivot, lights it and redraws only when the range input changes. [Kino 35](../studio.js) adds a project-specific material palette, camera path and named moving parts.

## 1. Export a model

1. In Blender, use metric units and set a known size. Apply rotation and scale. Put the origin on the axis a part should rotate around. Name each moving part and material.
2. Give the mesh UVs for any image maps. Use Principled BSDF. Connect color images as sRGB and metalness, roughness and normal data as non-color. Insert a Normal Map node for tangent-space normals.
3. Export the selected objects with **File → Export → glTF 2.0**, choosing **glTF Binary (.glb)**. Keep +Y up. Omit cameras, lights, unused animation, custom properties and unrelated collections. Use ordinary geometry and PNG or JPEG textures unless you add matching decoders.
4. Reimport the GLB into a blank scene. Check dimensions, silhouette, normals and origins. Inspect the file for author metadata, private paths, extras and external URIs. Use a self-contained file you have the right to redistribute.

[Blender glTF manual](https://docs.blender.org/manual/en/latest/addons/import_export/scene_gltf2.html) · [Three.js GLTFLoader](https://threejs.org/docs/#GLTFLoader)

## 2. Replace the cube

Save your file as `models/product.glb`. Add that exact path alongside `models/kino.glb` in [the build list](../scripts/build.mjs). Keep `fixtures/cube.glb` for the regression suite. In the static `else` branch of `example/viewer.js`, replace the cube load and the orange recoloring block with this load.

```js
const { scene: model } = await new GLTFLoader().loadAsync(
	"../models/product.glb",
);
```

The rest of the viewer expects a visible mesh with nonzero bounds. Its bounding sphere normalizes the preview scale. Use physical dimensions instead if objects need to retain their relative sizes. Update the page title, description, canvas label and test to describe your model. Run `npm run dev` (or `npm run build` if the server is already running) and open the [viewer](http://127.0.0.1:4173/web3d-starter/example/index.html).

### Example A · A finish selector

Inside `example/index.html`, put a native button after the slider.

```html
<button type="button" id="copper">Use copper</button>
```

In that same branch, directly after `slider.oninput = render;`, select a mesh you named `Housing` in Blender. Clone its single standard material so other meshes sharing it keep their finish.

```js
const housing = model.getObjectByName("Housing");
if (!housing?.isMesh || !housing.material.isMeshStandardMaterial) {
	throw new Error("Expected Housing with one standard material");
}
housing.material = housing.material.clone();
document.querySelector("#copper").onclick = () => {
	housing.material.color.set(0xb8734d);
	housing.material.metalness = 0.7;
	housing.material.roughness = 0.32;
	render();
};
```

For polished metals, add reflected surroundings. `createStudio` uses Three.js `RoomEnvironment` and `PMREMGenerator` with two directional lights. The small viewer relies on direct and hemisphere lights. Inspect the result from more than one angle.

### Example B · An assembly tour

The camera generator in [scripts/model.mjs](../scripts/model.mjs) batches static surfaces by material inside each group. Run `npm run model` after changing it, then rebuild. This replaces the generated `models/kino.glb`. Runtime lettering, grip texture and lens coating are generated separately in `studio.js`.

In the showcase, `Barrel`, `Focus` and `Optics` move along local Z. For a different assembly, update the node names, rest positions, finish material and decorative details together. An arbitrary GLB will not satisfy this contract.

To separate the parts further, change the final `spread` value in `studio.js` to `1.15` and increase `span` to keep them in frame. The paused [GSAP timeline](https://gsap.com/docs/v3/GSAP/Timeline/) has two one-second segments. Page position selects time 0, 1 or 2, with interpolation in between. A reduced-motion preference rounds the time to a chapter. Backward scroll derives positions from the original rest positions, preventing drift.

## 3. Check the result

- Run `npm run check`. Check both pages on narrow and wide viewports. Use Tab, arrows and Home. Ensure touch users can still scroll.
- Verify slow loading, unavailable WebGL and model errors. Update the still image and fallback text when you change the subject. Provide loading feedback before enabling controls.
- Check the browser Network panel for unexpected requests. `app.js` coalesces draws into animation frames. `studio.js` caps rendering at two device pixels per CSS pixel and about 1.95 million pixels overall. Inspect frame times while dragging on the hardware you support.
- The showcase owns one renderer for the page lifetime. When embedding in a router, remove listeners, stop timelines and dispose textures, geometry, materials, environment targets and renderer on unmount.

## Asset checklist

Record the creator, exact source, license, required credit, modifications and redistribution rights in [THIRD_PARTY.md](../THIRD_PARTY.md). Keep originals and working files outside Git. The optional [catalog](../assets.json) links to [Poly Haven](https://polyhaven.com/license). Download the actual CC0 files if needed. Site previews have separate rights. Do not upload private assets to online validators.
