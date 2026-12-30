---
'@v12-engine/client': minor
'@v12-engine/editor': minor
---

Units are seen among trees in any number. The `cutout` style of `GameView.world.seeThrough` cuts round 120 units at once instead of 16 (`SEE_THROUGH_SLOTS`), with softer rims and no dots. New: `near` leaves out what stands close to the camera, `pointer` cuts a hole under the pointer, `silhouettes` draws a unit that is still hidden as a shape in its owner's colour, where what hides it is bigger than the unit: not a tuft of reeds or a fence (`OutlineLook.style: 'behind'` draws one round anything). A click goes through what is seen through to the unit behind it. The editor's See through fold has all three

A map's look a cinematic's script sets after the player skipped it (`cut.env`) is no longer kept for the rest of the game
