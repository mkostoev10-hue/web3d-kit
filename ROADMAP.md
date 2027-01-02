# Roadmap

These are proposed improvements. There are no promised dates.

## Testing the Studio 2.0 preview

Try [the local scene guide](docs/studio.md#build-a-scene). The preview includes multiple objects, per-part finishes, camera tours, local draft recovery and exports with an optional poster. Keep a 1.7 project as a backup when testing format 2.

- Compare the same exported scene in Chromium, Firefox and WebKit, on Windows and on Linux.
- Test orbit, draft recovery and exported sites on identified Android and iOS devices. Document startup, peak memory and frame times separately from emulation.
- Check a contributor-supplied model and record which glTF extensions can be safely merged. Share only assets you have permission to redistribute.

## Later

- Compare download size, startup and visual fidelity of optimized models, including the cost of decoders.
- Document mounting and cleaning up a viewer on route changes in client-side applications.

Propose a change with a concrete use case and a way to verify it. See [CONTRIBUTING.md](CONTRIBUTING.md).
