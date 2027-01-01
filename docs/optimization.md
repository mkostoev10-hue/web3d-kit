# Inspect and compact a GLB

Run these commands from the repository root with Node.js 22 or later. The tool reads local files. It installs no codecs and uploads nothing.

```sh
node scripts/glb.mjs inspect models/kino.glb
node scripts/glb.mjs optimize models/kino.glb kino-small.glb
node scripts/glb.mjs inspect kino-small.glb --json
```

Use a **new output filename** each time. The destination directory must already exist. The CLI refuses to overwrite an existing file, including the input. A failed validation exits with a nonzero status before writing. For a machine-readable report, append `--json` to either command. Errors go to standard error.

## Reading the report

| Field                                           | Meaning                                                                                                                                   |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `bytes`                                         | Input file size on disk, before any HTTP compression.                                                                                     |
| `imageBytes`                                    | Sum of stored image lengths. Shared image data can count more than once. Decoded texture memory depends on the dimensions and GPU format. |
| `triangles`, `vertices`                         | Default scene triangle and position counts. Each visible-by-default node referencing a mesh contributes its own copy.                     |
| `primitiveInstances`                            | Rough estimate of draw calls for one pass with every primitive visible. Culling, shadows and material passes can change the result.       |
| `meshes`, `materials`, `textures`, `animations` | Asset-wide object counts, including unused definitions.                                                                                   |
| `hints`                                         | Suggestions for further profiling based on the file size, image share and geometry counts.                                                |
| `outputBytes`, `savedBytes`                     | Output size and actual byte reduction for `optimize`.                                                                                     |

For the included Kino 35 camera, repacking reduced the 1,638,868-byte input to 1,464,176 bytes (10.7% smaller). Both files contain 45,040 triangles in the default scene. The 1,936-byte Blender cube already fits tightly and saves zero bytes.

## What changes

The optimizer compares the binary ranges described by [glTF buffer views](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#buffers-and-buffer-views). It reuses byte-identical ranges, removes unused gaps, aligns each range to four bytes and compacts the JSON. It keeps the accessor indices, geometry, animation data and image bytes intact. Materials, node names and metadata remain in the GLB, so check asset rights and sensitive metadata separately. A candidate must be smaller and pass the [Studio validator](../studio/validate.mjs). If repacking would not save space, the original bytes are copied.

Use an uncompressed, self-contained GLB 2.0 up to 32 MiB with embedded PNG or JPEG textures. Studio also limits geometry complexity and decoded image size. See the [Blender export guide](guide.md) if validation fails. The optimizer rejects integers outside JavaScript's safe range to avoid rounding metadata.

## Rendering during motion

On high-density screens with a coarse primary pointer, Studio, the gallery and the exported viewer cap the drawing buffer at 1.5 device pixels per CSS pixel during a touch orbit, auto-rotation or animated scrolling. At rest the usual cap of 2 returns. Both modes also respect the existing two-million-pixel limit and the GPU texture size limit. This affects the viewer's rendering workload only. It leaves the model, textures, CSS layout and saved camera settings intact.

## Check the result on a device

1. Open each file in Studio and compare the same angle, material and lighting.
2. Compare transferred bytes and load times with an empty cache on the same connection.
3. Rotate the object on a target phone and record the browser, device and frame timing. A smaller download can still take the same time to draw.
4. If textures dominate, export smaller images from Blender. If many objects share one material, try joining stationary parts while keeping animated pieces separate. Recheck the appearance after either change.
