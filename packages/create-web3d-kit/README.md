# create-web3d-kit

Create an editable Three.js product site in one new folder. Start with a [gallery model](https://mkostoev10-hue.github.io/web3d-kit/gallery/) or import a self-contained GLB into [Studio](https://mkostoev10-hue.github.io/web3d-kit/studio/). The starter includes the Kino 35 demo, a minimal Blender viewer, GLB tools, browser tests and license notices.

## Create a site

Try [three models in Studio](https://mkostoev10-hue.github.io/web3d-kit/studio/?scene=stereo) or change [the finish of a coupe](https://mkostoev10-hue.github.io/web3d-kit/studio/?scene=lacquer). Use **Save HTML** for an offline preview or **Download site** for a folder you can host.

Use Node.js 22 or newer. From the root of a [Web3D Kit source checkout or archive](https://github.com/mkostoev10-hue/web3d-kit), create a sibling directory.

```sh
node packages/create-web3d-kit/cli.mjs ../my-scene
cd ../my-scene
npm ci --ignore-scripts
npm run dev
```

Alternatively, download the generator from the [2.0.0 release](https://github.com/mkostoev10-hue/web3d-kit/releases/tag/v2.0.0) and run these commands in an empty directory.

```sh
tar -xzf create-web3d-kit-2.0.0.tgz
node package/cli.mjs my-scene
cd my-scene
npm ci --ignore-scripts
npm run dev
```

Open [local Studio](http://127.0.0.1:4173/web3d-starter/studio/). The CLI has no runtime dependencies. Once you have the CLI or source archive, creating the files works offline without Git. Installing project dependencies requires registry access or a populated npm cache. Run `npm ci --offline --ignore-scripts` if all required packages are cached.

The optional folder argument defaults to `my-web3d-site`. Choose an existing parent and a new folder with a short, lowercase name such as `product-3d`. Existing folders and files are never overwritten. The CLI reads only the files listed in `template.mjs`. It skips repository administration files, other integrations and installed dependencies. It never runs npm, initializes Git or publishes a site.

## License and releases

The CLI, original starter code and demo models use the [MIT license](https://github.com/mkostoev10-hue/web3d-kit/blob/main/LICENSE). Retain `LICENSE`, `THIRD_PARTY.md` and library headers. Dependencies keep their own licenses. The camera demo uses [GSAP](https://gsap.com/community/standard-license/), which restricts use in competing visual animation builders. Your imported assets retain their own rights.

Maintainers can [pack and verify the CLI locally](https://github.com/mkostoev10-hue/web3d-kit/blob/main/packages/create-web3d-kit/PUBLISHING.md) before a release.
