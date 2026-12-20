---
'@v12-engine/create': patch
---

The desktop layer's shell takes `--unsafe-gpu` (`npm run app -- --unsafe-gpu`, or `V12_UNSAFE_GPU=1`): the browser's GPU guards off, to measure what they cost. WebGPU's validation of each call and the bounds checks in shaders are off (Dawn's `skip_validation`, `disable_robustness`), its unsafe APIs on (timestamp queries at full precision), the frame rate unlimited and vsync off. Off unless asked; never for a player
