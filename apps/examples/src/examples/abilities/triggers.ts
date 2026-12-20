/**
 * Triggers and passives: always on, each doing something when something happens. A blademaster striking a dummy has a
 * chance to crit, hits harder every fourth blow, an orb of fire (and one of frost the fire's slot leaves out), grows
 * faster with every spell, heals as its spells hurt and gathers souls from what it kills; its Siphoning Strike
 * empowers the next blow and Quick Strike makes it come at once. A warden beside it hurts whoever hurts it, shields
 * itself low, and cheats death
 */
import { type AbilityDef, type BuffDef, defineCommand } from '@v12-engine/engine'
import { exampleField } from '../define'
import { ENEMY, PLAYER, UNIT } from '../common/units'
import type { Family } from './family'
import { caster, put, sparring } from './kit'

const buffs: BuffDef[] = [
	{ id: 'abilitiesSiphoning', name: 'Siphoning Strike', description: 'The next blow deals 120 more', duration: 8 },
	{ id: 'abilitiesSouls', name: 'Souls', description: '+4 attack damage a soul', maxStacks: 100, perStack: true, stats: { attackDamage: 4 } },
	{
		id: 'abilitiesFlurry',
		name: 'Flurry',
		description: '+15% attack speed a stack',
		duration: 6,
		maxStacks: 5,
		perStack: true,
		percent: { attackSpeed: 0.15 }
	},
	{ id: 'abilitiesChilled', name: 'Chilled', harmful: true, duration: 2, percent: { moveSpeed: -0.3 } },
	{ id: 'abilitiesWardShield', name: 'Mana Barrier', description: 'A shield as health runs low', duration: 6, shield: 400 },
	{ id: 'abilitiesReborn', name: 'Reborn', description: 'Back from the dead, untouchable a moment', duration: 2, invulnerable: true }
]

/** The blademaster's passives: each a trigger in an ability aimed at nothing (`passive`) */
const passives: AbilityDef[] = [
	{
		id: 'abilitiesCrit',
		name: 'Critical Strike',
		description: 'A blow that lands has a 25% chance to deal 80 more',
		target: 'passive',
		effects: [{ type: 'onHit', chance: 0.25, effects: [{ type: 'damage', amount: 80, damageType: 'physical' }] }]
	},
	{
		id: 'abilitiesWhisper',
		name: 'Every Fourth',
		description: 'Every fourth blow that lands deals 150 more',
		target: 'passive',
		effects: [{ type: 'onHit', every: 4, effects: [{ type: 'damage', amount: 150, damageType: 'physical' }] }]
	},
	{
		// two orbs in one slot: only the one of the highest priority goes off, as orbs do in classic RTS games
		id: 'abilitiesFrostOrb',
		name: 'Orb of Frost',
		description: 'Blows chill (but the Orb of Fire shares its slot, and wins)',
		target: 'passive',
		effects: [{ type: 'onHit', slot: 'orb', effects: [{ type: 'buff', buff: 'abilitiesChilled' }] }]
	},
	{
		id: 'abilitiesFireOrb',
		name: 'Orb of Fire',
		description: 'Blows burn round the target for 25',
		target: 'passive',
		effects: [{ type: 'onHit', slot: 'orb', priority: 1, effects: [{ type: 'damage', amount: 25, radius: 1.5 }] }]
	},
	{
		id: 'abilitiesFlurryPassive',
		name: 'Flurry',
		description: 'Every spell cast: a stack of 15% attack speed',
		target: 'passive',
		effects: [{ type: 'onCast', effects: [{ type: 'buff', buff: 'abilitiesFlurry', stack: true, on: 'caster' }] }]
	},
	{
		id: 'abilitiesSpellVamp',
		name: 'Spell Vamp',
		description: 'Each enemy its spells hurt heals it for a third of the damage',
		target: 'passive',
		effects: [{ type: 'onAbilityHit', effects: [{ type: 'heal', amount: 0, byDamage: 0.33, on: 'caster' }] }]
	},
	{
		id: 'abilitiesSoulHarvest',
		name: 'Soul Harvest',
		description: 'Each enemy it kills: a soul, 4 more attack damage for good',
		target: 'passive',
		effects: [{ type: 'onKill', effects: [{ type: 'buff', buff: 'abilitiesSouls', stack: true, on: 'caster' }] }]
	}
]

const abilities: AbilityDef[] = [
	{
		// cast: a buff on the caster; its own passive part spends it on the next blow (`whileBuff`, `consumes`)
		id: 'abilitiesSiphoningStrike',
		name: 'Siphoning Strike',
		description: 'The next blow deals 120 more, and a kill with it gives two souls',
		hotkey: 'Q',
		target: 'none',
		cooldown: 1,
		effects: [{ type: 'buff', buff: 'abilitiesSiphoning', on: 'caster' }],
		passive: [
			{ type: 'onHit', whileBuff: 'abilitiesSiphoning', consumes: true, effects: [{ type: 'damage', amount: 120, damageType: 'physical' }] },
			{ type: 'onKill', whileBuff: 'abilitiesSiphoning', effects: [{ type: 'buff', buff: 'abilitiesSouls', stack: true, on: 'caster' }] }
		]
	},
	{
		// the next blow at once, not when the swing comes round
		id: 'abilitiesQuickStrike',
		name: 'Quick Strike',
		description: 'The next blow comes at once',
		hotkey: 'W',
		target: 'none',
		cooldown: 1,
		effects: [{ type: 'resetAttack' }]
	},
	{
		// a spell that hurts: Flurry and Spell Vamp go off with it
		id: 'abilitiesWindSlash',
		name: 'Wind Slash',
		description: 'Slashes every enemy within 3 for 90',
		hotkey: 'E',
		target: 'none',
		cooldown: 1,
		effects: [{ type: 'damage', amount: 90, radius: 3 }]
	}
]

/** The warden's passives: what happens as it is hurt */
const wardenPassives: AbilityDef[] = [
	{
		// triggered damage never sets off another `onDamaged`: two thorny units don't echo forever
		id: 'abilitiesThorns',
		name: 'Thorns',
		description: 'Who strikes it up close takes half the damage back',
		target: 'passive',
		effects: [{ type: 'onDamaged', melee: true, effects: [{ type: 'damage', amount: 0, byDamage: 0.5 }] }]
	},
	{
		id: 'abilitiesManaBarrier',
		name: 'Mana Barrier',
		description: 'Under 40% health, a shield of 400, once every 12 seconds',
		target: 'passive',
		effects: [{ type: 'onLowHealth', below: 0.4, cooldown: 12, effects: [{ type: 'buff', buff: 'abilitiesWardShield', on: 'caster' }] }]
	},
	{
		// a killing blow stopped: it keeps all its health, a moment untouchable
		id: 'abilitiesReincarnation',
		name: 'Reincarnation',
		description: 'A killing blow leaves it whole again, once every 20 seconds',
		target: 'passive',
		effects: [{ type: 'onFatal', cooldown: 20, effects: [{ type: 'buff', buff: 'abilitiesReborn', on: 'caster' }] }]
	}
]

/** Sends three weaklings at the blademaster, to kill and gather souls from */
export const sendWeaklings = defineCommand('abilities.weaklings', {}, (world) => {
	for (const x of [22.5, 24, 25.5]) put(world, 'abilitiesWeakling', ENEMY, { x, z: 25 }, undefined, Math.PI)
})

export const triggers: Family = {
	abilities,
	more: [...passives, ...wardenPassives],
	buffs,
	commands: [sendWeaklings],
	units: [
		caster('abilitiesBlademaster', 'Blademaster', [...abilities.map((each) => each.id), ...passives.map((each) => each.id)], {
			stats: {
				health: 1400,
				healthRegen: 10,
				mana: 1000,
				manaRegen: 60,
				attackDamage: 40,
				attackSpeed: 1,
				attackRange: 0.6,
				moveSpeed: 4.2,
				armor: 10
			},
			attacks: [{ damagePoint: 0.4, acquisitionRange: 8 }]
		}),
		caster(
			'abilitiesWarden',
			'Warden',
			wardenPassives.map((each) => each.id),
			{ stats: { health: 1000, healthRegen: 20, mana: 300, attackDamage: 10, attackSpeed: 1, attackRange: 0.6, moveSpeed: 3.5, armor: 5 } }
		),
		// what hurts the warden: hard blows, slow
		sparring('abilitiesBerserker', 'Berserker', {
			radius: 0.55,
			stats: { health: 3000, healthRegen: 60, attackDamage: 140, attackSpeed: 0.8, attackRange: 0.6, moveSpeed: 3.5 },
			attacks: [{ damagePoint: 0.4, acquisitionRange: 3 }]
		}),
		sparring('abilitiesWeakling', 'Weakling', { stats: { health: 160, moveSpeed: 3 } })
	],
	example: {
		id: 'abilities-triggers',
		category: 'abilities',
		title: 'Triggers and passives',
		summary:
			'On the left a blademaster strikes a dummy: crits, every fourth blow, an orb, flurry, spell vamp and souls from kills; empower or hurry its next blow. On the right a berserker beats a warden that hurts back, shields itself low and cheats death.',
		tags: ['passive', 'trigger', 'on hit', 'on kill', 'on cast', 'on damaged', 'thorns', 'crit', 'orb', 'cheat death', 'reincarnation', 'empower'],
		source: ['examples/abilities/triggers.ts', 'examples/abilities/kit.ts'],
		map: () => exampleField({ name: 'Triggers', players: 2 }),
		start: (world) => {
			put(world, 'abilitiesBlademaster', PLAYER, { x: 20, z: 21 }, 'caster')
			put(world, UNIT.dummy, ENEMY, { x: 20, z: 23 }, 'dummy', Math.PI)
			put(world, 'abilitiesWarden', PLAYER, { x: 29, z: 21 }, 'ally')
			put(world, 'abilitiesBerserker', ENEMY, { x: 29, z: 22.6 }, 'berserker', Math.PI)
		}
	}
}
