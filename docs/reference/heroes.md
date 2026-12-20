<!-- Made by scripts/docsReference.mjs from the engine’s data: do not edit, run `node scripts/docsReference.mjs` -->

# The eight heroes

The melee starter’s heroes (`packages/create/starters/melee/src/melee/heroes.ts`, what `npm create @v12-engine` gives a melee game): four of the Kingdom and four of the Restless, each with callings, an innate it has from level 1, three abilities and an ultimate, and two of the engine’s hero spells. Their abilities name heroes, creeps, buildings, allies and kills, never lanes or towers, so each holds in a game of bases, a campaign and one of lanes ([Heroes](/heroes), [Innates](/heroes/innates)).

| Hero | Side | Callings | Innate | Abilities | Ultimate | Spells |
| --- | --- | --- | --- | --- | --- | --- |
| **Oathbreaker** `'oathbreaker'` | Kingdom | Vanguard 3, Keeper 1 | Bulwark | Oath Charge, Shieldwall, Iron Resolve | Last Stand | Flash, Waystone |
| **Dawn Priest** `'dawnPriest'` | Kingdom | Keeper 3, Arcanist 1 | Mercy’s Echo | Holy Light, Cleansing Flame, Dawnlight Aura | Sanctuary | Second Wind, Purify |
| **Stormcaller** `'stormcaller'` | Kingdom | Arcanist 3, Binder 2 | Static Charge | Tornado, Chain Lightning, Gale Ward | Eye of the Storm | Flash, Purify |
| **Gale Hunter** `'galeHunter'` | Kingdom | Ranger 3, Roamer 1 | Steady Aim | Piercing Bolt, Tumble, Huntsman | Arrowstorm | Flash, Barrier |
| **Gravelord** `'gravelord'` | Restless | Reaver 3, Vanguard 1, Keeper 1 | Blood Tithe | Grave Lash, Siphon, Deathless Aura | Army of the Grave | Phantom Stride, Brand |
| **Rime Witch** `'rimeWitch'` | Restless | Binder 3, Arcanist 2 | Shatter | Rime Bolt, Grasping Ice, Hoarfrost | Whiteout | Flash, Barrier |
| **Duskblade** `'duskblade'` | Restless | Stalker 3, Roamer 2 | Shadow Step | Dusk Mark, Fade, Twin Fangs | Eclipse | Flash, Brand |
| **Bone Reaver** `'boneReaver'` | Restless | Roamer 3, Reaver 2 | Harvest | Bone Cleaver, Gorge, Carrion Hunger | Bone Pit | Reap, Phantom Stride |

## Oathbreaker

Vanguard 3 and Keeper 1. 660 health, 1.3 health regen, 280 mana, 1.6 mana regen, 54 attack damage, 0.625 attack speed, 0.6 attack range, 42 armor, 32 magic resist, 4.25 move speed.

**Innate: Bulwark.** Takes a fifth of the damage allied heroes near him take, before their armor

| Key | Ability | What it does | Mana | Cooldown |
| --- | --- | --- | --- | --- |
| Q | **Oath Charge** | Charges to a spot: enemies around where he lands take 60, 100 or 140 (+50% attack damage) and are made to attack him for 1.25 to 1.75 seconds | 80 | 14/12/10 s |
| W | **Shieldwall** | He and the allies around him get a shield of 80, 140 or 200 (+40% ability power) for 4 seconds | 90 | 16 s |
| passive | **Iron Resolve** | Whoever strikes him from up close takes 12, 22 or 32 magic damage back | — | — |
| R | **Last Stand** (ultimate) | Enemies around him are made to attack him for 2 seconds, and for 6 seconds allies who stay near him take 30% less damage | 150 | 100 s |
| D/F | Flash (hero spell) | At once a short way towards the pointer, through whatever is in between | — | 300 s |
| D/F | Waystone (hero spell) | After 4 seconds standing still, the hero is beside an allied building or unit that is not a hero, however far. A stun, a silence, another order or the death of the one it goes to breaks it off | — | 300 s |

## Dawn Priest

Keeper 3 and Arcanist 1. 560 health, 1.1 health regen, 480 mana, 1.9 mana regen, 46 attack damage, 0.65 attack speed, 6.5 attack range, 22 armor, 32 magic resist, 4.1 move speed.

**Innate: Mercy’s Echo.** Healing she gives past full health becomes a shield on whoever she healed: 40% of it, up to all of it as she grows, at most a quarter of their health (grows at hero levels 1, 4, 7, 10)

| Key | Ability | What it does | Mana | Cooldown |
| --- | --- | --- | --- | --- |
| Q | **Holy Light** | Heals an ally for 200, 350 or 500 (+80% ability power) | 65 | 5 s |
| W | **Cleansing Flame** | A flame in an area: allies in it are freed of what holds them and healed 60, 100 or 140, enemies burn for as much (+50% ability power) | 90 | 10 s |
| passive | **Dawnlight Aura** | Allies near her heal 1, 2 or 3 a second, and healing they get is 10, 15 or 20% stronger | — | — |
| R | **Sanctuary** (ultimate) | Heals an ally 200 (+60% ability power) and for 6 seconds a blow that would kill it leaves it at 30% health and untouchable for 2 seconds | 150 | 110 s |
| D/F | Second Wind (hero spell) | The hero and allied heroes nearby regain 80 to 318 health, more with every level, and run 30% faster for a second | — | 240 s |
| D/F | Purify (hero spell) | Takes off what holds the hero (stuns, roots, silences, slows), and what comes in the next 3 seconds is cut short | — | 210 s |

## Stormcaller

Arcanist 3 and Binder 2. 570 health, 1.1 health regen, 400 mana, 2.1 mana regen, 52 attack damage, 0.625 attack speed, 6.9 attack range, 26 armor, 30 magic resist, 4.1 move speed.

**Innate: Static Charge.** Every fourth spell costs no mana, and lightning leaps from it to one more enemy for 40 (+10 a level)

| Key | Ability | What it does | Mana | Cooldown |
| --- | --- | --- | --- | --- |
| Q | **Tornado** | Whips up a tornado that sets off in a line. Enemies it passes, on the ground and in the air, take 60, 85 or 110 (+35% ability power) and are thrown up for 1 second | 60/70/80 | 12/11/10 s |
| W | **Chain Lightning** | Lightning strikes an enemy for 90, 130 or 170 (+50% ability power), then leaps to two more near it, a quarter less each time | 90 | 9 s |
| passive | **Gale Ward** | Enemies his abilities hurt are slowed 20, 30 or 40% for 1.5 seconds | — | — |
| R | **Eye of the Storm** (ultimate) | A storm over an area for 5 seconds: enemies in it are slowed 35% and take 40 a second (+16% ability power), and whoever crosses its edge is thrown up and takes 60 | 175 | 100 s |
| D/F | Flash (hero spell) | At once a short way towards the pointer, through whatever is in between | — | 300 s |
| D/F | Purify (hero spell) | Takes off what holds the hero (stuns, roots, silences, slows), and what comes in the next 3 seconds is cut short | — | 210 s |

## Gale Hunter

Ranger 3 and Roamer 1. 540 health, 1 health regen, 300 mana, 1.4 mana regen, 56 attack damage, 0.7 attack speed, 7.5 attack range, 24 armor, 28 magic resist, 4.3 move speed.

**Innate: Steady Aim.** Each half second standing still adds 0.5 range and 6% critical chance, four times at most; moving loses all of it

| Key | Ability | What it does | Mana | Cooldown |
| --- | --- | --- | --- | --- |
| Q | **Piercing Bolt** | A bolt that flies far in a line, through everyone in its way: 80, 130 or 180 (+80% attack damage) to each | 70 | 10/9/8 s |
| W | **Tumble** | Rolls a short way, and the next attack within 4 seconds deals 40, 70 or 100 more | 40 | 9/8/7 s |
| passive | **Huntsman** | Attacks on creeps and anything that is not a hero deal 15, 25 or 35 more | — | — |
| R | **Arrowstorm** (ultimate) | Arrows fall over an area for 4 seconds: enemies in it are pinned, 50% slower, and take 48 a second (+20% attack damage) | 150 | 90 s |
| D/F | Flash (hero spell) | At once a short way towards the pointer, through whatever is in between | — | 300 s |
| D/F | Barrier (hero spell) | A shield for 2.5 seconds that takes 120 to 480 damage, more with every level | — | 180 s |

## Gravelord

Reaver 3, Vanguard 1 and Keeper 1. 700 health, 1.6 health regen, 54 attack damage, 0.65 attack speed, 0.6 attack range, 38 armor, 32 magic resist, 4.4 move speed.

**Innate: Blood Tithe.** He has no mana: his abilities cost health instead, and 8 to 14% of the damage he deals heals him (grows at hero levels 1, 4, 7, 10)

| Key | Ability | What it does | Mana | Cooldown |
| --- | --- | --- | --- | --- |
| Q | **Grave Lash** | Lashes an enemy for 90, 150 or 210 (+60% ability power) and slows it 30% for 1.5 seconds | 60 | 7 s |
| W | **Siphon** | For 3 seconds, drains an enemy of 40, 60 or 80 a second (+20% ability power) and heals as much. Broken off as it gets away | 70 | 14 s |
| passive | **Deathless Aura** | Allies near him move 10, 15 or 20% faster and heal 1, 2 or 3 a second | — | — |
| R | **Army of the Grave** (ultimate) | Six of the dead around him rise as skeletons for 40 seconds, and the attacks of his allies near heal them for 8 seconds | 150 | 120 s |
| D/F | Phantom Stride (hero spell) | For 10 seconds the hero walks through units and moves up to 45% faster, less as it wears off. Walls and buildings still stop it | — | 210 s |
| D/F | Brand (hero spell) | Sets an enemy alight for 5 seconds: 14 to 50 true damage a second, more with every level of the hero, 40% less healing for it, and it is seen wherever it runs | — | 180 s |

## Rime Witch

Binder 3 and Arcanist 2. 550 health, 0.9 health regen, 420 mana, 2 mana regen, 44 attack damage, 0.6 attack speed, 6.5 attack range, 24 armor, 30 magic resist, 4.1 move speed.

**Innate: Shatter.** An enemy she holds (frozen, rooted) takes 25 to 35% more from the next blow of an ally of hers, which ends the hold (grows at hero levels 1, 5, 9)

| Key | Ability | What it does | Mana | Cooldown |
| --- | --- | --- | --- | --- |
| Q | **Rime Bolt** | Hits an enemy for 80, 130 or 180 (+60% ability power) and freezes it for 1, 1.25 or 1.5 seconds | 80 | 8 s |
| W | **Grasping Ice** | Ice bursts from the ground in an area: enemies there take 70, 110 or 150 (+50% ability power) and are held where they stand for 1.5 to 2 seconds | 90 | 12 s |
| passive | **Hoarfrost** | Her attacks slow 20, 25 or 30% for 1.5 seconds | — | — |
| R | **Whiteout** (ultimate) | A blizzard over an area for 5 seconds: enemies in it are slowed 30% and take 32 a second (+12% ability power), and one that stays 2 seconds is frozen for 1.5 | 175 | 100 s |
| D/F | Flash (hero spell) | At once a short way towards the pointer, through whatever is in between | — | 300 s |
| D/F | Barrier (hero spell) | A shield for 2.5 seconds that takes 120 to 480 damage, more with every level | — | 180 s |

## Duskblade

Stalker 3 and Roamer 2. 560 health, 1.1 health regen, 300 mana, 1.5 mana regen, 50 attack damage, 0.8 attack speed, 0.6 attack range, 30 armor, 28 magic resist, 4.5 move speed.

**Innate: Shadow Step.** Three seconds out of a fight (neither hurting nor hurt) hide her in the shadows, seen only from up close: her first strike from them deals 75 to 125% more and silences for 1.5 seconds (grows at hero levels 1, 5, 9)

| Key | Ability | What it does | Mana | Cooldown |
| --- | --- | --- | --- | --- |
| Q | **Dusk Mark** | Cuts an enemy for 60, 100 or 140 (+50% attack damage) and marks it for 4 seconds: it takes 10 to 20% more from everyone, is seen wherever it goes, and the mark bursts for 60, 100 or 140 at its end | 70 | 10 s |
| W | **Fade** | For 2 seconds she walks through units, 40% faster, seen only from up close. Attacking ends it | 60 | 16/14/12 s |
| passive | **Twin Fangs** | Every third attack strikes again for 20, 35 or 50 (+50% attack damage) | — | — |
| R | **Eclipse** (ultimate) | Steps to an enemy and cuts it off for 3 seconds: it cannot use its abilities, cannot be healed, and is seen wherever it goes | 120 | 90 s |
| D/F | Flash (hero spell) | At once a short way towards the pointer, through whatever is in between | — | 300 s |
| D/F | Brand (hero spell) | Sets an enemy alight for 5 seconds: 14 to 50 true damage a second, more with every level of the hero, 40% less healing for it, and it is seen wherever it runs | — | 180 s |

## Bone Reaver

Roamer 3 and Reaver 2. 640 health, 1.4 health regen, 260 mana, 1.5 mana regen, 55 attack damage, 0.65 attack speed, 0.6 attack range, 36 armor, 30 magic resist, 4.35 move speed.

**Innate: Harvest.** Every kill adds 6 health and 1 attack damage for good, a hero's 5 times as much, up to 50; he loses half of it when he dies

| Key | Ability | What it does | Mana | Cooldown |
| --- | --- | --- | --- | --- |
| Q | **Bone Cleaver** | Cleaves all around him for 60, 100 or 140 (+80% attack damage), twice as much to creeps and anything that is not a hero | 70 | 8/7/6 s |
| W | **Gorge** | Tears into a creep or another unit that is not a hero for 250, 400 or 550 true damage, and heals 60, 100 or 140 | 90 | 16/14/12 s |
| passive | **Carrion Hunger** | His blows strike the enemies around his target too, for 30, 45 or 60% of their damage | — | — |
| R | **Bone Pit** (ultimate) | A ring of bones for 4 seconds: whoever crosses it is stunned for 1 second, and allies inside attack 30% faster and heal by their attacks | 150 | 100 s |
| D/F | Reap (hero spell) | Deals 390 to 750 true damage to a creep, minion or other unit that is not a hero, more with every level, and heals the hero 10% of its health | — | 90 s |
| D/F | Phantom Stride (hero spell) | For 10 seconds the hero walks through units and moves up to 45% faster, less as it wears off. Walls and buildings still stop it | — | 210 s |
