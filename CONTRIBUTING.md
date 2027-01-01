# Contributing to Web3D Kit

A good first contribution is a small example, a reproducible browser bug or a clearer export step. Read the [code of conduct](CODE_OF_CONDUCT.md). For security issues, use [private reporting](SECURITY.md).

1. Look for an existing issue. For large changes, describe the use case and tradeoffs first.
2. Create a branch from the default branch. Run the [setup and browser checks](README.md#build-and-test) before editing. Use `npm ci` and keep the lockfile in sync.
3. Keep one change per pull request. Add a regression test for a bug. For visual changes, compare wide and narrow layouts, keyboard and touch input, reduced motion, fallback and browser console output.
4. Run `npm run check` and `npm audit`. If a host lacks WebGL 2, report the limitation and any failing tests. Include OS, browser and reproduction steps. Distinguish device tests from emulation.
5. Review `git diff --cached` and untracked files. Exclude environment files, private paths, profiles, browser traces, dependency folders and large authoring files. Record asset rights in [THIRD_PARTY.md](THIRD_PARTY.md). See the [asset checklist](docs/guide.md#asset-checklist).

`npm run dev` builds once and serves locally. Rebuild after edits. To apply Biome formatting, use `npx biome format --write` followed by the files you edited. An optional local hook runs the same checks before a push. Enable it in your own clone with `git config core.hooksPath .githooks`.

Submit only material you may share under the [project license](LICENSE). Identify any separately licensed work explicitly.
