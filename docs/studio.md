# Studio · From a GLB to a working site

[Русский](studio.ru.md) · [Project setup](../README.md) · [Blender export](guide.md#1-export-a-model)

Studio turns one self-contained 3D model into an interactive static page. You can try the whole workflow with the included camera or [Blender cube](../fixtures/cube.glb).

## First export

1. Open [Studio](https://mkostoev10-hue.github.io/web3d-kit/studio/) in a WebGL 2 browser.
2. Keep the camera or choose **Import GLB** and select `fixtures/cube.glb`. You can also drop a single `.glb` onto Studio.
3. Give the page a **Site title**. Pick a background, adjust **Intensity** and change **Roughness**. Drag the model to see highlights shift. Switch **Tint** off to restore the original materials.
4. Select **Mobile preview** to check the crop in a narrow frame. Adjust **Zoom** if the subject clips. Switch back with **Fit preview**. Test on a physical phone separately.
5. Choose **Download site**. Extract `Web3D-site.zip` into its own folder. The archive includes `index.html`, `model.glb`, `settings.json`, the viewer, its dependencies and notices.

## Save and reopen a project

1. Open the [Flux coupe in Studio](https://mkostoev10-hue.github.io/web3d-kit/studio/?model=car). Under **Material**, increase **Clearcoat** to add a glossy layer to the paint. Increase **Coat roughness** to soften its reflections. Both sliders run from 0 to 1 and enable **Tint**. **Roughness** controls the underlying paint.
2. Compare the finish with **Undo** and **Redo**. Outside text fields, use Ctrl+Z and Ctrl+Shift+Z (⌘Z and ⌘Shift+Z on Mac).
3. Choose **Save project** to download `Web3D-project.web3d`. To resume, choose **Open project** or drop the file onto Studio. The file contains the original GLB, site title, scene settings and hotspots. You can move it to another device without copying the GLB separately.

Studio keeps up to 50 edits in memory, including changes to the camera, materials, playback settings, title and hotspots. Opening a model or project starts a new history. The project omits the edit history, preview size and current animation frame.

Studio accepts projects up to 33 MiB. The embedded GLB must still meet the 32 MiB model limit. Use **Download site** when you need a ZIP with the viewer.

## Open the exported page

In the extracted folder, next to `index.html`, start a local server with Python 3.

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Open [the exported site](http://127.0.0.1:8000/). Check the title, finish and framing, then try rotating the model. Press Ctrl+C in that terminal to stop the server. Opening `index.html` via `file://` can block module and model loading.

For hosting, keep the extracted folder structure intact. Serve `.mjs` files as JavaScript. Keep the license notices and set the canonical URL in `index.html` once the public address is known.

**Privacy.** Studio reads files locally. Anyone with the project or ZIP can access the original GLB and its embedded metadata. Check [asset rights and credits](guide.md#asset-checklist). Remove private information from the model, title and hotspot text before saving a copy to share.

## Label product details

Open the [Cove speaker in Studio](https://mkostoev10-hue.github.io/web3d-kit/studio/?model=speaker). Select a numbered hotspot on the speaker or its title in the **Hotspots** list. Edit **Title** and **Description** to explain what that part does. Studio applies your changes as you type.

1. Choose **Add hotspot**, then click or tap the model. With a keyboard, center the part in the preview, choose **Add hotspot**, focus the preview and press Enter. Press Escape or choose **Add hotspot** again to cancel placement.
2. Give the hotspot a title of up to 80 characters and a description of up to 360. You can add up to 12 hotspots. To remove one, select it and choose **Delete hotspot**.
3. Choose **Download site**. On the exported page, select a number to read the label. Press Escape or select the same number again to close it.

Hotspots stay at fixed positions on the model. They turn with the model but do not follow individual parts during animation or **Explode**. Check the placement from several angles. **Reset** keeps your hotspots. Loading another model replaces them, so save your project first.

## Play GLB animations

Open [Rotor in Studio](https://mkostoev10-hue.github.io/web3d-kit/studio/?model=rotor) or import a GLB with embedded animation clips. Studio and the exported viewer show **Animation** only for models with clips.

1. The first clip starts paused at 1×. Press **Play** to watch the rings spin in **Orbit**.
2. Choose **Pulse** under **Clip**. Change **Speed** from 0.25× to 2× or press **Pause** to inspect the motion.
3. Choose **Download site** while the clip is playing to enable autoplay, or pause first to let visitors start it. Studio saves the clip index (`clip`), playback state (`playing`) and speed (`speed`) in `settings.json`.

The exported page opens at the first frame of the saved clip. A reduced motion preference prevents autoplay. Visitors can still press **Play**.

## Controls

- **Camera.** Drag to orbit. On touchscreens, swipe horizontally. Focus the preview and use the arrow keys, `+`, `-` or Home. **Azimuth** turns around the object. **Elevation** changes the viewing height.
- **Motion.** Try **Auto rotate** or enable **Rotate on scroll** and scroll over the preview. Reduced motion suppresses both effects.
- **Lighting.** Compare **Default**, **Soft fill** for gentle shadows and **Rim** for bright edges. **Intensity** adjusts the whole setup. The ZIP saves your choice.
- **Finish.** Try **Matte** or **Chrome** and fine-tune the result. Changing color, metalness or roughness enables **Tint**. Name editable meshes or nodes `PaintBody` or `PaintTrim` to limit changes to those surfaces. The material name `Finish` also marks editable surfaces. If neither marker exists, the entire model changes. Names are case-sensitive.
- **Clearcoat.** Increase **Clearcoat** above zero before adjusting **Coat roughness**. **Matte** and **Chrome** reset the coat. Unlit materials (`KHR_materials_unlit`) accept color changes but show no clearcoat highlights.
- **Explode.** Export separate top-level parts to spread them apart. A single merged mesh stays together.
- **Reset.** Restore the scene defaults while keeping the selected model, title and preview size.

## If an import fails

Use a GLB 2.0 file with a single binary chunk. Embed geometry and PNG or JPEG images. Remove URI references, including data URLs. Re-export without Draco, Meshopt, KTX, WebP, GPU instancing or sparse accessors.

- File up to 32 MiB, including at most 4 MiB of JSON.
- Up to 1,000,000 triangles per scene, 4,096 primitives and 8,192 nodes.
- Up to 4,096 pixels per image side and 16,777,216 pixels across all images.

These are import limits. For smoother interaction on phones, start with smaller images and simplify dense meshes.
