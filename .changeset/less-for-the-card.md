---
'@v12-engine/render': patch
'@v12-engine/client': minor
---

Less work for the graphics card and the page, the picture as it was:

- The shapes of units hidden behind things: a batch left the pass of outlines when its last unit did, but its draw went on. And only who may stand before a hidden unit is drawn with it, not everyone around it.
- `world.wither` costs nothing while no land is dead: every pixel of ground, grass, scenery and units looked for it. An area of mist out of view is not worked out for each pixel either.
- `Batch.glow` with the colour it has sends nothing, nor does the velocity's layer for what stands where it stood.
- `DetailLook.closer`: false leaves a selected or hovered thing at the level its distance gives it.
- `loadBeside()` and `loadTurn()`: a game put up out of sight loads between the frames of the one looked at, not in the way of them. A picture painted on a canvas goes to the card without being read back.
- The copies of many batches are kept in one buffer on the card, and what changed of them in a frame is sent by a few writes. Draws of `order: 'last'` are in the view's own pass, after the rest: `view, last` is no longer a pass of its own.
- `Renderer.covers`, and `GameView.hud.covers` for a game: where an opaque part of the HUD lies over the view, nothing is drawn, lit or blended.
- The HUD of a large group: its tiles are drawn anew only where something on them changed, their bars are plain elements, and the HUD is brought up to date in a frame the rules do not go on in. A frame no longer asks the page for the canvas's size, which had it all laid out again.
- For a game's stylesheet: `data-hud-selection` (`none`, `one`, `many`) on the HUD and `data-menu-open` on the client's element while the pause menu is open. Asked with `:has()` from so high up, every line that comes has the whole page styled again.
