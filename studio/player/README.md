# Web3D player

The extracted folder is a static website. It includes your model, the saved view and local Three.js modules. No build step or external CDN is needed.

To keep editing in Studio, save a separate `.web3d` project. The website ZIP does not contain that project file.

## Preview

Extract the whole ZIP. If Python 3 is installed, open a terminal in this folder and run

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Open [the local player](http://127.0.0.1:8000/). For 3D interaction, use a WebGL 2 browser and an HTTP or HTTPS server. If Studio included `poster.jpg`, a still image remains visible when interactive rendering fails. Opening the HTML file by double-clicking it may block the modules.

## Controls

- Drag or focus the model and use the arrow keys to orbit. Use plus and minus to zoom.
- Move the Rotation slider to set a horizontal angle. With scroll animation enabled, scroll the player page to orbit or follow the saved tour.
- When the camera menu is present, choose a shot to jump to that view. **Play tour** moves through two or more views with the saved timing. With reduced motion, the menu is still available for manual navigation.
- If your scene has finish options, choose a swatch to compare materials from the same angle. **As exported** shows the saved look when it differs from those options. **Reset view** restores the initial finish.
- For animated models, choose a clip and speed, then press Play or Pause. Playback is independent of camera rotation.
- Reset view or Home on the model restores the saved view and starts the saved clip at its first frame, paused or playing as exported.
- Reduced motion disables automatic rotation, scroll animation and clip autoplay. Enabling it pauses playback. You can still press Play.
- Select a numbered hotspot to read its caption and stop camera rotation. Press Escape, select the same number or use Close hotspot to dismiss it. Markers behind the model are hidden.

## Publish or embed

Everything in this folder, including `model.glb`, hidden parts, metadata, any extra image pixels in `maps.bin` and the optional poster, is downloadable once hosted. Check ownership, attribution and private information first. The included license covers the player and original Web3D Kit assets. Imported models and textures keep their own licenses. Keep [LICENSE](LICENSE), [third-party notices](THIRD_PARTY.md) and library headers intact. The export uses Three.js. It does not ship GSAP or the editor.

Use a static host that serves `.mjs` and `.js` as JavaScript. Preserve the directory layout. Set the canonical URL in `index.html` when the final public address is known. The page title and heading can be edited there. Edit `settings.json` to change the initial view. The optional `lightPreset` number selects default lighting (0), soft fill (1) or rim lighting (2).

With `tint` enabled, `clearcoat` controls the strength of the glossy top layer and `clearcoatRoughness` softens its reflections. Both accept numbers from 0 to 1 and default to 0 and 0.15 respectively.

For animated models, `clip` is the zero-based index in the clip menu, `playing` enables autoplay and `speed` is a multiplier from 0.25 to 2. Older settings default to the first clip, paused at normal speed.

Captions and positions are stored in `settings.json` under `hotspots`. The player displays them in read-only mode. To reposition them, edit the model in Studio and export again. A label attached to a rigid part moves with it. Scene-level labels keep their position relative to the model.

The optional `parts` and `layout` arrays store changes to individual meshes and whole models. The `tour` array contains named camera views. A shot’s `ms` sets the travel time into that shot. Preserve `maps.bin` with the matching `settings.json` when it is present. Replace the whole export when changing models so the object and texture indices stay aligned.

To embed the website under `/product/`, put the complete folder there and add the following HTML to the parent page. Replace the iframe title with a specific description of your product.

```html
<iframe
  src="/product/"
  title="Interactive 3D product"
  loading="lazy"
  style="width:100%;height:65vh;min-height:280px;border:0"
></iframe>
```
