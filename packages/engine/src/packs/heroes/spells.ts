import type { AbilityDef, BuffDef } from '#engine/defs'
import { invalidateStats } from '#engine/stats'

/*
 * The hero spells the engine brings (items-and-spells plan, phase 3): what a hero has from the start besides what it
 * learns, two of them a hero (`HeroDef.spells`, keys D and F), each learned at once, for no point and no mana, on a long
 * cooldown nothing shortens. A game takes them all, some of them, changes some or gives its own: they are plain
 * definitions, listed with the game's (`Rules.abilities`, `Rules.buffs`). Their ids are short and plain (`flash`): a
 * game with an ability of the same id leaves these out or renames them. Every one of them says what it does in general
 * words (heroes, creeps, buildings, allies), so it holds in a game of bases, a campaign and one of lanes alike
 */

/** The tag every hero spell has: what a search, a filter or a game's code finds them by */
const SPELL = 'heroSpell'

/**
 * The buffs of the engine's hero spells (`defaultHeroSpells`), to list beside them (`Rules.buffs`). A new list each
 * time it is asked, to change as a game likes
 *
 * @beta
 */
export function defaultHeroSpellBuffs(): BuffDef[] {
	return [
		{ id: 'healHaste', name: 'Second Wind', description: 'Moves 30% faster', tags: [SPELL, 'movement'], duration: 1, percent: { moveSpeed: 0.3 } },
		{
			id: 'barrier',
			name: 'Barrier',
			description: 'A shield takes the damage',
			tags: [SPELL, 'shield'],
			duration: 2.5,
			shield: 120,
			shieldScaling: { level: 21.2 }
		},
		{
			id: 'brand',
			name: 'Brand',
			description: 'Burns: true damage every second, 40% less healing, and seen by whoever branded it',
			tags: [SPELL, 'damage', 'anti-heal'],
			harmful: true,
			duration: 5,
			// a fresh brand starts the burn over, it does not add a second
			stacking: 'refresh',
			// seen wherever it runs, in a game with the vision pack (`visionPack`)
			revealed: true,
			stats: { incomingHealing: -0.4 },
			onTick: { every: 1, effects: [{ type: 'damage', amount: 14, scaling: { level: 4 }, damageType: 'true' }] }
		},
		{
			id: 'withered',
			name: 'Withered',
			description: 'Moves 30% slower and deals 35% less damage',
			tags: [SPELL, 'slow', 'weaken'],
			harmful: true,
			duration: 3,
			percent: { moveSpeed: -0.3 },
			stats: { outgoingDamage: -0.35 }
		},
		{
			id: 'phantomStride',
			name: 'Phantom Stride',
			description: 'Walks through units, and moves up to 45% faster, less as it wears off',
			tags: [SPELL, 'movement'],
			duration: 10,
			phasing: true,
			// from +45% down to +15% over its time: the stats are added up again every tick (the engine's checks refuse stale ones)
			change: (_world, _carrier, instance) => {
				const total = instance.elapsed + instance.remaining
				const left = total > 0 ? Math.max(instance.remaining / total, 0) : 0
				return { percent: { moveSpeed: 0.15 + 0.3 * left } }
			},
			onTick: { every: 0.01, run: (world, carrier) => invalidateStats(world, carrier) }
		},
		{
			id: 'purified',
			name: 'Purified',
			description: 'Stuns, slows and the like are cut short (tenacity, in a game with the hero stats pack)',
			tags: [SPELL, 'cleanse'],
			duration: 3,
			// tenacity is the hero stats pack's (`mobaStatsPack`): a game without it has none to give
			change: (world) => (world.registry.statKeys.includes('tenacity') ? { stats: { tenacity: 0.65 } } : undefined)
		}
	]
}

/**
 * The engine's hero spells: Flash, Barrier, Second Wind, Brand, Wither, Phantom Stride, Purify, Waystone and Reap,
 * with their buffs in `defaultHeroSpellBuffs`. A hero has two of them (`HeroDef.spells`). A new list each time it is
 * asked, to change as a game likes: `defaultHeroSpells().filter((spell) => spell.id !== 'waystone')`
 *
 * @beta
 */
export function defaultHeroSpells(): AbilityDef[] {
	return [
		{
			id: 'flash',
			name: 'Flash',
			description: 'At once a short way towards the pointer, through whatever is in between',
			tags: [SPELL, 'movement'],
			target: 'direction',
			cooldown: 300,
			effects: [{ type: 'blink', distance: 5.3 }]
		},
		{
			id: 'secondWind',
			name: 'Second Wind',
			description: 'The hero and allied heroes nearby regain 80 to 318 health, more with every level, and run 30% faster for a second',
			tags: [SPELL, 'heal'],
			target: 'none',
			cooldown: 240,
			effects: [
				{ type: 'heal', amount: 80, scaling: { level: 14 }, radius: 10.9, only: 'heroes' },
				{ type: 'buff', buff: 'healHaste', radius: 10.9, only: 'heroes' }
			]
		},
		{
			id: 'barrier',
			name: 'Barrier',
			description: 'A shield for 2.5 seconds that takes 120 to 480 damage, more with every level',
			tags: [SPELL, 'shield'],
			target: 'none',
			cooldown: 180,
			effects: [{ type: 'buff', buff: 'barrier', on: 'caster' }]
		},
		{
			id: 'brand',
			name: 'Brand',
			description:
				'Sets an enemy alight for 5 seconds: 14 to 50 true damage a second, more with every level of the hero, 40% less healing for it, and it is seen wherever it runs',
			tags: [SPELL, 'damage', 'anti-heal'],
			target: 'unit',
			targets: { enemies: true },
			range: 6,
			cooldown: 180,
			effects: [{ type: 'buff', buff: 'brand' }]
		},
		{
			id: 'wither',
			name: 'Wither',
			description: 'For 3 seconds an enemy moves 30% slower and deals 35% less damage, with its attacks and its abilities alike',
			tags: [SPELL, 'slow', 'weaken'],
			target: 'unit',
			targets: { enemies: true },
			range: 6.5,
			cooldown: 210,
			effects: [{ type: 'buff', buff: 'withered' }]
		},
		{
			id: 'phantomStride',
			name: 'Phantom Stride',
			description: 'For 10 seconds the hero walks through units and moves up to 45% faster, less as it wears off. Walls and buildings still stop it',
			tags: [SPELL, 'movement'],
			target: 'none',
			cooldown: 210,
			effects: [{ type: 'buff', buff: 'phantomStride', on: 'caster' }]
		},
		{
			id: 'purify',
			name: 'Purify',
			description: 'Takes off what holds the hero (stuns, roots, silences, slows), and what comes in the next 3 seconds is cut short',
			tags: [SPELL, 'cleanse'],
			target: 'none',
			cooldown: 210,
			effects: [
				{ type: 'cleanse', on: 'caster' },
				{ type: 'buff', buff: 'purified', on: 'caster' }
			]
		},
		{
			id: 'waystone',
			name: 'Waystone',
			description:
				'After 4 seconds standing still, the hero is beside an allied building or unit that is not a hero, however far. A stun, a silence, another order or the death of the one it goes to breaks it off',
			tags: [SPELL, 'movement'],
			target: 'unit',
			targets: { allies: true, self: false, heroes: false, kinds: ['unit', 'building'] },
			// anywhere on the map: the hero does not walk to it
			range: 1000,
			cooldown: 300,
			effects: [],
			// broken off as the one it goes to dies or leaves the world
			channel: { duration: 4, leash: 10000, finished: [{ type: 'teleport', to: 'target' }] }
		},
		{
			id: 'reap',
			name: 'Reap',
			description: 'Deals 390 to 750 true damage to a creep, minion or other unit that is not a hero, more with every level, and heals the hero 10% of its health',
			tags: [SPELL, 'damage', 'jungle'],
			target: 'unit',
			targets: { enemies: true, heroes: false },
			range: 5,
			cooldown: 90,
			effects: [
				{ type: 'damage', amount: 390, scaling: { level: 40 }, damageType: 'true' },
				{ type: 'heal', byMaxHealth: 0.1, on: 'caster' }
			]
		}
	]
}
