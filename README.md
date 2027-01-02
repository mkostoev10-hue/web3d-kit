# Web3D Kit

**Build an interactive product page from your Blender models.** Arrange objects, adjust finishes and plan camera moves in your browser. Export a Three.js site you can host anywhere. Your files stay on your device.

**[Live demo](https://mkostoev10-hue.github.io/web3d-kit/)** · **[Open Studio](https://mkostoev10-hue.github.io/web3d-kit/studio/)** · **[Guides](https://mkostoev10-hue.github.io/web3d-kit/learn/)** · **[Use this template](https://github.com/mkostoev10-hue/web3d-kit/generate)** · [По-русски](README.ru.md)

[![A turntable and two speakers in Studio with four saved camera shots](docs/media/studio-2-preview.jpg)](https://mkostoev10-hue.github.io/web3d-kit/studio/?scene=stereo)

[Good first issues](https://github.com/mkostoev10-hue/web3d-kit/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) · [Ask a question or share a scene](https://github.com/mkostoev10-hue/web3d-kit/discussions) · [What’s new in 2.0](https://github.com/mkostoev10-hue/web3d-kit/releases/tag/v2.0.0)

**Try Studio 2.0.** Open the [listening room](https://mkostoev10-hue.github.io/web3d-kit/studio/?scene=stereo), choose **Objects → Whole model → Model 2** and rotate the left speaker. Select **Camera tour → Play tour** to see the scene from four angles.

**Show a client the result.** Choose **Offline preview → Save HTML** and open the downloaded file directly in a current WebGL 2 browser. Try the finish swatches on [Flux Coupé](https://mkostoev10-hue.github.io/web3d-kit/studio/?scene=lacquer) with the network off. For hosting or embedding, choose **Download site**. For future edits, use **Save project**.

**More examples.** In **Scenes**, open [Forma Collection](https://mkostoev10-hue.github.io/web3d-kit/studio/?scene=forma) to position a watch beside a phone or [Flux Coupé](https://mkostoev10-hue.github.io/web3d-kit/studio/?scene=lacquer) to change paint and wheel finishes. [Learn to build a scene](docs/studio.md#build-a-scene), [save a draft](docs/studio.md#save-and-reopen-a-project) and export the result.

**Upgrading from 1.7.** Keep a copy of your original project. Studio reads 1.7 files. Projects with multiple models or new settings require Studio 2.0.

**Hotspots.** Select **Woofer** on the [Cove speaker](https://mkostoev10-hue.github.io/web3d-kit/studio/?model=speaker) and edit its description.

**GLB animation.** Press **Play** on [Rotor](https://mkostoev10-hue.github.io/web3d-kit/example/?animated=1), switch from **Orbit** to **Pulse** and [set the speed in Studio](https://mkostoev10-hue.github.io/web3d-kit/studio/?model=rotor).

## Export your first site

1. Open the [mechanical watch](https://mkostoev10-hue.github.io/web3d-kit/gallery/?model=watch) and choose **Edit in Studio**. To try your own model, choose **Import GLB** in Studio.
2. Drag to choose a viewing angle, adjust **Intensity** and check **Mobile preview**.
3. Select **Download site**. Extract `Web3D-site.zip` and [serve the folder over HTTP](docs/studio.md#open-the-exported-page).

The ZIP includes the viewer. The offline HTML, the ZIP and the [editable project](docs/studio.md#save-and-reopen-a-project) can expose model data, metadata, custom images, titles and labels. Review them before sharing.

## Eight interactive examples

Pick a scene from the [gallery](https://mkostoev10-hue.github.io/web3d-kit/gallery/). Use **Edit in Studio** to open the original preset, then adjust it before exporting.

<p>
  <a href="https://mkostoev10-hue.github.io/web3d-kit/gallery/?model=turntable"><img src="models/templates/turntable.webp" width="48%" alt="Separate the Tempo turntable"></a>
  <a href="https://mkostoev10-hue.github.io/web3d-kit/gallery/?model=speaker"><img src="models/templates/speaker.webp" width="48%" alt="Change the Cove speaker finish"></a>
</p>
<p>
  <a href="https://mkostoev10-hue.github.io/web3d-kit/gallery/?model=watch"><img src="models/templates/watch.webp" width="32%" alt="Separate the layers of the Meridian watch"></a>
  <a href="https://mkostoev10-hue.github.io/web3d-kit/gallery/?model=car"><img src="models/templates/car.webp" width="32%" alt="Change the paint on the Flux coupe"></a>
  <a href="https://mkostoev10-hue.github.io/web3d-kit/gallery/?model=house"><img src="models/templates/house.webp" width="32%" alt="Explore the Terrace house"></a>
</p>
<p>
  <a href="https://mkostoev10-hue.github.io/web3d-kit/gallery/?model=sneaker"><img src="models/templates/sneaker.webp" width="32%" alt="Compare finishes on the Ridge sneaker"></a>
  <a href="https://mkostoev10-hue.github.io/web3d-kit/gallery/?model=headphones"><img src="models/templates/headphones.webp" width="32%" alt="Rotate the Phase headphones"></a>
  <a href="https://mkostoev10-hue.github.io/web3d-kit/gallery/?model=phone"><img src="models/templates/phone.webp" width="32%" alt="Inspect the cameras on the Axis phone"></a>
</p>

[Gallery guide](docs/gallery.md) · [Studio guide](docs/studio.md) · [Desktop preview](docs/media/studio.webp) · [Phone preview](docs/media/studio-mobile.webp)

## Run locally

Install [Node.js](https://nodejs.org/) 22 or newer with npm. If you already have the source, open the project folder and start at `npm ci`.

```sh
git clone https://github.com/mkostoev10-hue/web3d-kit.git
cd web3d-kit
npm ci
npm run dev
```

Open [Kino 35](http://127.0.0.1:4173/web3d-starter/), [Studio](http://127.0.0.1:4173/web3d-starter/studio/) or the [minimal viewer](http://127.0.0.1:4173/web3d-starter/example/index.html). The server listens on loopback. After edits, run `npm run build` in a second terminal and refresh the page. There is no watch step.

## Developer tools

Create a separate project in a new directory from this checkout, even without a network connection. Install its dependencies with `npm ci` when you are ready to run it.

```sh
node packages/create-web3d-kit/cli.mjs ../my-scene
npm run glb -- inspect models/kino.glb
npm run glb -- optimize models/kino.glb models/kino-small.glb
```

The [local CLI](packages/create-web3d-kit/README.md) also runs from the packaged archive. It is unpublished on npm. [Optimization](docs/optimization.md) writes a new GLB, never overwrites an existing file and leaves the active scene unchanged. Check your result in Studio.

- [Vue 3 and Vite guide](integrations/vue/README.md) for serving a viewer at the site root or under a subpath.
- [Blender exporter](integrations/blender/README.md) for selected static meshes at the current frame.
- [Typed React component](integrations/react/README.md) for embedding the player in an iframe.
- [Next.js example](integrations/next/README.md) with a sample camera and a folder for your own Studio export.

## Explore the demo

- **Inspect the model.** Drag to orbit. On touchscreens, drag horizontally and scroll vertically. Focus the canvas to use the arrow keys and Home.
- **Try three finishes.** Switch between silver, graphite and tangerine. Watch the studio reflections move over the metal and coated glass.
- **See the assembly.** Scroll between the body, optics and separated lens groups. Reduced motion switches directly between views. A still image and text remain available without WebGL 2.

[Mobile screenshot](docs/media/mobile.webp) · [Exploded view](docs/media/assembly.webp) · [Camera in motion](docs/media/tour.gif)

## Choose a starting point

Studio and the exported viewer use Three.js and plain JavaScript. The camera demo uses GSAP to separate the lens groups as you scroll.

[Minimal GLB viewer](https://mkostoev10-hue.github.io/web3d-kit/example/) · [Code examples](docs/recipes.md) · [Build your own scene](docs/guide.md)

| Goal                                                   | Start here                                                             |
| ------------------------------------------------------ | ---------------------------------------------------------------------- |
| Show a Blender model with a keyboard-accessible slider | [Small viewer](example/viewer.js)                                      |
| Make a material configurator                           | [Finish buttons](index.html) and [PBR setup](studio.js)                |
| Explain how a product fits together                    | [Camera timeline](studio.js) and [scroll mapping](app.js)              |
| Generate or modify the camera mesh                     | [Model generator](scripts/model.mjs) and [source guide](docs/guide.md) |

The minimal viewer opens the [Blender cube](fixtures/cube.glb) by default. Add `?animated=1` to load [Rotor](fixtures/rotor.glb), generated by [scripts/rotor.mjs](scripts/rotor.mjs).

`models/` contains the original camera GLB and fallback image. [assets.json](assets.json) links to optional CC0 assets. The demo uses no remote models, textures or fonts.

## Build and test

```sh
npm run build
npm run preview
```

The build copies an explicit file list and local npm modules into `dist/`. The output works below a project path. See [GitHub Pages and release checks](docs/release.md) before publishing.

Install Playwright browsers once per version. On Windows, run the following commands.

```sh
npx playwright install --no-shell chromium firefox webkit
npm run check
```

On Ubuntu, use a machine where installing browser system packages is allowed.

```sh
npx playwright install --with-deps --no-shell chromium firefox webkit
CI=true LIBGL_ALWAYS_SOFTWARE=1 xvfb-run -a npm run check
```

`npm run check` runs Biome, builds the site, tests canonical URL handling and starts Playwright on a separate port. `npm test` alone needs an existing build. Tests cover WebGL pixels, the model viewer, keyboard controls, browser errors, a touch viewport and fallback rendering. Mobile coverage is emulated.

## Project

[![Windows and Ubuntu checks](https://github.com/mkostoev10-hue/web3d-kit/actions/workflows/checks.yml/badge.svg?branch=main)](https://github.com/mkostoev10-hue/web3d-kit/actions/workflows/checks.yml)
[![MIT for project code](https://img.shields.io/badge/code-MIT-242424)](LICENSE)
[![Node.js 22 or newer](https://img.shields.io/badge/Node.js-22%2B-35774a)](package.json)
[![Playwright browser suite](https://img.shields.io/badge/tests-Playwright-385997)](playwright.config.js)

[Contributing](CONTRIBUTING.md) · [Contributors](CONTRIBUTORS.md) · [Releases](https://github.com/mkostoev10-hue/web3d-kit/releases)

[Changelog](CHANGELOG.md) · [Roadmap](ROADMAP.md) · [Security policy](SECURITY.md) · [Code of conduct](CODE_OF_CONDUCT.md)

Original code, camera artwork and captures are [MIT licensed](LICENSE). Three.js is MIT licensed. GSAP has [separate terms](THIRD_PARTY.md). Review those terms before reusing it in a visual animation builder.
