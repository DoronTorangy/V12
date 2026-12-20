---
'@v12-engine/render': minor
'@v12-engine/client': patch
'@v12-engine/editor': patch
---

The stats window on the renderer tells the truth: its GPU line is the card's time of a frame (the span of its passes, from their timestamps, averaged over the last second: `FrameStats.gpuMs`), its CPU line the game's phases and the renderer's own parts (`FrameStats.cpu`, `FRAME_PARTS`: culling, the cascades, the uploads, encoding the frame…) in place of Babylon's rows, and it says why the CPU and the GPU need not add up to the frame time. The frame is timed only while the window is open or the quality's offer asks (`Renderer.timePasses`); the card's frame timer is no longer on all the time
