---
'@v12-engine/client': minor
---

The sheet of one unit uses its room better. Its face is a third larger, and a hero's level stands on its corner in the ring of its experience, which is no bar any more. The health bar is twice as high (`Bar` has a size `xl`), the others half as high again. Stats are icons with their number beside them, named and explained in their tooltip: `StatGrid` has `icons` in the place of `stacked`, a `StatRow` may name its `glyph`, and every stat has one by its key (`registerGlyph('armor', ...)`). What is on a unit is a row of icons over the frame, and the well at the end is a place for each thing it can carry. A group shows the face of its first in a game of pictures too.

In a game of pictures (`GameView.hud.portraits: 'picture'`) a type with no picture is shown live. A portrait of a type or a model may say the `color` of its team parts (`PortraitSpec.color`), `zoom` keeps the head where it is in the box, and a figure that sits or stoops is framed as it sits, not as it stands at rest. A `Ring` leaves its face the room its `thickness` leaves.

With a hero selected, the keys of its item slots go to the control groups where the game has no items, or the hero no such slot.
