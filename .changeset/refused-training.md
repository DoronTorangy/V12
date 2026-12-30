---
'@v12-engine/engine': patch
---

The computer player stops asking for what the game keeps refusing to train by a rule of its own (a second hero only with the next tier of the hall): after three refusals in a row it leaves the type alone for a quarter of a minute (`ProductionPlan.refused`), and a hero refused is not saved up for. Before, it asked every think and held the price of the hero for ever

The melee brain's heroes take a function for how many it wants (`MeleeHeroesOptions.most`)
