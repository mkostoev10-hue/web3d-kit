# Third-party notices

The [MIT license](LICENSE) covers Web3D Kit's original code, documentation,
demo artwork and captures. Dependencies keep their own licenses. Keep this
file, the project license and the original library headers with the built site.

The three JPEGs in `studio/previews/` were captured from Web3D Kit's
own watch, phone, turntable, speaker and coupe models rendered by Studio.
Custom textures and environment maps are supplied by the editor user.

## Browser dependencies

- **Three.js 0.187.0** (including its example modules) is distributed under
  [MIT](https://github.com/mrdoob/three.js/blob/dev/LICENSE). The exact notice
  from the installed package appears below.
- **GSAP 3.15.1** — Copyright 2026, GreenSock. All rights reserved.
  Webflow's [Standard “No Charge” License](https://gsap.com/community/standard-license/)
  permits website animations, including commercial use. It restricts competing
  visual animation builders, certain reverse engineering and removal or
  alteration of proprietary notices. Read those terms before reusing GSAP.
  The project's MIT grant does not cover GSAP.

## Development tools

The npm lockfile pins these tools and their platform-specific dependencies.
They run during development and testing and stay out of the deployed site.

| Packages                                                | Version | License                                                                 |
| ------------------------------------------------------- | ------- | ----------------------------------------------------------------------- |
| `@biomejs/biome` and optional `@biomejs/cli-*` binaries | 2.6.11  | [MIT or Apache-2.0](https://github.com/biomejs/biome#license)           |
| `@playwright/test`, `playwright`, `playwright-core`     | 1.66.1  | [Apache-2.0](https://github.com/microsoft/playwright/blob/main/LICENSE) |

Playwright downloads browser binaries separately under their respective terms.
Keep those binaries out of release archives.

## Art and assets

- The demo geometry and materials are original to this project. Screenshots and
  recordings show the running demo. The site uses system fonts and ships no font files.
- `fixtures/cube.glb` is a basic Blender cube exported with Khronos glTF Blender
  I/O 5.2.42. The test fixture contains one mesh and one material, with no
  images or external buffers. [Blender's GPL](https://docs.blender.org/manual/en/5.2/getting_started/about/license.html)
  applies to the application itself.
- `scripts/rotor.mjs` generates `fixtures/rotor.glb`, an original kinetic
  sculpture for Web3D Kit. The model, its Orbit and Pulse animation clips
  and the Rotor previews in `docs/media/` use the project [MIT license](LICENSE).
- `assets.json` lists optional Poly Haven resources by URL. Their downloadable
  models, textures and HDRIs are [CC0](https://polyhaven.com/license). This
  dedication excludes site previews, logos and page text. The catalogue
  contains no copies of those assets.

## Studio exports

The eight model files and previews under `models/templates/` were created for
Web3D Kit with the included `scripts/design-a.mjs` and `scripts/design-b.mjs`
generators and their supporting modules. The original geometry, generated
textures and screenshots use the project MIT license. No brand affiliation or
endorsement is implied.

Studio uses [fflate 0.8.3](https://github.com/101arrowz/fflate/blob/v0.8.3/LICENSE)
from the Three.js examples to create ZIP archives. Copyright (c) 2026 Arjun Barrett.
The MIT permission and disclaimer below apply to fflate as well as Three.js.
Studio, the gallery and the exported site do not use GSAP. Assets you import
retain their own rights. Include their original notices before distribution.

## Earcut

Three.js includes [Earcut 3.0.2](https://github.com/mapbox/earcut/blob/v3.0.2/LICENSE) in `three.core.js`, shipped with the demo and Studio exports.

```text
ISC License

Copyright (c) 2024, Mapbox

Permission to use, copy, modify, and/or distribute this software for any purpose
with or without fee is hereby granted, provided that the above copyright notice
and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND
FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS
OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER
TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF
THIS SOFTWARE.
```

## Three.js and fflate licenses

```text
The MIT License

Copyright © 2010-2026 three.js authors
Copyright (c) 2026 Arjun Barrett (fflate)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```
