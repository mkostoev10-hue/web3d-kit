# Changelog

## [2.0.0](https://github.com/mkostoev10-hue/web3d-kit/releases/tag/v2.0.0) · 2027-01-02

- Arrange multiple GLB models and edit individual materials, positions, rotations, scale and visibility. Open three editable examples from **Scenes**.
- Import PNG or JPEG textures and a local 2∶1 HDR or standard panorama. Adjust the lights, shadows, exposure and wheel finishes. Review or remove imported images before exporting.
- Save an interactive HTML preview with its assets and license notices embedded. It opens directly in a desktop browser without a local server.
- Offer visitors up to five named finishes for the same model. Switch global materials and wheel colors without changing the camera.
- Build a tour of up to eight named views with individual transition times. Play it, follow it on scroll or jump between shots with reduced motion.
- Attach new hotspots to rigid parts. Download a JPEG poster and include it as a fallback in the standalone player.
- Recover edits from an opt-in local draft. Studio warns about pending saves where supported and prevents a stale tab from silently replacing a newer draft.
- Open 1.7 projects. Multi-model scenes and projects using new settings use file format 2, which older editors cannot read. Keep original files before upgrading.
- Keep the current scene editable when a pending draft write conflicts with another tab. Export a working site even if JPEG capture fails.

## [1.7.0](https://github.com/mkostoev10-hue/web3d-kit/releases/tag/v1.7.0) · 2027-01-02

- Save a local `.web3d` file with your original GLB, scene settings, title and hotspots. Open it on another device or drop it back into Studio. An invalid file leaves the current scene intact.
- Undo and redo up to 50 edits with the toolbar or keyboard. History stays in the current session.
- Give [Flux](https://mkostoev10-hue.github.io/web3d-kit/studio/?model=car) a clear coat, adjust reflection sharpness and export the finish with the standalone site. Disabling Tint restores the model's own materials.

## [1.6.0](https://github.com/mkostoev10-hue/web3d-kit/releases/tag/v1.6.0) · 2027-01-02

- Explore the two speaker drivers on [Cove](https://mkostoev10-hue.github.io/web3d-kit/studio/?model=speaker) and add up to 12 numbered hotspots to any model with a pointer or keyboard.
- Edit plain-text captions, delete pins and take them into the standalone ZIP. The viewer hides occluded pins and supports touch, keyboard and screen reader labels. Anchors stay at fixed model coordinates during animation.
- Reject malformed or duplicate positions before changing a scene. Earlier sites without hotspots still open.

## [1.5.0](https://github.com/mkostoev10-hue/web3d-kit/releases/tag/v1.5.0) · 2027-01-02

- Play two embedded animation clips in [Rotor](https://mkostoev10-hue.github.io/web3d-kit/example/?animated=1) with a fixed camera. The original cube remains the default example.
- Studio and exported sites now offer clip selection, Play, Pause and speed controls on animated GLBs. Reduced motion prevents automatic playback. Static models keep their existing controls.
- Validate clip targets, times, output shapes and resource budgets before loading the model. The offline generator includes the original Rotor asset, its source and the updated viewer.

## [1.4.0](https://github.com/mkostoev10-hue/web3d-kit/releases/tag/v1.4.0) · 2027-01-01

- Studio adds three lighting setups, Matte and Chrome finish controls, and export of lighting and material choices. Older settings retain the default lighting.
- Two original [gallery scenes](docs/gallery.md) let you separate the parts of the Tempo turntable and change the Cove speaker cabinet.
- The gallery, editor and exported viewer reduce rendering resolution during motion on high-density touchscreens and restore detail at rest.
- The new [documentation site](https://mkostoev10-hue.github.io/web3d-kit/learn/) covers Studio, hosting, Blender and framework examples. Thanks to [@lowlevelbtw](https://github.com/lowlevelbtw) for the [Vue 3 and Vite guide](integrations/vue/README.md).
- The offline [project generator](packages/create-web3d-kit/README.md) includes the documentation and all eight scenes. Packaging checks the starter versions and license before creating the archive.
- Fixed local imports inheriting the previous scene’s camera and material settings and a second touch interrupting an orbit.
- With reduced motion enabled, scrolling within a camera chapter updates the progress bar without redrawing the same 3D view.
- Added the Mapbox ISC notice for Earcut bundled in Three.js.

## [1.3.0](https://github.com/mkostoev10-hue/web3d-kit/releases/tag/v1.3.0) · 2027-01-01

- Create projects offline from the [CLI](packages/create-web3d-kit/README.md). Inspect GLB budgets and [compact models](docs/optimization.md) without overwriting the source.
- Export selected meshes from [Blender](integrations/blender/README.md), embed a Studio ZIP in [React](integrations/react/README.md) and test it in [Next.js](integrations/next/README.md).
- Show live frame rate on wide Studio screens during automatic rotation. Keep generated Next.js files out of source checks.

### 1.2.0 · Included in 1.3.0

- Added [six product scenes](docs/gallery.md) including a layered watch, car paint and wheel finishes, architecture views, sneaker materials, a headphone turntable and a scroll-driven phone.
- Added local GLB downloads, links into Studio and previews without WebGL. Rebuild the original meshes with `node scripts/design-a.mjs` and `node scripts/design-b.mjs`.

### 1.1.0 · Included in 1.3.0

- Added a [GLB editor](docs/studio.md) with drag and drop, lighting and material controls, camera motion, mobile preview and a standalone ZIP export.
- Added a shared Three.js viewer, GLB validation, resource limits and tests that open the exported site in a separate server.
- Updated the camera page with a Studio shortcut and translucent controls. Existing camera and cube links still work.

## [1.0.0](https://github.com/mkostoev10-hue/web3d-kit/releases/tag/v1.0.0) · 2027-01-01

First stable release of Web3D Starter. Try the [camera demo](https://mkostoev10-hue.github.io/web3d-kit/) or the [minimal viewer](https://mkostoev10-hue.github.io/web3d-kit/example/).

### Added

- Two [viewer examples](docs/recipes.md) for lighting and preset camera angles.
- A real-time film camera with three finishes, an orbit camera, scroll-linked lens assembly and a still-image fallback.
- A small Blender GLB viewer and a reproducible camera mesh generator.
- A static Pages build, English and Russian quick starts, an asset guide and contributor templates.
- Browser checks for interaction, keyboard controls, fallback rendering and the minimal viewer.

### Changed

- The WebGL regression test now checks model and background pixels and browser errors.
- Playwright uses its own browser installations. The Windows-only launcher and parent-directory dependencies are gone.
- The CI matrix covers Windows and Ubuntu. Actions are pinned and checks run without write permissions.

### Migration

Run `npm ci` and install the current Playwright browsers. Use `npm run check` for a full run. `npm test` expects `dist/` to exist. The development server defaults to port 4173 and browser tests use 4174.
