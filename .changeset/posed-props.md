---
'@v12-engine/client': minor
---

A cinematic's prop can be posed frame by frame: `prop.show(clip, seconds, blend?)` holds a clip of its model at a moment of it (`Animator.show`), so a film that works out its actors from its own clock gets slow motion, a freeze, a clip run backwards and a seek for nothing. `prop.clips` lists what its model has. `cut.prop(model, at, { owner })` draws it in a player's colour, where it used to be nobody's. The prop also says how long a clip is (`prop.seconds(clip)`), its id among the world's things (`prop.id`, for an effect on it) and how much of it shows (`prop.alpha`). `cinematicScene` takes a game made by `createGame` whose view is fetched as the scene is opened, beside a loaded one A clip shown at its end holds its last pose, and one shown at a moment stands there when the prop comes back into view or a hit-stop ends.
