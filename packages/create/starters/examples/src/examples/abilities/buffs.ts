/**
 * Buffs and auras: something lasting on a unit, put on by the `buff` effect or kept on everyone near by an `aura`.
 * Stats, a shield, stacks that go off at five, an immolation turned on and off, a bomb that goes off when its time is
 * up, untouchable and unkillable, walking through units, cleaving blows, healing past full kept as a shield, and a
 * doom that leaves a demon where its carrier dies
 */
import type { AbilityDef, BuffDef } from '@v12-engine/engine'
import { exampleField } from '../define'
import { ENEMY, PLAYER } from '../common/units'
import type { Family } from './family'
import { caster, put, sparring } from './kit'

const buffs: BuffDef[] = [
	// flat and percent stats
	{
		id: 'abilitiesInnerFire',
		name: 'Inner Fire',
		description: '+10 armor, +40% attack damage',
		duration: 20,
		stats: { armor: 10 },
		percent: { attackDamage: 0.4 }
	},
	// a shield takes damage first; its amount set by the cast
	{ id: 'abilitiesBarrier', name: 'Barrier', description: 'A shield', duration: 8, shield: 150 },
	// an aura's buff has no duration: it stays while its carrier is near the one with the aura
	{ id: 'abilitiesBulwark', name: 'Bulwark Aura', description: '+8 armor while near the paladin', stats: { armor: 8 } },
	// stacks: at five, a stun, and the stacks spent
	{
		id: 'abilitiesRend',
		name: 'Rend',
		description: 'Bleeds; at five stacks, a stun',
		harmful: true,
		duration: 6,
		maxStacks: 5,
		stacking: 'refresh',
		onTick: { every: 1, effects: [{ type: 'damage', amount: 10 }] },
		onMaxStacks: [
			{ type: 'buff', buff: 'abilitiesRendStun' },
			{ type: 'removeBuff', buff: 'abilitiesRend' }
		]
	},
	{ id: 'abilitiesRendStun', name: 'Ruptured', harmful: true, duration: 1.5, stun: true },
	// kept on until cast again, taking mana every second
	{
		id: 'abilitiesImmolating',
		name: 'Immolation',
		description: 'Burns everyone near, 8 mana a second',
		drain: { mana: 8 },
		onTick: { every: 1, effects: [{ type: 'damage', amount: 20, radius: 3 }] }
	},
	// goes off when its time is up
	{ id: 'abilitiesTimeBomb', name: 'Time Bomb', harmful: true, duration: 3, onEnd: [{ type: 'damage', amount: 200, radius: 3 }] },
	// no damage, no enemy casts or attacks
	{ id: 'abilitiesDivineShield', name: 'Divine Shield', description: 'Takes no damage', duration: 5, invulnerable: true },
	// out of everyone's reach, still seen, and held
	{ id: 'abilitiesStasis', name: 'Stasis', description: 'Untouchable and held', duration: 2.5, invulnerable: true, untargetable: true, stun: true },
	// damage never takes it under 100
	{ id: 'abilitiesUndying', name: 'Undying Rage', description: 'Can not fall below 100 health', duration: 6, minHealth: 100 },
	// walks through units, and they through it
	{ id: 'abilitiesGhost', name: 'Ghost', description: 'Walks through units, 40% faster', duration: 6, phasing: true, percent: { moveSpeed: 0.4 } },
	// its blows strike the enemies around their target too, 60% of their damage
	{
		id: 'abilitiesCleaving',
		name: 'Cleaving Blows',
		description: 'Blows strike those around the target too',
		duration: 10,
		cleave: { part: 0.6, radius: 2.5 }
	},
	// healing it gives past full health becomes a shield on the one healed
	{
		id: 'abilitiesMercy',
		name: 'Mercy’s Echo',
		description: 'Healing past full health becomes a shield',
		duration: 20,
		overheal: { buff: 'abilitiesEcho', part: 1, most: 0.5 }
	},
	{ id: 'abilitiesEcho', name: 'Echo', description: 'A shield of healing past full', duration: 6 },
	// where its carrier dies carrying it, a demon of whoever put it on
	{
		id: 'abilitiesDoom',
		name: 'Doom',
		harmful: true,
		duration: 30,
		silence: true,
		onTick: { every: 0.5, effects: [{ type: 'damage', amount: 60 }] },
		onCarrierDeath: [{ type: 'spawn', unit: 'abilitiesDemon' }]
	}
]

const abilities: AbilityDef[] = [
	{
		id: 'abilitiesCastInnerFire',
		name: 'Inner Fire',
		description: 'An ally: +10 armor and +40% attack damage for 20 seconds',
		hotkey: 'Q',
		target: 'unit',
		targets: { allies: true, self: true },
		range: 8,
		cooldown: 0.5,
		effects: [{ type: 'buff', buff: 'abilitiesInnerFire' }]
	},
	{
		// the buff's shield, sized by the cast
		id: 'abilitiesCastBarrier',
		name: 'Shield',
		description: 'An ally: a shield of 300 for 8 seconds, taken before its health',
		hotkey: 'W',
		target: 'unit',
		targets: { allies: true, self: true },
		range: 8,
		cooldown: 0.5,
		effects: [{ type: 'buff', buff: 'abilitiesBarrier', amount: 300 }]
	},
	{
		id: 'abilitiesCastRend',
		name: 'Rend',
		description: 'A stack of bleeding; at five, a stun, the stacks spent',
		hotkey: 'E',
		target: 'unit',
		targets: { enemies: true },
		range: 8,
		cooldown: 0.2,
		effects: [{ type: 'buff', buff: 'abilitiesRend', stack: true }]
	},
	{
		// `toggle`: on, then off when cast again
		id: 'abilitiesImmolation',
		name: 'Immolation',
		description: 'Turned on and off: burns everyone within 3, for mana every second',
		hotkey: 'R',
		target: 'none',
		effects: [{ type: 'toggle', buff: 'abilitiesImmolating' }]
	},
	{
		id: 'abilitiesCastTimeBomb',
		name: 'Time Bomb',
		description: 'A bomb on an enemy, going off around it in 3 seconds',
		hotkey: 'T',
		target: 'unit',
		targets: { enemies: true },
		range: 8,
		cooldown: 0.5,
		effects: [{ type: 'buff', buff: 'abilitiesTimeBomb' }]
	},
	{
		id: 'abilitiesCastDivineShield',
		name: 'Divine Shield',
		description: 'The caster takes no damage for 5 seconds',
		hotkey: 'D',
		target: 'none',
		cooldown: 0.5,
		effects: [{ type: 'buff', buff: 'abilitiesDivineShield', on: 'caster' }]
	},
	{
		id: 'abilitiesCastStasis',
		name: 'Stasis',
		description: 'The caster is untouchable, by anyone, and held for 2.5 seconds',
		hotkey: 'F',
		target: 'none',
		cooldown: 0.5,
		effects: [{ type: 'buff', buff: 'abilitiesStasis', on: 'caster' }]
	},
	{
		id: 'abilitiesCastUndying',
		name: 'Undying Rage',
		description: 'An ally can not fall below 100 health for 6 seconds',
		hotkey: 'G',
		target: 'unit',
		targets: { allies: true, self: true },
		range: 8,
		cooldown: 0.5,
		effects: [{ type: 'buff', buff: 'abilitiesUndying' }]
	},
	{
		id: 'abilitiesCastGhost',
		name: 'Ghost',
		description: 'The caster walks through units, faster, for 6 seconds',
		hotkey: 'Z',
		target: 'none',
		cooldown: 0.5,
		effects: [{ type: 'buff', buff: 'abilitiesGhost', on: 'caster' }]
	},
	{
		id: 'abilitiesCastCleave',
		name: 'Cleaving Blows',
		description: 'An ally’s blows strike the enemies round its target too',
		hotkey: 'X',
		target: 'unit',
		targets: { allies: true },
		range: 8,
		cooldown: 0.5,
		effects: [{ type: 'buff', buff: 'abilitiesCleaving' }]
	},
	{
		// with Mercy's Echo on the caster, a heal past full health leaves a shield on the healed
		id: 'abilitiesCastMercy',
		name: 'Overheal',
		description: 'The caster’s healing past full becomes a shield; then it heals an ally for 400',
		hotkey: 'C',
		target: 'unit',
		targets: { allies: true, self: true },
		range: 8,
		cooldown: 0.5,
		effects: [
			{ type: 'buff', buff: 'abilitiesMercy', on: 'caster' },
			{ type: 'heal', amount: 400 }
		]
	},
	{
		id: 'abilitiesCastDoom',
		name: 'Doom',
		description: 'An enemy is silenced and burns; where it dies a demon of yours stands',
		hotkey: 'V',
		target: 'unit',
		targets: { enemies: true },
		range: 8,
		cooldown: 0.5,
		effects: [{ type: 'buff', buff: 'abilitiesDoom' }]
	},
	{
		// takes stacks or a whole buff off: here every bomb and bleed off everyone near
		id: 'abilitiesDefuse',
		name: 'Remove buffs',
		description: 'Takes every Time Bomb, Rend and Doom off the enemies within 12',
		hotkey: 'B',
		target: 'none',
		cooldown: 0.5,
		effects: [
			{ type: 'removeBuff', buff: 'abilitiesTimeBomb', radius: 12, affects: 'enemies' },
			{ type: 'removeBuff', buff: 'abilitiesRend', radius: 12, affects: 'enemies' },
			{ type: 'removeBuff', buff: 'abilitiesDoom', radius: 12, affects: 'enemies' }
		]
	}
]

/** The paladin's aura: a passive that keeps its buff on every ally within 7 */
const devotionAura: AbilityDef = {
	id: 'abilitiesBulwarkAura',
	name: 'Bulwark Aura',
	description: 'Allies within 7: +8 armor',
	target: 'passive',
	effects: [{ type: 'aura', buff: 'abilitiesBulwark', radius: 7, affects: 'allies' }]
}

export const buffsFamily: Family = {
	abilities,
	more: [devotionAura],
	buffs,
	units: [
		caster('abilitiesPaladin', 'Paladin', [...abilities.map((each) => each.id), devotionAura.id]),
		// an ally that fights: what Inner Fire and Cleaving Blows make stronger
		sparring('abilitiesSoldier', 'Footman', {
			stats: { health: 900, healthRegen: 3, attackDamage: 20, attackSpeed: 1.1, attackRange: 0.5, armor: 5, moveSpeed: 4 },
			attacks: [{ damagePoint: 0.45, acquisitionRange: 6 }]
		}),
		// what Doom leaves where its carrier dies
		sparring('abilitiesDemon', 'Doom Guard', {
			radius: 0.6,
			stats: { health: 1400, attackDamage: 40, attackSpeed: 1, attackRange: 0.6, armor: 8, moveSpeed: 3.6 },
			attacks: [{ damagePoint: 0.4, acquisitionRange: 8 }],
			lifetime: 30
		})
	],
	example: {
		id: 'abilities-buffs',
		category: 'abilities',
		title: 'Buffs and auras',
		summary:
			'Stats, shields, stacks, an aura, a toggle that drains mana, a bomb on a timer, invulnerable and untargetable, a health floor, walking through units, cleaving blows, overheal and a doom. Your footman fights a pack of training footmen while you buff it.',
		tags: ['buff', 'debuff', 'aura', 'shield', 'stacks', 'toggle', 'invulnerable', 'untargetable', 'cleave', 'overheal', 'phasing', 'doom'],
		source: ['examples/abilities/buffs.ts', 'examples/abilities/kit.ts'],
		map: () => exampleField({ name: 'Buffs', players: 2 }),
		start: (world) => {
			put(world, 'abilitiesPaladin', PLAYER, { x: 24, z: 17 }, 'caster')
			put(world, 'abilitiesSoldier', PLAYER, { x: 24, z: 21 }, 'ally')
			// the pack the footman fights: close enough for its blows to cleave
			for (const [i, [x, z]] of [
				[23, 24],
				[25, 24],
				[24, 25.3],
				[22.4, 25.6],
				[25.6, 25.6]
			].entries())
				put(world, 'abilitiesTarget', ENEMY, { x, z }, `enemy${i + 1}`, Math.PI)
		}
	}
}
