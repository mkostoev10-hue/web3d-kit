# Studio · From a GLB to a working site

[Русский](studio.ru.md) · [Project setup](../README.md) · [Blender export](guide.md#1-export-a-model)

Open [Studio](https://mkostoev10-hue.github.io/web3d-kit/studio/) to turn GLB models into an interactive page. Start with the included camera or import the [Blender cube](../fixtures/cube.glb).

## First export

1. Open [Studio](https://mkostoev10-hue.github.io/web3d-kit/studio/) in a WebGL 2 browser.
2. Keep the camera or choose **Import GLB** and select `fixtures/cube.glb`. You can also drop a single `.glb` onto Studio.
3. Give the page a **Site title**. Pick a background, adjust **Intensity** and change **Roughness**. Drag the model to see highlights shift. Switch **Tint** off to restore the original materials.
4. Select **Mobile preview** to check the crop in a narrow frame. Adjust **Zoom** if the subject clips. Switch back with **Fit preview**. Test on a physical phone separately.
5. Choose **Download site**. Extract `Web3D-site.zip` into its own folder. The archive includes `index.html`, `model.glb`, `settings.json`, the viewer, its dependencies and notices.

## Build a scene

Open **Scenes** in Studio. Examples open in separate tabs. The menus also work with the keyboard.

1. Choose [Listening room](https://mkostoev10-hue.github.io/web3d-kit/studio/?scene=stereo). In **Objects → Whole model**, select **Model 2** (the left speaker) and change its Y rotation. Only that speaker should turn. Select **Individual part** to adjust a single mesh. Click the mesh in the preview or use the list to pick a small part.
2. To use your own files, **Import GLB** replaces the scene and **Objects → Add GLB** adds to it. You can also choose a built-in model and press **Add sample**. Studio packs the models into one GLB. Unsupported extensions such as embedded lights and material variants can prevent merging. Use **Undo** to remove the last addition.
3. Try [Flux Coupé](https://mkostoev10-hue.github.io/web3d-kit/studio/?scene=lacquer). Set the wheel color separately from the paint. Use **Light direction & exposure** to move the highlight across the hood. For reflections, choose a 2∶1 panorama in Radiance HDR, PNG or JPEG, between 64 × 32 and 2048 × 1024.
4. For a mesh with UV coordinates, select **Choose image** in **Objects**. Use PNG or JPEG up to 2048 × 2048. Each imported image must fit in 12 MiB. The scene can hold up to eight custom color textures and one panorama. Allow 16 MiB in total for decoded pixels, with a combined 32 MiB limit for the GLB and those pixels.

### Let visitors choose a finish

1. In **Flux Coupé**, expand **Material → Finish options**. Try **Cobalt** and **Forest**. Watch how the paint and wheel colors change together.
2. Set a new color, roughness, metalness or clearcoat. Enter a unique name up to 32 characters and choose **Add finish**. Save up to five options. Use the × beside an option to remove it.
3. Select the look you want on first load, then choose **Download site**. In the exported player, visitors can change finishes without moving the camera. If the current material differs from all options, the player adds **As exported**. **Reset view** restores the starting camera and finish.

An option captures the global material including the tint switch and wheel override. Object positions, lighting, textures and individual part edits stay in place. To make one surface respond to global paint, give it a `Paint` prefix or a `Finish` material in Blender and remove any part-level color override.

### Make a camera tour

Open [Forma Collection](https://mkostoev10-hue.github.io/web3d-kit/studio/?scene=forma). Choose a number in **Camera tour**, change the angle or zoom and press **Replace shot**. Use **Capture shot** to add a view. Name it and use the arrows to change its place in the sequence.

- A tour holds up to eight shots. **Travel time** sets the transition into each shot after the first, from 0.4 to 8 seconds.
- Use **Play tour** for a timed preview. With two or more shots, **Tour on scroll** follows the same path. With reduced motion enabled, select each view manually.
- **Save poster** captures the current view as a JPEG without the editor. **Download site** and **Save HTML** include a poster when available. If the browser cannot capture a JPEG, the interactive export still works. The exported page can show it when interactive rendering fails.

## Save and reopen a project

1. Open the [Flux coupe in Studio](https://mkostoev10-hue.github.io/web3d-kit/studio/?model=car). Under **Material**, increase **Clearcoat** to add a glossy layer to the paint. Increase **Coat roughness** to soften its reflections. Both sliders run from 0 to 1 and enable **Tint**. **Roughness** controls the underlying paint.
2. Compare the finish with **Undo** and **Redo**. Outside text fields, use Ctrl+Z and Ctrl+Shift+Z (⌘Z and ⌘Shift+Z on Mac).
3. Choose **Save project** to download `Web3D-project.web3d`. To resume, choose **Open project** or drop the file onto Studio. The file includes the scene GLB, site title, settings, hotspots, object edits, camera shots and any custom images. You can move it to another device without copying the GLB separately.

Studio keeps up to 50 edits in memory. Large model or texture changes can shorten this history. Opening another model or project starts a new history. The project omits undo steps, preview size and current animation frame.

**Local draft** is optional and off by default. Turn on **Autosave in browser** and wait for **Saving…** to change to **On** before refreshing or closing the tab. Reopen the same Studio address in the same browser profile and choose **Restore draft**. Opening another file pauses saving. If another tab changes the draft or storage is full, Studio pauses autosave. Save your current scene as a project before replacing it. **Delete draft** clears the single recovery slot and keeps the scene open. Browser storage can be cleared or run out of space.

The project limit is 33 MiB. Studio reads 1.7 projects. Files with the new scene features use format version 2 and require a compatible editor. Keep a separate copy of the original. Use **Download site** for a ZIP with the viewer.

## Open the exported page

For a quick review, choose **Offline preview → Save HTML**. Open `Web3D-preview.html` directly in a modern desktop browser. The single file contains the player, model, tour, finishes, any image pixels and notices. The model works with the network disconnected. The HTML uses more space than the ZIP because it embeds the assets as text. Keep your `.web3d` project for editing. Only open HTML exports from sources you trust.

### Serve the ZIP

In the extracted folder, next to `index.html`, start a local server with Python 3.

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Open [the exported site](http://127.0.0.1:8000/). Check the title, finish and framing, then try rotating the model. Press Ctrl+C in that terminal to stop the server. Opening `index.html` via `file://` can block module and model loading.

For hosting, keep the extracted folder structure intact. Serve `.mjs` files as JavaScript. Keep the license notices and set the canonical URL in `index.html` once the public address is known.

**Privacy.** Studio reads files locally. The offline page, ZIP and project contain model data that can include private metadata and hidden geometry. Imported textures and panoramas are stored as pixels, without the source filenames or EXIF tags. Check [asset rights and credits](guide.md#asset-checklist), model metadata, visible content, titles, shot names, finish names and captions. Clear local drafts on a shared device.

## Label product details

Open the [Cove speaker in Studio](https://mkostoev10-hue.github.io/web3d-kit/studio/?model=speaker). Select a numbered hotspot on the speaker or its title in the **Hotspots** list. Edit **Title** and **Description** to explain what that part does. Studio applies your changes as you type.

1. Choose **Add hotspot**, then click or tap the model. With a keyboard, center the part in the preview, choose **Add hotspot**, focus the preview and press Enter. Press Escape or choose **Add hotspot** again to cancel placement.
2. Give the hotspot a title of up to 80 characters and a description of up to 360. You can add up to 12 hotspots. To remove one, select it and choose **Delete hotspot**.
3. Choose **Download site**. On the exported page, select a number to read the label. Press Escape or select the same number again to close it.

New hotspots on rigid parts follow the part and disappear when it is hidden. Older hotspots and labels placed on deforming meshes keep their positions in the scene. Check the placement from several angles. **Reset** keeps your hotspots. Loading another model replaces them, so save your project first.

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
- **Reset.** Restore the starting settings. Models, images, title and hotspots stay in the scene. Use **Imported images → Remove all** to remove extra textures and the panorama. Embedded GLB images stay in the model.

## If an import fails

Use a GLB 2.0 file with a single binary chunk. Embed geometry and PNG or JPEG images. Remove URI references, including data URLs. Re-export without Draco, Meshopt, KTX, WebP, GPU instancing or sparse accessors.

- File up to 32 MiB, including at most 4 MiB of JSON.
- Up to 1,000,000 triangles per scene, 4,096 primitives and 8,192 nodes.
- Up to 4,096 pixels per image side and 16,777,216 pixels across all images.

These are import limits. For smoother interaction on phones, start with smaller images and simplify dense meshes.
