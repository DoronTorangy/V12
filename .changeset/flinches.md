---
'@v12-engine/client': minor
---

A unit struck in a fight flinches: its `reaction` clip (`GameView.feel`) used to play only for one doing nothing at all, so never in a fight. It now takes the place of what is left of a swing once its blow has landed, far off among the crowd as well, and the next swing takes over from it, blended and on time. `reaction.whole` moves the whole body where it stands, `reaction.every` says how often at most
