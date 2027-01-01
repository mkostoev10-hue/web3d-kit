# Embed a Web3D Studio export with Vue 3

Use an iframe to put a product preview in an existing Vue 3 + Vite app. The exported viewer owns its Three.js dependencies, so there's no need to import Three.js into the parent app.

1. Follow the [Studio export guide](../../docs/studio.md#first-export) with a model you have permission to display.
2. Extract the entire downloaded site into your Vue app's `public/product/` folder. Keep the directory structure, model, and license notices intact. Check that `public/product/index.html`, `model.glb`, `settings.json`, `player.mjs` and `vendor/` are present.
3. Save the component below as `src/ProductViewer.vue` and render `<ProductViewer />` from your page. Give the frame a title that describes your actual model.

```vue
<script setup>
const productUrl = `${import.meta.env.BASE_URL}product/index.html`
</script>

<template>
  <section>
    <h2>Product preview</h2>
    <iframe
      :src="productUrl"
      title="Interactive 3D product preview"
      class="product-viewer"
    ></iframe>
    <p><a :href="productUrl">Open standalone</a></p>
  </section>
</template>

<style scoped>
.product-viewer {
  display: block;
  width: 100%;
  height: 70dvh;
  min-height: 22rem;
  border: 0;
}
</style>
```

Vite copies `public/` unchanged into the production build. Its `BASE_URL` includes your configured base path, so both links work at the site root or below a subpath, such as `/shop/product/index.html`. Keep the explicit HTML filename for hosts that do not resolve directory indexes.

## Check the production build

With your existing app's Vite dependencies installed, run:

```sh
npm run build -- --base /
npm run preview -- --base /
```

Open the URL printed by Vite. Check the model in the iframe, move focus to its canvas and rotate using the arrow keys. Confirm **Open standalone** opens the same viewer. In the browser's Network panel, check that the model and JavaScript modules load successfully. Try a narrow viewport too.

Stop the preview server, then repeat with a nested base:

```sh
npm run build -- --base /shop/
npm run preview -- --base /shop/
```

Open the printed `/shop/` URL. Both the frame and standalone link should point to `/shop/product/index.html`. Serve exports over HTTP or HTTPS, not `file://`.

**Trust boundary.** Only serve exports you created and reviewed. A same-origin iframe can access the parent origin, so it does not make untrusted HTML safe. Keep URLs under application control, and include a text description of the product outside the viewer for anyone who cannot use WebGL.
