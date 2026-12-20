# Innates

An innate is an ability a hero has from level 1, for no point, that grows with it: `HeroDef.innate`. Most often a passive (an aura, a trigger, a buff kept on the hero); sometimes one it casts. An innate should change how the hero is played, not only its numbers: Oathbreaker plays where his allies are, Gale Hunter chooses between planting and moving.

## Quick start

```ts no-check
// the hero
hero: { innate: 'bulwark', learns: ['oathCharge', 'shieldwall', 'ironResolve', 'lastStand'], ... }

// the innate: a passive ability
{
	id: 'bulwark',
	name: 'Bulwark',
	description: 'Takes a fifth of the damage allied heroes near him take, before their armor',
	target: 'passive',
	maxLevel: 1,
	effects: [{ type: 'aura', buff: 'bulwarkWard', radius: 8, only: 'heroes' }]
}
```

The aura keeps a ward buff on allied heroes near; a `beforeDamage` hook of the game reads the ward and moves a fifth of the damage to the Oathbreaker ([the melee starter's hooks](https://github.com/DoronTorangy/V12/blob/main/packages/create/starters/melee/src/melee/heroes.ts)).

## Common tasks

### Let it grow with the hero

The innate's level is the hero's, up to the ability's own `maxLevel`: an innate with `maxLevel: 3` and amounts `[10, 20, 30]` is at 3 from hero level 3. `innateLevels: [1, 6, 11, 16]` has it go up at those hero levels instead (level 2 from the hero's sixth), as many MOBA passives do. `innateLevel(world, hero)` reads it.

### Make a passive that changes play

| Innate (melee starter) | Built from                                                                                      | How it changes the play                              |
| ---------------------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Bulwark                | an `aura` ward, a `beforeDamage` hook                                                            | He plays where his allies are                         |
| Mercy's Echo           | a buff with `overheal` into a shield                                                             | Heals go out before a fight, not only after           |
| Static Charge          | a buff of `maxStacks` 3 counted by `onCast`; a `charged` effect that costs nothing and chains    | The order of spells matters                           |
| Steady Aim             | a buff whose `onTick` adds stacks while still and takes them off on moving                       | Plant to shoot, or keep moving                        |
| Blood Tithe            | a buff with `paysWithHealth`, and `omnivamp`                                                     | No mana: aggression is the sustain, and the risk      |
| Shatter                | a sense buff; a `beforeDamage` hook that ends her holds for more damage                          | Her team follows her holds up                         |
| Shadow Step            | `outOfFights` into `camouflage`; `onHit` from it crits and silences                              | Angles and waiting, not standing in the open          |
| Harvest                | `onKill` stacks on a component kept through deaths; a `meter`                                    | Farm early, then avoid dying                          |

Every piece is a buff field or a trigger ([Buffs and debuffs: every field](/reference/buffs), [Triggers and passives](/abilities/triggers-and-passives)). Where a field does not say it, a hook (`beforeDamage`, `beforeHeal`) or an effect of your own does ([Change a rule with a hook](/how-do-i/listen-or-change-a-rule-with-a-hook)).

### Pay for abilities with health

A buff with `paysWithHealth: true` (or a number: health for each point of mana) on the hero: its abilities cost health, not mana, and it cannot cast with no more health than that. Items still cost nothing. Gravelord's Blood Tithe.

### Turn healing past full into a shield

A buff with `overheal: { buff: 'echoShield', part: [0.4, 0.6, 0.8, 1], most: 0.25 }` on the healer (`of: 'given'`, the default) or the healed (`of: 'taken'`): what spilled over becomes the shield buff named, up to a share of the healed one's max health. Dawn Priest's Mercy's Echo.

### Keep it fit for every kind of game

An innate names heroes, creeps, buildings, allies and kills, never a lane or a tower. Bone Reaver's Harvest counts any kill, a hero's as five; Duskblade's Shadow Step counts seconds out of fights, wherever. So the eight play in a melee game, a campaign and a lanes map alike ([Items: fit for every kind of game](/items/#make-items-fit-every-kind-of-game)).

### Show it

The innate is on the hero panel before the learned abilities, with its level, and its tooltip is the ability's `description`. A `meter` buff on the hero (`hero.meter: 'harvest'`) shows its stacks by the health and mana bars.

## Reference

| Field          | What it does                                                                                |
| -------------- | ------------------------------------------------------------------------------------------- |
| `innate`       | The ability, by id                                                                           |
| `innateLevels` | The hero levels it goes up at, from its first; the hero's own level when left out            |
| `meter`        | A buff whose stacks are shown by the bars                                                    |

`innateLevel(world, hero, heroLevel?)` is the innate's level now; `keepInnate(world, hero)` puts it back at its level (the engine calls it as the hero levels up or changes form).

Tests: `packages/engine/tests/heroes.test.ts` (the innate's level), `packages/engine/tests/overhealAndBloodCost.test.ts`, `apps/example/tests/heroes.test.ts`.
