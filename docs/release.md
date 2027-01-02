# Release and GitHub Pages

## Prepare a release

1. Review the exact public tree and its entire history. Check Git author metadata, nested media and workflows. Exclude private branches and unlicensed assets. Keep the upstream repository private when a new history is needed.
2. Verify [rights and notices](../THIRD_PARTY.md) and a private reporting channel. Enable GitHub private vulnerability reporting when available. Follow [SECURITY.md](../SECURITY.md).
3. In a fresh copy, run `npm ci`, install the Playwright browsers as described in the [README](../README.md), run `npm audit` and `npm run check` on Windows and Linux. Confirm CI on the release commit. Review all seven pages, fallback, mobile interaction, screenshots and links.
4. Confirm that `package.json`, the lockfile and changelog agree. Only after maintainer approval, date the release notes and tag the reviewed commit. Use a source archive that excludes build caches, dependencies, test traces and the Git database.

For a CLI release, [verify the npm archive separately](../packages/create-web3d-kit/PUBLISHING.md). Publishing the site does not publish the CLI.

## Stage the static site

`npm run build` regenerates `dist/` from a file list. Relative URLs support both a project subpath and a custom domain. A local preview has `noindex` until a final address is known.

For production, set `SITE_URL` to the approved HTTPS root of the **site**, including the project path and final slash, before running the build. In PowerShell use `$env:SITE_URL`. In a POSIX shell export `SITE_URL`. The build writes a distinct absolute canonical link for the root, `example/`, `studio/`, `gallery/`, `learn/`, `learn/export/` and `learn/integrations/`. Inspect all seven HTML files, then unset the variable for local builds.

Use `npm run preview` and open `http://127.0.0.1:4173/web3d-starter/`. Check the minimal example from Scene guide. Keep `LICENSE`, `THIRD_PARTY.md` and all vendor headers in the output.

## Deployment boundary

The [checks workflow](../.github/workflows/checks.yml) has read-only repository access. The separate [Publish demo workflow](../.github/workflows/pages.yml) runs on demand from `main`. Pull requests do not deploy.

1. In **Settings → Pages**, choose **GitHub Actions** as the source. Restrict deployments of the `github-pages` environment to `main`.
2. Check that all eight CI jobs passed on the reviewed commit. Chromium, Mobile, Firefox and WebKit each run on Ubuntu and Windows. In **Actions → Publish demo → Run workflow**, select `main`.
3. The build uses the Pages base URL for `SITE_URL` and uploads only `dist/`. The deployment job can publish the Pages artifact.
4. Open the URL in the deployment summary. Verify all seven canonical links, gallery models, Studio export and the link back from the viewer. See [GitHub's workflow guide](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) for configuration details.

## Suggested repository metadata

**Description**

Build interactive 3D product pages from Blender models. Edit eight Three.js scenes in your browser, export a static site or embed the viewer in React, Next.js and Vue.

**Topics**

`threejs` `webgl` `webgl2` `javascript` `gsap` `gltf` `glb` `blender` `pbr` `3d-viewer` `product-configurator` `playwright` `starter-template` `github-pages`
