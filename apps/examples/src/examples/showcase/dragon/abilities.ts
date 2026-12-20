import type { AbilityDef, BuffDef } from '@v12-engine/engine'
import { DRAGON_ABILITY, DRAGON_UNIT } from './units'

/** The buffs of the dragon's abilities */
export const DRAGON_BUFF = { scorched: 'dragonScorched', seized: 'dragonSeized', wingShield: 'dragonWingShielded' } as const

/**
 * How far the dragon's abilities reach, and how wide: what the abilities are written with, and what its brain weighs
 * a cast by (`./brain`)
 */
export const DRAGON_REACH = {
	hellOnEarth: { range: 12, radius: 5.5 },
	execution: { range: 7 },
	wingShield: { radius: 7 }
} as const

const HELL_RADIUS = DRAGON_REACH.hellOnEarth.radius
const GUST_RADIUS = DRAGON_REACH.wingShield.radius

/** Set alight by the dragon's fire: burning for a few seconds, each new hit starting the time again */
const scorched: BuffDef = {
	id: DRAGON_BUFF.scorched,
	name: 'Scorched',
	description: 'On fire: burning for {duration}',
	harmful: true,
	duration: 4,
	onTick: { every: 1, effects: [{ type: 'damage', amount: 14, damageType: 'magic' }] }
}

/** Execution's hold: carried up, helpless, and dead as it comes down */
const seized: BuffDef = {
	id: DRAGON_BUFF.seized,
	name: 'Seized',
	description: 'Carried into the air by the dragon',
	harmful: true,
	stun: true,
	dispellable: false,
	duration: 1.5,
	onEnd: [
		{ type: 'damage', amount: 100000, damageType: 'true', how: 'crushed' },
		// the ground it is thrown onto shakes those beside it
		{ type: 'damage', amount: 70, damageType: 'physical', radius: 2.5, affects: 'enemies' }
	]
}

/** Wing Shield: wrapped in its wings it shrugs off nearly everything and does nothing; as it opens them, the gust */
const wingShield: BuffDef = {
	id: DRAGON_BUFF.wingShield,
	name: 'Wing Shield',
	description: 'Wrapped in its wings: far harder to hurt, until it spreads them',
	duration: 4,
	disarm: true,
	root: true,
	stats: { armor: 160, magicResist: 160 },
	onEnd: [
		{ type: 'knockback', distance: 7, speed: 18, leap: 1.2, radius: GUST_RADIUS, affects: 'enemies' },
		{ type: 'damage', amount: 60, damageType: 'physical', radius: GUST_RADIUS, affects: 'enemies' },
		{ type: 'windGust', radius: GUST_RADIUS * 2, strength: 1.6, lasts: 1.2 },
		// the grass about it is laid flat
		{ type: 'foliage', act: 'ruin', how: 'crush', radius: GUST_RADIUS }
	]
}

export const dragonBuffs: BuffDef[] = [scorched, seized, wingShield]

/**
 * The dragon's attack: every shot sets who it hits alight, and the fire carries on to up to three more standing behind
 * them, and to the grass under them
 */
const emberBreath: AbilityDef = {
	id: DRAGON_ABILITY.dragonEmberBreath,
	name: 'Ember Breath',
	description: 'Its fire sets the target alight and spreads to up to 3 enemies behind it, burning each for {duration}',
	target: 'passive',
	effects: [
		{
			type: 'onHit',
			effects: [
				{ type: 'buff', buff: DRAGON_BUFF.scorched },
				{
					type: 'spreadFire',
					shape: 'cone',
					length: 6,
					angle: Math.PI / 2.5,
					limit: 3,
					effects: [
						{ type: 'damage', amount: 45, damageType: 'magic' },
						{ type: 'buff', buff: DRAGON_BUFF.scorched }
					]
				},
				{ type: 'foliage', act: 'ignite', radius: 1.2 }
			]
		}
	]
}

/** Botchlings called up around it: they go for whoever its brain points them at */
const callBrood: AbilityDef = {
	id: DRAGON_ABILITY.dragonCallBrood,
	name: 'Call the Brood',
	description: 'Calls up {count} botchlings for 30 seconds',
	target: 'none',
	cooldown: 24,
	castTime: 0.8,
	effects: [{ type: 'summon', unit: DRAGON_UNIT.showcaseBotchling, count: 4, lifetime: 30, spread: 3 }]
}

/** A circle of burning ground: it hurts what stands in it, brings buildings down and sets the trees and the grass alight */
const hellOnEarth: AbilityDef = {
	id: DRAGON_ABILITY.dragonHellOnEarth,
	name: 'Hell on Earth',
	description: 'The ground burns for {duration}: units, buildings, trees and grass in it burn with it',
	target: 'point',
	range: DRAGON_REACH.hellOnEarth.range,
	cooldown: 28,
	castTime: 1.2,
	aim: { shape: 'circle', radius: HELL_RADIUS },
	effects: [
		{
			type: 'zone',
			duration: 8,
			radius: HELL_RADIUS,
			// every quarter of a second (a zone's pace): 28 a second to units, 120 to buildings
			effects: [
				{ type: 'damage', amount: 7, damageType: 'magic', radius: HELL_RADIUS, kinds: ['unit'], affects: 'enemies' },
				{ type: 'damage', amount: 30, damageType: 'magic', radius: HELL_RADIUS, kinds: ['building'], affects: 'enemies' },
				{ type: 'burn', act: 'light', radius: HELL_RADIUS },
				{ type: 'foliage', act: 'ignite', radius: HELL_RADIUS }
			],
			onEnd: [{ type: 'foliage', act: 'ruin', how: 'scorch', radius: HELL_RADIUS }]
		}
	]
}

/** One enemy taken up into the air, thrown down, and killed */
const execution: AbilityDef = {
	id: DRAGON_ABILITY.dragonExecution,
	name: 'Execution',
	description: 'Carries an enemy into the air and throws it to the ground: it dies',
	target: 'unit',
	targets: { enemies: true, kinds: ['unit'] },
	range: DRAGON_REACH.execution.range,
	cooldown: 35,
	castTime: 0.6,
	effects: [
		{ type: 'buff', buff: DRAGON_BUFF.seized },
		// up and over to the dragon's feet, in the time the hold lasts
		{ type: 'knockback', direction: 'towards', distance: 5, speed: 3.4, leap: 7 }
	]
}

/** Wrapped in its wings for a few seconds, then the wings thrown open: a gust that throws back whoever is close */
const wingShieldAbility: AbilityDef = {
	id: DRAGON_ABILITY.dragonWingShield,
	name: 'Wing Shield',
	description: 'Wraps itself in its wings for {duration}, then spreads them: enemies close by are thrown back',
	target: 'none',
	cooldown: 26,
	effects: [{ type: 'buff', buff: DRAGON_BUFF.wingShield, on: 'caster' }]
}

export const dragonAbilities: AbilityDef[] = [emberBreath, callBrood, hellOnEarth, execution, wingShieldAbility]
