/**
 * Adam, the Brute: a great-sword fighter who wears enemies down up close. His kit as data, abilities and buffs; what
 * data cannot say (Bull Rush's charge and its dash) is in `./rush.ts`
 *
 * - Passive, Rend: his attacks make the struck bleed
 * - Q, Cleaving Blow: his next attack hits harder, and comes at once (it resets his swing)
 * - W, Iron Hide: takes far less damage a few seconds, slower, and can neither attack nor cast
 * - E, Bull Rush: faster while running at an enemy; close enough, he dashes at it, throwing those in his way behind
 *   him, and stuns it
 * - R, Berserk: attacks far faster a few seconds, and nothing holds him: no stun, slow, root or any other control
 */
import { type AbilityDef, type BuffDef, defineIds, type UnitTypeDef } from '@v12-engine/engine'

export const ADAM = 'adam'

/** Adam's abilities: his passive, then Q, W, E and R */
export const ADAM_ABILITY = defineIds('adamRend', 'adamCleavingBlow', 'adamIronHide', 'adamBullRush', 'adamBerserk')

/** His buffs, and the ones he puts on others */
export const ADAM_BUFF = defineIds('adamBleeding', 'adamCleaving', 'adamHidden', 'adamRushing', 'adamCharging', 'adamBerserking', 'adamStunned')

/** What his kit is tuned by: the tests and the rush read it too */
export const ADAM_TUNING = {
	bleed: { every: 0.5, damage: 9, seconds: 3 },
	cleave: { damage: 110, window: 5 },
	ironHide: { seconds: 3, damageTaken: -0.6, moveSpeed: -0.4 },
	rush: {
		/** How long Bull Rush waits for an enemy to run at */
		seconds: 6,
		/** How much faster he runs at an enemy */
		moveSpeed: 0.6,
		/** How far ahead he looks for an enemy he runs at */
		sight: 14,
		/** How close (edge to edge) he must be to dash */
		dashFrom: 5,
		/** How far off the way he runs an enemy may be, and still be run at (radians either side) */
		cone: Math.PI / 4,
		dashSpeed: 24,
		stun: 0.5,
		damage: 60
	},
	berserk: { seconds: 6, attackSpeed: 2.5 }
} as const

export const adamBuffs: BuffDef[] = [
	{
		id: ADAM_BUFF.adamBleeding,
		name: 'Bleeding',
		description: 'Loses health over time',
		harmful: true,
		duration: ADAM_TUNING.bleed.seconds,
		onTick: { every: ADAM_TUNING.bleed.every, effects: [{ type: 'damage', amount: ADAM_TUNING.bleed.damage, damageType: 'physical' }] }
	},
	{ id: ADAM_BUFF.adamCleaving, name: 'Cleaving Blow', description: 'His next attack hits harder', duration: ADAM_TUNING.cleave.window },
	{
		id: ADAM_BUFF.adamHidden,
		name: 'Iron Hide',
		description: 'Takes 60% less damage and moves 40% slower; cannot attack or cast',
		duration: ADAM_TUNING.ironHide.seconds,
		disarm: true,
		silence: true,
		stats: { incomingDamage: ADAM_TUNING.ironHide.damageTaken },
		percent: { moveSpeed: ADAM_TUNING.ironHide.moveSpeed }
	},
	{
		id: ADAM_BUFF.adamRushing,
		name: 'Bull Rush',
		description: 'Runs faster at an enemy, and dashes at it once close',
		duration: ADAM_TUNING.rush.seconds
	},
	// put on and taken off by the rush (`./rush.ts`) as he runs at an enemy or away from it
	{ id: ADAM_BUFF.adamCharging, name: 'Charging', duration: 0.25, percent: { moveSpeed: ADAM_TUNING.rush.moveSpeed } },
	{
		id: ADAM_BUFF.adamBerserking,
		name: 'Berserk',
		description: 'Attacks 250% faster; nothing stops, slows or holds him',
		duration: ADAM_TUNING.berserk.seconds,
		percent: { attackSpeed: ADAM_TUNING.berserk.attackSpeed },
		// stuns, roots, silences, disarms and controls take nothing, and he is not thrown or pulled
		unstoppable: true,
		// slows still slow an unstoppable unit: what holds or slows him is taken off as he goes berserk, and new ones do
		// not land (`./rush.ts`)
		onApply: [{ type: 'cleanse', on: 'caster' }]
	},
	{ id: ADAM_BUFF.adamStunned, name: 'Stunned', harmful: true, stun: true, duration: ADAM_TUNING.rush.stun }
]

export const adamAbilities: AbilityDef[] = [
	{
		id: ADAM_ABILITY.adamRend,
		name: 'Rend',
		description: 'His attacks make the struck bleed: {damage} every half second for 3 seconds',
		target: 'passive',
		effects: [{ type: 'onHit', effects: [{ type: 'buff', buff: ADAM_BUFF.adamBleeding }] }]
	},
	{
		id: ADAM_ABILITY.adamCleavingBlow,
		name: 'Cleaving Blow',
		description: `His next attack within ${ADAM_TUNING.cleave.window} seconds deals ${ADAM_TUNING.cleave.damage} more, and comes at once`,
		hotkey: 'Q',
		target: 'none',
		cooldown: 6,
		effects: [{ type: 'buff', buff: ADAM_BUFF.adamCleaving, on: 'caster' }, { type: 'resetAttack' }],
		passive: [
			{
				type: 'onHit',
				whileBuff: ADAM_BUFF.adamCleaving,
				consumes: true,
				effects: [{ type: 'damage', amount: ADAM_TUNING.cleave.damage, damageType: 'physical' }]
			}
		]
	},
	{
		id: ADAM_ABILITY.adamIronHide,
		name: 'Iron Hide',
		description: 'For {duration} he takes 60% less damage and moves 40% slower, but cannot attack or cast',
		hotkey: 'W',
		target: 'none',
		cooldown: 14,
		effects: [{ type: 'buff', buff: ADAM_BUFF.adamHidden, on: 'caster' }]
	},
	{
		id: ADAM_ABILITY.adamBullRush,
		name: 'Bull Rush',
		description:
			'For {duration} he runs 60% faster at an enemy. Close enough, he dashes at it: those in his way are thrown behind him, and it is stunned half a second',
		hotkey: 'E',
		target: 'none',
		cooldown: 12,
		effects: [{ type: 'buff', buff: ADAM_BUFF.adamRushing, on: 'caster' }]
	},
	{
		id: ADAM_ABILITY.adamBerserk,
		name: 'Berserk',
		description: 'For {duration} he attacks 250% faster, and nothing stops, slows, roots or holds him',
		hotkey: 'R',
		target: 'none',
		cooldown: 40,
		castTime: 0.5,
		effects: [{ type: 'buff', buff: ADAM_BUFF.adamBerserking, on: 'caster' }]
	}
]

/** The dash Bull Rush ends with (`./rush.ts` runs it): to the enemy, throwing who is in the way over him, and a stun */
export const rushDash = [
	{
		type: 'dash',
		to: 'target',
		speed: ADAM_TUNING.rush.dashSpeed,
		effects: [
			{ type: 'damage', amount: ADAM_TUNING.rush.damage, damageType: 'physical' },
			{ type: 'buff', buff: ADAM_BUFF.adamStunned }
		],
		// who is in his way lands behind him
		collide: [{ type: 'knockback', direction: 'over', distance: 2.5, leap: 1.5, speed: 12 }]
	}
] as const satisfies AbilityDef['effects']

/** Adam: big, slow to swing, hard to put down */
export const adam: UnitTypeDef = {
	id: ADAM,
	name: 'Adam',
	kind: 'unit',
	radius: 0.7,
	stats: { health: 2400, healthRegen: 4, attackDamage: 70, attackSpeed: 0.85, attackRange: 1, armor: 30, magicResist: 20, moveSpeed: 4.2 },
	sight: 16,
	turnRate: 10,
	attacks: [{ damageType: 'physical', damagePoint: 0.5, acquisitionRange: 8 }],
	abilities: Object.values(ADAM_ABILITY)
}
