/**
 * The Paladin fight's abilities, as data: the boss's six and his three passives, the party's eight, and their buffs.
 * What data cannot say is in `./feats.ts`: Shield Wall's block, the Zeal it gives, the words floated over the fight
 * and the sky that clears as the Paladin rises
 */
import type { AbilityDef, BuffDef } from '@v12-engine/engine'
import { PALADIN_ABILITY, PARTY_ABILITY, STANCE } from './units'

/** The fight's buffs, by id */
export const PALADIN_BUFF = {
	stunned: 'paladinStunned',
	slowed: 'paladinSlowed',
	taunted: 'paladinTaunted',
	burning: 'paladinBurning',
	zeal: 'paladinZeal',
	zealous: 'paladinZealous',
	shieldAway: 'paladinShieldAway',
	rallied: 'paladinRallied',
	fallen: 'paladinFallen',
	hallowed: 'paladinHallowed',
	challenged: 'vanguardChallenged',
	barrier: 'priestessBarrierShield',
	holdingTheLine: 'swordsmanHoldingTheLine'
} as const

/** How far the boss's abilities reach, and how wide: what they are written with, and what his brain weighs a cast by */
export const PALADIN_REACH = {
	shieldCharge: { range: 10 },
	judgementLeap: { range: 12, radius: 3.5 },
	shieldToss: { range: 9 },
	bladeStorm: { radius: 3.2 },
	consecration: { radius: 4.5 },
	battleCry: { radius: 7 }
} as const

/** How long Guardian Protector keeps him down before he rises */
export const FALLEN_SECONDS = 6

/** Zeal's stacks: at so many, his next swing cleaves */
export const ZEAL_MOST = 5

const FOES = { affects: 'enemies' } as const

export const paladinBuffs: BuffDef[] = [
	{ id: PALADIN_BUFF.stunned, name: 'Stunned', harmful: true, stun: true, duration: 1.5 },
	{ id: PALADIN_BUFF.slowed, name: 'Slowed', harmful: true, duration: 2.5, percent: { moveSpeed: -0.4 } },
	{ id: PALADIN_BUFF.taunted, name: 'Taunted', description: 'Made to fight the Paladin', harmful: true, control: 'taunt', duration: 3 },
	{
		id: PALADIN_BUFF.burning,
		name: 'Burning',
		description: 'On fire',
		harmful: true,
		duration: 4,
		onTick: { every: 1, effects: [{ type: 'damage', amount: 18, damageType: 'magic' }] }
	},
	{ id: PALADIN_BUFF.zeal, name: 'Zeal', description: 'Each block adds one: at five, his next swing cleaves', maxStacks: ZEAL_MOST, duration: 12 },
	{ id: PALADIN_BUFF.zealous, name: 'Zealous', description: 'His next swing cleaves all before him', duration: 10 },
	{ id: PALADIN_BUFF.shieldAway, name: 'Shield thrown', description: 'No blocking until his shield is back', duration: 3 },
	{ id: PALADIN_BUFF.rallied, name: 'Rallied', duration: 6, stats: { armor: 25, magicResist: 25 } },
	{
		id: PALADIN_BUFF.fallen,
		name: 'Fallen',
		description: 'Struck down: he does not stay down',
		down: true,
		stun: true,
		invulnerable: true,
		untargetable: true,
		dispellable: false,
		duration: FALLEN_SECONDS,
		// he rises: half his health back, those close thrown back and burnt by the light, the sky cleared a while
		onEnd: [
			{ type: 'heal', amount: 0, byMaxHealth: 0.5, on: 'caster' },
			{ type: 'knockback', distance: 5, speed: 14, leap: 1.4, radius: 5, ...FOES },
			{ type: 'damage', amount: 150, damageType: 'magic', radius: 5, ...FOES },
			{ type: 'paladinWord', word: 'knockedBack', radius: 5, ...FOES },
			{ type: 'buff', buff: PALADIN_BUFF.hallowed, on: 'caster' },
			{ type: 'paladinWord', word: 'risen', on: 'caster' },
			{ type: 'paladinSky', sky: 'day', over: 2 },
			{ type: 'after', delay: 9, effects: [{ type: 'paladinSky', sky: 'dusk', over: 5 }] }
		]
	},
	{ id: PALADIN_BUFF.hallowed, name: 'Hallowed', description: 'Risen in light: harder to hurt', duration: 12, stats: { armor: 30, magicResist: 30 } },
	{ id: PALADIN_BUFF.challenged, name: 'Challenged', duration: 5, stats: { armor: 30 } },
	{ id: PALADIN_BUFF.barrier, name: 'Barrier', description: 'A shield of light', duration: 6, shield: 450 },
	{
		id: PALADIN_BUFF.holdingTheLine,
		name: 'Holding the line',
		description: 'Rooted, shield set: far harder to hurt, and those who strike him are hurt back',
		duration: 4,
		root: true,
		stats: { armor: 60, magicResist: 40 }
	}
]

/** The boss: three passives, then what his brain casts */
const paladinAbilities: AbilityDef[] = [
	{
		id: PALADIN_ABILITY.paladinShieldWall,
		name: 'Shield Wall',
		description: 'Blows from his front are blocked one time in three, for 80% less: but not from behind, nor while his shield is thrown',
		target: 'passive',
		effects: []
	},
	{
		id: PALADIN_ABILITY.paladinOath,
		name: 'Oath of Vengeance',
		description: 'Each block gives Zeal; at five, his next swing cleaves everyone before him',
		target: 'passive',
		effects: [
			{
				type: 'onHit',
				whileBuff: PALADIN_BUFF.zealous,
				consumes: true,
				effects: [
					{ type: 'damage', amount: 240, damageType: 'physical', shape: 'cone', length: 3.5, angle: 1.8, ...FOES },
					{ type: 'paladinWord', word: 'cleave', on: 'caster' }
				]
			}
		]
	},
	{
		id: PALADIN_ABILITY.paladinGuardian,
		name: 'Guardian Protector',
		description: 'Once, struck down, he falls, his spirit rises, and he rises again with half his health as the sky clears',
		target: 'passive',
		effects: [
			{
				type: 'onFatal',
				health: 0.01,
				cooldown: 9999,
				effects: [
					{ type: 'buff', buff: PALADIN_BUFF.fallen, on: 'caster' },
					{ type: 'paladinWord', word: 'guardian', on: 'caster' }
				]
			}
		]
	},
	{
		id: PALADIN_ABILITY.paladinShieldCharge,
		name: 'Shield Charge',
		description: 'Rushes a foe and bashes it with his shield: stunned for {duration}',
		target: 'unit',
		targets: { enemies: true, kinds: ['unit'] },
		range: PALADIN_REACH.shieldCharge.range,
		cooldown: 12,
		castTime: 0.25,
		effects: [
			{
				type: 'dash',
				to: 'target',
				speed: 16,
				effects: [
					{ type: 'damage', amount: 140, damageType: 'physical' },
					{ type: 'buff', buff: PALADIN_BUFF.stunned },
					{ type: 'paladinWord', word: 'bash' }
				],
				collide: [{ type: 'knockback', distance: 2, speed: 10 }]
			}
		]
	},
	{
		id: PALADIN_ABILITY.paladinJudgementLeap,
		name: 'Judgement Leap',
		description: 'Leaps onto a crowd and slams the ground: {damage} round where he lands, and they are slowed',
		target: 'point',
		range: PALADIN_REACH.judgementLeap.range,
		cooldown: 16,
		castTime: 0.3,
		aim: { shape: 'circle', radius: PALADIN_REACH.judgementLeap.radius },
		effects: [
			{
				type: 'dash',
				distance: PALADIN_REACH.judgementLeap.range,
				speed: 14,
				leap: 3,
				effects: [
					{ type: 'damage', amount: 180, damageType: 'physical', radius: PALADIN_REACH.judgementLeap.radius, ...FOES },
					{ type: 'buff', buff: PALADIN_BUFF.slowed, radius: PALADIN_REACH.judgementLeap.radius, ...FOES },
					{ type: 'windGust', radius: 9, strength: 1.4, lasts: 1 },
					{ type: 'foliage', act: 'ruin', how: 'crush', radius: PALADIN_REACH.judgementLeap.radius }
				]
			}
		]
	},
	{
		id: PALADIN_ABILITY.paladinShieldToss,
		name: 'Shield Toss',
		description: 'Throws his shield, which bounces between three foes and comes back: no blocking until it does',
		target: 'unit',
		targets: { enemies: true, kinds: ['unit'] },
		range: PALADIN_REACH.shieldToss.range,
		cooldown: 14,
		castTime: 0.45,
		effects: [
			{ type: 'buff', buff: PALADIN_BUFF.shieldAway, on: 'caster' },
			{
				type: 'missile',
				speed: 18,
				homing: true,
				bounce: { count: 2, range: 6 },
				effects: [
					{ type: 'damage', amount: 110, damageType: 'physical' },
					{ type: 'buff', buff: PALADIN_BUFF.stunned, duration: 0.6 }
				]
			}
		]
	},
	{
		id: PALADIN_ABILITY.paladinBladeStorm,
		name: 'Blade Storm',
		description: 'A spinning strike: {damage} to everyone round him, thrown back',
		target: 'none',
		cooldown: 15,
		castTime: 0.5,
		aim: { shape: 'circle', radius: PALADIN_REACH.bladeStorm.radius },
		effects: [
			{ type: 'damage', amount: 200, damageType: 'physical', radius: PALADIN_REACH.bladeStorm.radius, ...FOES },
			{ type: 'knockback', distance: 2.5, speed: 12, radius: PALADIN_REACH.bladeStorm.radius, ...FOES },
			{ type: 'paladinWord', word: 'knockedBack', radius: PALADIN_REACH.bladeStorm.radius, ...FOES },
			{ type: 'windGust', radius: 6, strength: 1, lasts: 0.8 }
		]
	},
	{
		id: PALADIN_ABILITY.paladinConsecration,
		name: 'Consecration',
		description: 'Plants his sword: holy fire burns foes round him and heals him for {duration}, and sets the grass alight',
		target: 'none',
		cooldown: 22,
		castTime: 0.9,
		aim: { shape: 'circle', radius: PALADIN_REACH.consecration.radius },
		effects: [
			{
				type: 'zone',
				duration: 6,
				radius: PALADIN_REACH.consecration.radius,
				// a quarter of a second at a time (a zone's pace): 48 a second to foes, 100 to him
				effects: [
					{ type: 'damage', amount: 12, damageType: 'magic', radius: PALADIN_REACH.consecration.radius, ...FOES },
					{ type: 'heal', amount: 25, radius: PALADIN_REACH.consecration.radius, affects: 'allies' }
				]
			},
			{ type: 'foliage', act: 'ignite', radius: PALADIN_REACH.consecration.radius },
			{ type: 'burn', act: 'light', radius: PALADIN_REACH.consecration.radius }
		]
	},
	{
		id: PALADIN_ABILITY.paladinBattleCry,
		name: 'Battle Cry',
		description: 'A roar: foes round him must fight him for {duration}, and he is harder to hurt',
		target: 'none',
		cooldown: 20,
		castTime: 0.6,
		aim: { shape: 'circle', radius: PALADIN_REACH.battleCry.radius },
		effects: [
			{ type: 'buff', buff: PALADIN_BUFF.taunted, radius: PALADIN_REACH.battleCry.radius, ...FOES },
			{ type: 'buff', buff: PALADIN_BUFF.rallied, on: 'caster' },
			{ type: 'windGust', radius: 8, strength: 0.8, lasts: 1 }
		]
	}
]

/** The party: two each */
const partyAbilities: AbilityDef[] = [
	{
		id: PARTY_ABILITY.vanguardCleave,
		name: 'Cleave',
		description: 'A wide swing: {damage} to all before him',
		target: 'unit',
		targets: { enemies: true },
		range: 1.5,
		cooldown: 6,
		castTime: 0.4,
		effects: [{ type: 'damage', amount: 170, damageType: 'physical', shape: 'cone', length: 3, angle: 1.6, ...FOES }]
	},
	{
		id: PARTY_ABILITY.vanguardChallenge,
		name: 'Challenge',
		description: 'Calls out the foes round him: they must fight him for {duration}, and he braces',
		target: 'none',
		cooldown: 16,
		castTime: 0.4,
		effects: [
			{ type: 'buff', buff: PALADIN_BUFF.taunted, radius: 6, ...FOES },
			{ type: 'buff', buff: PALADIN_BUFF.challenged, on: 'caster' }
		]
	},
	{
		id: PARTY_ABILITY.rangerPowerShot,
		name: 'Power Shot',
		description: 'A drawn-out shot that goes through all in its way: {damage}',
		target: 'unit',
		targets: { enemies: true },
		range: 12,
		cooldown: 9,
		castTime: 0.8,
		effects: [{ type: 'missile', speed: 34, pierce: true, effects: [{ type: 'damage', amount: 280, damageType: 'physical' }] }]
	},
	{
		id: PARTY_ABILITY.rangerTumble,
		name: 'Tumble',
		description: 'Rolls out of the way',
		target: 'point',
		range: 5,
		cooldown: 7,
		effects: [{ type: 'dash', distance: 5, speed: 16 }]
	},
	{
		id: PARTY_ABILITY.sorceressFireball,
		name: 'Fireball',
		description: '{damage} where it bursts, which burns: and the grass with it',
		target: 'unit',
		targets: { enemies: true },
		range: 9,
		cooldown: 6,
		castTime: 0.6,
		manaCost: 60,
		effects: [
			{
				type: 'missile',
				speed: 15,
				homing: true,
				effects: [
					{ type: 'damage', amount: 190, damageType: 'magic', radius: 2, ...FOES },
					{ type: 'buff', buff: PALADIN_BUFF.burning, radius: 2, ...FOES },
					{ type: 'foliage', act: 'ignite', radius: 2 }
				]
			}
		]
	},
	{
		id: PARTY_ABILITY.sorceressFireWall,
		name: 'Wall of Fire',
		description: 'A line of fire for {duration}: what walks through it burns, and so does the grass',
		target: 'point',
		range: 8,
		cooldown: 18,
		castTime: 0.8,
		manaCost: 120,
		aim: { shape: 'line', length: 8, width: 1 },
		effects: [
			{
				type: 'zone',
				duration: 6,
				shape: 'line',
				length: 8,
				width: 1,
				effects: [{ type: 'damage', amount: 14, damageType: 'magic', shape: 'line', length: 8, width: 1, ...FOES }]
			},
			{ type: 'foliage', act: 'ignite', shape: 'line', length: 8, width: 1 }
		]
	},
	{
		id: PARTY_ABILITY.priestessMend,
		name: 'Mend',
		description: 'Heals an ally for {heal}',
		target: 'unit',
		targets: { allies: true, self: true },
		range: 9,
		cooldown: 4,
		castTime: 0.5,
		manaCost: 70,
		effects: [{ type: 'heal', amount: 340 }]
	},
	{
		id: PARTY_ABILITY.priestessBarrier,
		name: 'Barrier',
		description: 'A shield of light on an ally for {duration}',
		target: 'unit',
		targets: { allies: true, self: true },
		range: 9,
		cooldown: 14,
		castTime: 0.3,
		manaCost: 90,
		effects: [{ type: 'buff', buff: PALADIN_BUFF.barrier }]
	}
]

/** The swordsman's: what each stance has, and the change from one to the other */
const swordsmanAbilities: AbilityDef[] = [
	{
		id: PARTY_ABILITY.swordsmanShieldUp,
		name: 'Shield Up',
		description: 'Blows from his front are blocked half the time, for 70% less',
		target: 'passive',
		effects: []
	},
	{
		id: PARTY_ABILITY.swordsmanShieldBash,
		name: 'Shield Bash',
		description: 'A blow of the shield: {damage}, stunned a second',
		target: 'unit',
		targets: { enemies: true },
		range: 1.4,
		cooldown: 9,
		castTime: 0.3,
		effects: [
			{ type: 'damage', amount: 90, damageType: 'physical' },
			{ type: 'buff', buff: PALADIN_BUFF.stunned, duration: 1 },
			{ type: 'paladinWord', word: 'bash' }
		]
	},
	{
		id: PARTY_ABILITY.swordsmanHoldTheLine,
		name: 'Hold the Line',
		description: 'Sets himself for {duration}: rooted, far harder to hurt, and he hurts back who strikes him',
		target: 'none',
		cooldown: 16,
		effects: [{ type: 'buff', buff: PALADIN_BUFF.holdingTheLine, on: 'caster' }],
		// while he holds it, who strikes him up close is hurt back
		passive: [
			{
				type: 'onDamaged',
				melee: true,
				effects: [{ type: 'if', caster: { buff: PALADIN_BUFF.holdingTheLine }, effects: [{ type: 'damage', amount: 0, byDamage: 0.4 }] }]
			}
		]
	},
	{
		id: PARTY_ABILITY.swordsmanStance,
		name: 'Change Stance',
		description:
			'Defensive: shield up, slower, hitting softer, blocking and far harder to hurt. Aggressive: shield down, quicker, hitting far harder and healing by it, far easier to hurt',
		target: 'none',
		cooldown: 3,
		// into the aggressive stance, and out of it again cast once more (`toggle`): the word of the stance he is now in
		effects: [
			{ type: 'morph', into: STANCE.aggressive, toggle: true },
			{
				type: 'if',
				caster: { tags: ['aggressive'] },
				effects: [{ type: 'paladinWord', word: 'aggressive', on: 'caster' }],
				otherwise: [{ type: 'paladinWord', word: 'defensive', on: 'caster' }]
			}
		]
	},
	{
		id: PARTY_ABILITY.swordsmanBloodlust,
		name: 'Bloodlust',
		description: 'His blows heal him for a fifth of what they deal',
		target: 'passive',
		effects: [{ type: 'onHit', effects: [{ type: 'heal', amount: 0, byDamage: 0.2, on: 'caster' }] }]
	},
	{
		id: PARTY_ABILITY.swordsmanLunge,
		name: 'Lunge',
		description: 'Rushes a foe and runs it through: {damage}',
		target: 'unit',
		targets: { enemies: true },
		range: 7,
		cooldown: 8,
		effects: [{ type: 'dash', to: 'target', speed: 18, effects: [{ type: 'damage', amount: 210, damageType: 'physical' }] }]
	},
	{
		id: PARTY_ABILITY.swordsmanWhirlwind,
		name: 'Whirlwind',
		description: 'A spin: {damage} to everyone round him',
		target: 'none',
		cooldown: 10,
		castTime: 0.35,
		effects: [
			{ type: 'damage', amount: 190, damageType: 'physical', radius: 2.6, ...FOES },
			{ type: 'windGust', radius: 5, strength: 0.8, lasts: 0.7 }
		]
	}
]

export const paladinFightAbilities: AbilityDef[] = [...paladinAbilities, ...partyAbilities, ...swordsmanAbilities]
