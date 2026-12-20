---
'@v12-engine/client': patch
---

The temporal anti-aliasing draws its blend straight into what the picture reads after it: Babylon's copy of the whole screen after the blend (`TAAPass`) is taken off the camera where the pass after it makes its input as the blend's target is made (the picture's own pipeline does), and put back where it does not. The blend's 3x3 clip reads its centre once and puts its neighbours in YCoCg more cheaply, to the same bits. The same pixels; one full-screen pass less a frame
