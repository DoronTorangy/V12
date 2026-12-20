---
'@v12-engine/client': patch
---

A quality knob a game leaves out of its settings (`hud.settings.hide: ['debris']`, as the quality's page shows) no longer breaks the quality: `client.quality.get()` threw (`There is no setting "debris"`), a preset chosen stopped at that knob, and every other knob the player changed failed to say which preset it now is. The quality now leaves such a knob alone: presets do not set it, `get()` says the preset's value for it, and the preset is told from the knobs that are left
