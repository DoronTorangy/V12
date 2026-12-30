---
'@v12-engine/engine': minor
---

A computer's army no longer jams in its own base. Buildings are set down with a lane two cells wide on every side and past every corner, one cell only where there is no other room. The build plan remembers the spots its builders are on their way to (`BuildPlan.promised()`, `PromisedSite`, kept in `BuildPlanMemory.promised`): no two builders are sent to one spot, and two wants that need the same building no longer send for it twice in one think.
