<!-- Made by scripts/docsReference.mjs from the engine’s data: do not edit, run `node scripts/docsReference.mjs` -->

# The hero spells

The engine’s 9 hero spells (`defaultHeroSpells`, as a set `defaultHeroSpellSet`): what a hero has from the start besides what it learns, two of them a hero (`HeroDef.spells`, keys D and F), for no point and no mana, on a long cooldown nothing shortens. Every one is tagged `'heroSpell'`. How a game takes them, some of them, changes them or gives its own: [Hero spells](/heroes/spells).

| Spell | Aimed at | Cooldown | What it does | Puts on | Tags |
| --- | --- | --- | --- | --- | --- |
| **Flash** `'flash'` | direction | 300 s | At once a short way towards the pointer, through whatever is in between | — | movement |
| **Second Wind** `'secondWind'` | none | 240 s | The hero and allied heroes nearby regain 80 to 318 health, more with every level, and run 30% faster for a second | `'healHaste'` | heal |
| **Barrier** `'barrier'` | none | 180 s | A shield for 2.5 seconds that takes 120 to 480 damage, more with every level | `'barrier'` | shield |
| **Brand** `'brand'` | unit | 180 s | Sets an enemy alight for 5 seconds: 14 to 50 true damage a second, more with every level of the hero, 40% less healing for it, and it is seen wherever it runs | `'brand'` | damage, anti-heal |
| **Wither** `'wither'` | unit | 210 s | For 3 seconds an enemy moves 30% slower and deals 35% less damage, with its attacks and its abilities alike | `'withered'` | slow, weaken |
| **Phantom Stride** `'phantomStride'` | none | 210 s | For 10 seconds the hero walks through units and moves up to 45% faster, less as it wears off. Walls and buildings still stop it | `'phantomStride'` | movement |
| **Purify** `'purify'` | none | 210 s | Takes off what holds the hero (stuns, roots, silences, slows), and what comes in the next 3 seconds is cut short | `'purified'` | cleanse |
| **Waystone** `'waystone'` | unit | 300 s | After 4 seconds standing still, the hero is beside an allied building or unit that is not a hero, however far. A stun, a silence, another order or the death of the one it goes to breaks it off | — | movement |
| **Reap** `'reap'` | unit | 90 s | Deals 390 to 750 true damage to a creep, minion or other unit that is not a hero, more with every level, and heals the hero 10% of its health | — | damage, jungle |

## Their buffs

`defaultHeroSpellBuffs`, listed with the game’s buffs as the set is taken.

| Buff | Lasts | Harmful | What it does | Stats |
| --- | --- | --- | --- | --- |
| **Second Wind** `'healHaste'` | 1 s |  | Moves 30% faster | +30% move speed |
| **Barrier** `'barrier'` | 2.5 s |  | A shield takes the damage | — |
| **Brand** `'brand'` | 5 s | yes | Burns: true damage every second, 40% less healing, and seen by whoever branded it | -40% healing taken |
| **Withered** `'withered'` | 3 s | yes | Moves 30% slower and deals 35% less damage | -35% damage dealt, -30% move speed |
| **Phantom Stride** `'phantomStride'` | 10 s |  | Walks through units, and moves up to 45% faster, less as it wears off | — |
| **Purified** `'purified'` | 3 s |  | Stuns, slows and the like are cut short (tenacity, in a game with the hero stats pack) | — |
