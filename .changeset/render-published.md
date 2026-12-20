---
'@v12-engine/render': minor
---

`@v12-engine/render`, the renderer of our own on Babylon Lite's low-level layer, is a published package: built to `dist` as the others are (a file a module, `.` and `./testing`, their types beside them with WebGPU's types referenced), `@babylonjs/lite` pinned at 1.40.2 and `@webgpu/types` its dependencies. Every name it gives is `@beta` and documented, with an API report of its own (`packages/render/api`). The client and the editor depend on it at their own version, and it is versioned with them
