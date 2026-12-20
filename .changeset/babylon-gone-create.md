---
'@v12-engine/create': major
---

The starters draw with the renderer of our own alone, and a project made by `npm create @v12-engine` installs no Babylon.js: `@babylonjs/core`, `gui`, `loaders` and `@babylonjs/havok` are gone from the template's dependencies, the `?lite` switch of the page (`src/lite.ts`) is gone, and `?lite`, `--lite` (the desktop shell) are accepted and change nothing. The examples starter's examples that taught Babylon's own API (its GUI, node materials, a mesh drawn by hand, GLSL passes) are gone, the rest drawn on the renderer; the campaign starter's waves lane and panel draw with lines (`at.lines.circle`, `panel.draw((lines) => …)`).

**Migrating a project made before**: remove `@babylonjs/*` from its `package.json` (but `@babylonjs/lite`, which `@v12-engine/render` brings), delete `src/lite.ts` and its import, and move what the game draws by itself onto the renderer's kit (`LiteRendererFactory`, `kit.draw`; `@v12-engine/client`'s changeset says what each Babylon name became)
