# Your Web3D site

Use Node.js 22 or newer. In this folder, run

```sh
npm ci --ignore-scripts
npm run dev
```

- [Studio](http://127.0.0.1:4173/web3d-starter/studio/) lets you arrange local GLB models, adjust materials and download a standalone site.
- [Listening room](http://127.0.0.1:4173/web3d-starter/studio/?scene=stereo) opens three objects with a tour. Choose **Camera tour** to try a different viewpoint and **Save project** to keep an editable copy.
- [Documentation](http://127.0.0.1:4173/web3d-starter/learn/) covers the editor, exports and integration examples.
- [Gallery](http://127.0.0.1:4173/web3d-starter/gallery/) contains interactive product templates.
- [Kino 35](http://127.0.0.1:4173/web3d-starter/) demonstrates the camera assembly and surface finishes.
- [Minimal viewer](http://127.0.0.1:4173/web3d-starter/example/) loads a Blender cube. Edit `example/viewer.js` to customize the scene.

Run `npm run build` again after edits, then refresh the preview. The build uses an explicit file list in `scripts/build.mjs`. Add any new public asset there and check that you can redistribute it. Keep personal files and credentials outside the build. Anything in `dist/` is public once you deploy it.

## Model and browser checks

```sh
npm run glb -- inspect models/kino.glb
npx playwright install --no-shell chromium firefox webkit
npm run check
```

On Linux, use `npx playwright install --with-deps --no-shell chromium firefox webkit` where system package installation is allowed, then `CI=true LIBGL_ALWAYS_SOFTWARE=1 xvfb-run -a npm run check`.

## Deploy

Set `SITE_URL` to your final HTTPS site URL, including any project subpath and a trailing slash, and run `npm run build`. Verify the canonical URLs in the resulting pages. Without `SITE_URL` the local preview uses `noindex`. Publish the contents of `dist/` on a static host, keeping `LICENSE`, `THIRD_PARTY.md` and third-party headers intact. Reset `SITE_URL` for local development.

The original code and demo assets use the [MIT license](LICENSE). Check [third-party terms](THIRD_PARTY.md) before reusing dependencies, especially [GSAP](https://gsap.com/community/standard-license/) in the camera demo. Confirm the rights to any models and textures you add.
