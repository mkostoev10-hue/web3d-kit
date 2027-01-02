# Release create-web3d-kit

## Verify a local tarball

Start from the reviewed release commit in a fresh Git checkout. Run the [repository checks](../../docs/release.md) first. Confirm `git status --short` is empty and review `template.mjs`. Only the CLI package is intended for npm. The repository root and generated sites are private npm projects.

From the repository root, use Node.js 22 or newer with npm and tar.

```sh
cd packages/create-web3d-kit
npm pack --offline --json --pack-destination ./dist
tar -tf dist/create-web3d-kit-2.0.0.tgz
tar -xzf dist/create-web3d-kit-2.0.0.tgz -C dist
node dist/package/cli.mjs --version
node dist/package/cli.mjs ../../../check-scene
```

Keep lifecycle scripts enabled for `npm pack`. The `prepack` step reads the allowlisted Git index blobs, rejects unstaged template edits, checks the versions and MIT notices, and builds `dist/snapshot.json`. Skipping it can produce an incomplete or stale package. Keep generated archives out of Git and the public site.

Save the `integrity` value from the pack output. Expect version `2.0.0` and exactly seven files under `package/` — `LICENSE`, `README.md`, `STARTER.md`, `cli.mjs`, `template.mjs`, `package.json` and `dist/snapshot.json`. Inspect the generated project for unexpected files, missing models, private data and third-party notices. Test it in a separate terminal from its own folder, with the Playwright browsers available.

```sh
npm ci --ignore-scripts
npm run check
```

## Owner publication

GitHub releases include the verified tarball. Publishing to npm requires a separate decision by the owner.

Check the [public registry](https://registry.npmjs.org/create-web3d-kit) immediately before release. A 404 does not reserve the name. If someone else owns it, stop and choose an approved name. Confirm the [npm account and 2FA requirements](https://docs.npmjs.com/creating-and-publishing-unscoped-public-packages/) and sign in privately. Never put credentials in the project.

Only after owner approval, run these commands from `packages/create-web3d-kit` to publish the exact tarball you tested and verify its metadata. A published name and version cannot be reused.

```sh
npm publish ./dist/create-web3d-kit-2.0.0.tgz --access public --registry=https://registry.npmjs.org/
npm view create-web3d-kit@2.0.0 version bin dist.integrity --registry=https://registry.npmjs.org/
```

Confirm `dist.integrity` matches the saved value. Test `npm create web3d-kit@2.0.0 my-scene` in an empty directory before announcing the registry command.
