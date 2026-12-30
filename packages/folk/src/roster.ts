/**
 * The five races as the rules know them: ten units each over three tiers and three heroes, what every one costs and does in a
 * fight. What makes a race itself (its strength, its constraint, the abilities named here) is in `races.ts`, what its heroes can do in `heroes.ts`; how they
 * look in `looks.ts`. The numbers are balanced by the battles of `scripts/battles.ts`
 */
import type { UnitTypeDef } from '@v12-engine/engine'
import art from './folk.json'
import { USES } from './uses'

/** Each race: its units by tier (the first is the worker), its heroes, and what it is good and bad at, in a line each */
export const RACES = {
	brinehold: {
		name: 'Brinehold',
		strength: 'Every one of them wears a shell that takes the first blows and grows back',
		constraint: 'They are slow, and a shell only grows back near who brings the tide (Pearlseer, Deepcaller, Harborshell, Tidesworn, Krakenbride)',
		tiers: [
			['netmender', 'shoalguard', 'barbcaster'],
			['reefpiker', 'pearlseer', 'conchbreaker', 'brinewing'],
			['clawtide', 'deepcaller', 'harborshell']
		],
		heroes: ['tidesworn', 'krakenbride', 'whalebane']
	},
	coldforge: {
		name: 'Coldforge',
		strength: 'They heat up: every blow makes the next come sooner, for as long as they keep at it',
		constraint: 'Fired clay does not heal: nothing mends them but their own workers',
		tiers: [
			['ashraker', 'shardrunner', 'slagbarrel'],
			['embermaw', 'emberwright', 'kilnhurler', 'slagdrifter'],
			['kilnback', 'glazewarden', 'pyrecantor']
		],
		heroes: ['cinderhart', 'glazemother', 'fusewick']
	},
	windhollow: {
		name: 'Windhollow',
		strength: 'The fastest there are, and the first blow after a run lands much harder',
		constraint: 'They are of the herd: with fewer than two of their own near, they hit and stand far weaker',
		tiers: [
			['flockhand', 'gustcleaver', 'kitelancer'],
			['hawkflint', 'drumcaller', 'cragtalon', 'boltwain'],
			['thunderram', 'stormroc', 'galesinger']
		],
		heroes: ['stormshepherd', 'skyquiver', 'herdfather']
	},
	mothveil: {
		name: 'Mothveil',
		strength: 'On the move they fade from sight, and strike far harder out of it',
		constraint: 'They are frail, and magic burns them worse than anyone',
		tiers: [
			['silkspinner', 'gloomstitch', 'duskneedle'],
			['veildancer', 'lampkeeper', 'lullwing', 'sporelobber'],
			['thornmantle', 'hushweaver', 'gloomstag']
		],
		heroes: ['palewing', 'silkreaver', 'duskregent']
	},
	dreadmourn: {
		name: 'Dreadmourn',
		strength: 'Whoever falls near them gets up and fights for them, whoever they were',
		constraint:
			'Who got up rots, unless they keep killing or stand on dead ground; and of who stands guard over their own, or burns them, nobody gets up',
		tiers: [
			['marrowhand', 'fleshhook', 'spitejaw'],
			['liarmouth', 'bonewright', 'goreram', 'skinwing'],
			['dreadhulk', 'painchoir', 'promisebound']
		],
		heroes: ['skarneth', 'motherrend', 'aldrec']
	}
} as const
export type Race = keyof typeof RACES
/** Who is only there while somebody has called them: of a race, on no roster */
export const CALLED = ['krakenarm', 'rendling'] as const
/** The Windhollow who ride (`art/riders.py`): for the campaign, on no roster. Hessa is a captain of theirs, Kell the younger brother of Torrun, on his horse and on foot */
export const RIDERS = ['hornrider', 'hornrider_hessa', 'hornrider_kell', 'kell'] as const
export type Folk =
	(typeof RACES)[Race]['tiers'][number][number] | (typeof RACES)[Race]['heroes'][number] | (typeof CALLED)[number] | (typeof RIDERS)[number]
/** Every unit of a race, tier after tier, its heroes last */
export const unitsOf = (race: Race): Folk[] => [...RACES[race].tiers.flat(), ...RACES[race].heroes]
/** All there are: the rosters, and who is called */
export const FOLK: Folk[] = [...(Object.keys(RACES) as Race[]).flatMap(unitsOf), ...CALLED, ...RIDERS]

export interface Clip {
	seconds: number
	stride?: number
	marks?: { name: string; at: number }[]
}
export interface Person {
	race: Race
	about: string
	height: number
	triangles: number
	/** Where what it shoots leaves from, on a joint of its own */
	muzzle?: { at: string; offset: [number, number, number] }
	hold: { src: string; at: string }[]
	clips: Record<string, Clip>
}
const people = art.folk as unknown as Record<string, Person | undefined>
/** Whose model one of the Dreadmourn wears until its own is made (`art/build.py`): as soon as `folk.json` has it, that one is taken */
const STAND_INS: Partial<Record<Folk, Folk>> = {
	marrowhand: 'silkspinner',
	fleshhook: 'gloomstitch',
	spitejaw: 'embermaw',
	liarmouth: 'hushweaver',
	bonewright: 'lampkeeper',
	goreram: 'gloomstag',
	skinwing: 'lullwing',
	dreadhulk: 'clawtide',
	painchoir: 'pearlseer',
	promisebound: 'glazewarden',
	skarneth: 'duskregent',
	motherrend: 'silkreaver',
	aldrec: 'tidesworn',
	rendling: 'gloomstitch'
}
/** Whose model one is drawn with: its own */
export const wearing = (id: Folk): Folk => (people[id] ? id : (STAND_INS[id] ?? id))
/** What the art says of it, as it was made (`art/build.py`) */
export const person = (id: Folk): Person => (people[id] ?? { ...people[STAND_INS[id]!]!, race: 'dreadmourn' }) as Person

/** What a unit is for: how the tests and the battles tell them apart, and a tag of its type */
export type Role = 'worker' | 'line' | 'shooter' | 'caster' | 'siege' | 'flyer' | 'giant' | 'hero' | 'called'

export interface Fighter {
	role: Role
	/** How big it stands, times how its model was made */
	size: number
	health: number
	armor?: number
	damage: number
	/** Seconds from one blow to the next */
	every: number
	range?: number
	/** How fast what it shoots flies; nothing for blows */
	shot?: number
	move: number
	radius?: number
	cost: [gold: number, lumber?: number]
	supply: number
	mana?: number
	abilities?: string[]
	splash?: number
	/** Hits around who it strikes, a part of the blow each */
	cleave?: number
	flying?: true
	/** What it can hit: the ground when left out, for blows and engines; both for the rest that shoots */
	hits?: ('ground' | 'air')[]
	magic?: true
	/** Finds the unseen this near */
	sees?: number
	tags?: string[]
	/** The clips it attacks with, one of them each time */
	clips: string[]
}

const CHOPS = ['Melee_1H_Attack_Chop', 'Melee_1H_Attack_Slice_Diagonal', 'Melee_1H_Attack_Stab']
const CLAWS = ['Melee_1H_Attack_Chop', 'Melee_1H_Attack_Slice_Diagonal', 'Melee_Dualwield_Attack_Chop']
const TWIN = ['Melee_Dualwield_Attack_Chop', 'Melee_Dualwield_Attack_Slice', 'Melee_1H_Attack_Stab']
const GREAT = ['Melee_2H_Attack_Chop', 'Melee_2H_Attack_Slice', 'Melee_2H_Attack_Spin']
const BEAST = ['Melee_1H_Attack_Chop', 'Melee_1H_Attack_Slice_Diagonal']
const SPELL = ['Ranged_Magic_Shoot']
const SHOOT = ['Ranged_2H_Shoot']

export const FIGHTERS: Record<Folk, Fighter> = {
	// ---- Brinehold: slow, thick, behind their shells
	netmender: { role: 'worker', size: 1.05, health: 230, damage: 7, every: 1.4, move: 3.7, cost: [75], supply: 1, clips: CHOPS },
	shoalguard: { role: 'line', size: 1.16, health: 415, armor: 3, damage: 13, every: 1.4, move: 3.5, cost: [135], supply: 2, clips: CHOPS },
	barbcaster: {
		role: 'shooter',
		size: 1.12,
		health: 280,
		damage: 20,
		every: 1.8,
		range: 7,
		shot: 20,
		move: 3.5,
		cost: [140, 20],
		supply: 2,
		clips: SHOOT
	},
	reefpiker: {
		role: 'line',
		size: 1.24,
		health: 510,
		armor: 2,
		damage: 25,
		every: 1.6,
		range: 1.5,
		move: 3.6,
		cost: [190, 20],
		supply: 3,
		abilities: ['pikewall'],
		clips: ['Melee_2H_Attack_Stab', 'Melee_2H_Attack_Chop', 'Melee_2H_Attack_Slice']
	},
	pearlseer: {
		role: 'caster',
		size: 1.2,
		health: 350,
		damage: 13,
		every: 1.7,
		range: 6.5,
		shot: 14,
		magic: true,
		move: 3.5,
		mana: 200,
		cost: [160, 40],
		supply: 2,
		sees: 9,
		abilities: ['pearlmend'],
		tags: ['tide'],
		clips: SPELL
	},
	conchbreaker: {
		role: 'siege',
		size: 1.35,
		health: 460,
		damage: 65,
		every: 3.6,
		range: 11,
		shot: 12,
		splash: 2,
		move: 2.8,
		radius: 0.95,
		cost: [220, 80],
		supply: 4,
		clips: SHOOT
	},
	brinewing: {
		role: 'flyer',
		size: 1.35,
		health: 470,
		damage: 25,
		every: 1.7,
		range: 5,
		shot: 15,
		move: 4,
		radius: 0.8,
		flying: true,
		cost: [210, 50],
		supply: 3,
		abilities: ['brine'],
		clips: SPELL
	},
	clawtide: {
		role: 'giant',
		size: 1.7,
		health: 1200,
		armor: 5,
		damage: 45,
		every: 1.8,
		move: 3.4,
		radius: 0.85,
		cleave: 0.4,
		cost: [320, 60],
		supply: 5,
		tags: ['large'],
		clips: CLAWS
	},
	deepcaller: {
		role: 'caster',
		size: 1.34,
		health: 440,
		damage: 22,
		every: 1.8,
		range: 7,
		shot: 13,
		magic: true,
		move: 3.5,
		mana: 250,
		cost: [280, 90],
		supply: 4,
		abilities: ['undertow'],
		tags: ['tide'],
		clips: SPELL
	},
	harborshell: {
		role: 'giant',
		size: 1.3,
		health: 1400,
		armor: 6,
		damage: 38,
		every: 2.2,
		move: 3.1,
		radius: 1.3,
		cleave: 0.5,
		cost: [400, 100],
		supply: 6,
		abilities: ['harborlight'],
		tags: ['tide', 'large'],
		clips: BEAST
	},
	tidesworn: {
		role: 'hero',
		size: 1.62,
		health: 1660,
		armor: 7,
		damage: 46,
		every: 1.7,
		move: 3.5,
		cleave: 0.35,
		radius: 0.65,
		mana: 300,
		cost: [425, 100],
		supply: 6,
		abilities: ['breaker', 'standfast', 'highwater'],
		tags: ['tide'],
		clips: GREAT
	},
	krakenbride: {
		role: 'hero',
		size: 1.72,
		health: 800,
		armor: 2,
		damage: 28,
		every: 1.7,
		range: 7,
		shot: 14,
		magic: true,
		move: 3.4,
		radius: 0.65,
		mana: 300,
		cost: [425, 100],
		supply: 6,
		abilities: ['grasp', 'inkcloud', 'krakenrise'],
		tags: ['tide'],
		clips: SPELL
	},
	whalebane: {
		role: 'hero',
		size: 1.8,
		health: 1780,
		armor: 4,
		damage: 94,
		every: 1.8,
		range: 6,
		shot: 21,
		move: 3.5,
		radius: 0.65,
		mana: 300,
		cost: [425, 100],
		supply: 6,
		abilities: ['reelin', 'runthrough', 'lastiron'],
		clips: ['Throw']
	},
	// (one arm of what Krakenbride is wed to: it stands where it came up),
	krakenarm: {
		role: 'called',
		size: 1.5,
		health: 230,
		armor: 2,
		damage: 17,
		every: 1.5,
		range: 2.2,
		move: 0,
		radius: 0.5,
		cleave: 0.4,
		cost: [0],
		supply: 0,
		clips: ['Melee_2H_Attack_Chop', 'Melee_2H_Attack_Slice']
	},
	// ---- Coldforge: hits that come faster and faster, and nothing gets mended
	ashraker: {
		role: 'worker',
		size: 1.05,
		health: 230,
		damage: 7,
		every: 1.4,
		move: 3.7,
		mana: 100,
		cost: [75],
		supply: 1,
		abilities: ['rekiln'],
		clips: CHOPS
	},
	shardrunner: { role: 'line', size: 1.1, health: 350, armor: 1, damage: 11, every: 1.05, move: 4.2, cost: [130], supply: 2, clips: CLAWS },
	slagbarrel: {
		role: 'shooter',
		size: 1.14,
		health: 320,
		armor: 1,
		damage: 22,
		every: 1.7,
		range: 5,
		shot: 26,
		move: 3.6,
		cost: [150, 20],
		supply: 2,
		clips: SHOOT
	},
	embermaw: {
		role: 'line',
		size: 1.36,
		health: 395,
		armor: 2,
		damage: 19,
		every: 1.5,
		range: 3.5,
		shot: 15,
		magic: true,
		move: 4.2,
		radius: 0.6,
		cost: [200, 40],
		supply: 3,
		abilities: ['scorch'],
		clips: SPELL
	},
	emberwright: {
		role: 'caster',
		size: 1.22,
		health: 260,
		damage: 11,
		every: 1.7,
		range: 6.5,
		shot: 14,
		magic: true,
		move: 3.6,
		mana: 200,
		cost: [170, 50],
		supply: 2,
		sees: 9,
		abilities: ['cinderlob'],
		clips: SPELL
	},
	kilnhurler: {
		role: 'siege',
		size: 1.45,
		health: 340,
		damage: 44,
		every: 3.6,
		range: 11,
		shot: 11,
		splash: 2.3,
		move: 2.6,
		radius: 0.95,
		cost: [220, 90],
		supply: 4,
		clips: SHOOT
	},
	slagdrifter: {
		role: 'flyer',
		size: 1.05,
		health: 400,
		armor: 1,
		damage: 26,
		every: 2,
		range: 3.5,
		shot: 9,
		splash: 1.5,
		move: 3.3,
		radius: 0.9,
		flying: true,
		hits: ['ground'],
		cost: [220, 60],
		supply: 3,
		clips: SHOOT
	},
	kilnback: {
		role: 'giant',
		size: 1.7,
		health: 830,
		armor: 5,
		damage: 30,
		every: 1.9,
		move: 3,
		radius: 0.85,
		cleave: 0.45,
		cost: [330, 60],
		supply: 5,
		abilities: ['lastfire'],
		tags: ['large'],
		clips: CLAWS
	},
	glazewarden: {
		role: 'line',
		size: 1.52,
		health: 675,
		armor: 7,
		damage: 24,
		every: 1.5,
		move: 3.5,
		radius: 0.65,
		cost: [300, 60],
		supply: 4,
		abilities: ['glazeguard'],
		clips: CHOPS
	},
	pyrecantor: {
		role: 'caster',
		size: 1.42,
		health: 350,
		damage: 17,
		every: 1.8,
		range: 7,
		shot: 13,
		magic: true,
		move: 3.5,
		mana: 250,
		cost: [300, 110],
		supply: 4,
		abilities: ['kilnsong', 'sunfall'],
		clips: SPELL
	},
	cinderhart: {
		role: 'hero',
		size: 1.62,
		health: 1480,
		armor: 5,
		damage: 47,
		every: 1.4,
		move: 4.1,
		cleave: 0.4,
		radius: 0.65,
		mana: 300,
		cost: [425, 100],
		supply: 6,
		abilities: ['heartfire', 'cinderleap', 'phoenixfire'],
		clips: GREAT
	},
	glazemother: {
		role: 'hero',
		size: 1.75,
		health: 1260,
		armor: 8,
		damage: 34,
		every: 1.6,
		move: 3.5,
		radius: 0.65,
		mana: 300,
		cost: [425, 100],
		supply: 6,
		abilities: ['secondskin', 'firewall', 'secondfiring'],
		clips: CHOPS
	},
	fusewick: {
		role: 'hero',
		size: 1.78,
		health: 1550,
		armor: 3,
		damage: 74,
		every: 1.9,
		range: 9,
		shot: 13,
		splash: 1.6,
		move: 3.6,
		radius: 0.65,
		mana: 300,
		cost: [425, 100],
		supply: 6,
		abilities: ['kegtoss', 'rockethop', 'grandfinale'],
		clips: SHOOT
	},
	// ---- Windhollow: in fast, together, and gone again
	flockhand: { role: 'worker', size: 1.05, health: 220, damage: 7, every: 1.4, move: 4.4, cost: [75], supply: 1, clips: CHOPS },
	gustcleaver: { role: 'line', size: 1.16, health: 440, armor: 2, damage: 15, every: 1.35, move: 4.9, cost: [135], supply: 2, clips: CHOPS },
	kitelancer: {
		role: 'shooter',
		size: 1.12,
		health: 290,
		damage: 20,
		every: 1.6,
		range: 6,
		shot: 17,
		move: 5.1,
		cost: [140, 20],
		supply: 2,
		clips: ['Throw']
	},
	hawkflint: {
		role: 'shooter',
		size: 1.2,
		health: 270,
		damage: 36,
		every: 2.2,
		range: 9,
		shot: 34,
		move: 4.6,
		cost: [200, 40],
		supply: 3,
		sees: 11,
		clips: SHOOT
	},
	drumcaller: {
		role: 'caster',
		size: 1.24,
		health: 310,
		damage: 11,
		every: 1.7,
		range: 6,
		shot: 14,
		magic: true,
		move: 4.6,
		mana: 200,
		cost: [160, 40],
		supply: 2,
		abilities: ['quickbeat'],
		clips: SPELL
	},
	cragtalon: {
		role: 'line',
		size: 1.42,
		health: 450,
		armor: 1,
		damage: 24,
		every: 1.5,
		range: 5,
		shot: 15,
		move: 5.2,
		radius: 0.55,
		cost: [200, 40],
		supply: 3,
		abilities: ['ringback'],
		clips: ['Throw']
	},
	boltwain: {
		role: 'siege',
		size: 1.4,
		health: 390,
		damage: 71,
		every: 3.4,
		range: 11.5,
		shot: 22,
		splash: 1.3,
		move: 3.2,
		radius: 1,
		cost: [220, 80],
		supply: 4,
		clips: SHOOT
	},
	thunderram: {
		role: 'giant',
		size: 1.75,
		health: 1000,
		armor: 4,
		damage: 37,
		every: 1.9,
		range: 0.8,
		move: 5,
		radius: 1.05,
		cleave: 0.5,
		cost: [330, 60],
		supply: 5,
		abilities: ['trample'],
		tags: ['large'],
		clips: BEAST
	},
	// (they ride: quick, and a spear reaches further than an axe; for the campaign)
	hornrider: {
		role: 'line',
		size: 1.12,
		health: 560,
		armor: 2,
		damage: 21,
		every: 1.5,
		range: 0.9,
		move: 5.7,
		radius: 0.75,
		cost: [190, 20],
		supply: 3,
		tags: ['mounted'],
		clips: BEAST
	},
	hornrider_hessa: {
		role: 'line',
		size: 1.2,
		health: 1100,
		armor: 4,
		damage: 34,
		every: 1.35,
		range: 0.8,
		move: 5.7,
		radius: 0.75,
		cleave: 0.3,
		cost: [0],
		supply: 3,
		tags: ['mounted', 'captain'],
		clips: BEAST
	},
	hornrider_kell: {
		role: 'line',
		size: 1.16,
		health: 900,
		armor: 3,
		damage: 32,
		every: 1.3,
		range: 0.8,
		move: 5.9,
		radius: 0.75,
		cost: [0],
		supply: 3,
		tags: ['mounted', 'captain'],
		clips: BEAST
	},
	kell: {
		role: 'line',
		size: 1.16,
		health: 700,
		armor: 2,
		damage: 28,
		every: 1.25,
		move: 4.9,
		cost: [0],
		supply: 2,
		tags: ['captain'],
		clips: CHOPS
	},
	stormroc: {
		role: 'flyer',
		size: 1.45,
		health: 645,
		armor: 2,
		damage: 37,
		every: 1.8,
		range: 5,
		shot: 22,
		magic: true,
		move: 5.6,
		radius: 1.1,
		flying: true,
		cost: [330, 100],
		supply: 5,
		abilities: ['forkbolt'],
		tags: ['large'],
		clips: SPELL
	},
	galesinger: {
		role: 'caster',
		size: 1.36,
		health: 390,
		damage: 20,
		every: 1.7,
		range: 7,
		shot: 15,
		magic: true,
		move: 4.7,
		mana: 250,
		cost: [280, 90],
		supply: 4,
		abilities: ['squall'],
		clips: SPELL
	},
	stormshepherd: {
		role: 'hero',
		size: 1.7,
		health: 1300,
		armor: 3,
		damage: 53,
		every: 1.6,
		range: 7,
		shot: 20,
		magic: true,
		move: 4.7,
		radius: 0.65,
		mana: 300,
		cost: [425, 100],
		supply: 6,
		abilities: ['forklight', 'skybreak', 'tempest'],
		clips: SPELL
	},
	skyquiver: {
		role: 'hero',
		size: 1.68,
		health: 1420,
		armor: 2,
		damage: 60,
		every: 1.25,
		range: 9,
		shot: 28,
		move: 5,
		sees: 11,
		radius: 0.65,
		mana: 300,
		cost: [425, 100],
		supply: 6,
		abilities: ['fanquill', 'updraft', 'arrowfall'],
		clips: ['Ranged_Bow_Release']
	},
	herdfather: {
		role: 'hero',
		size: 1.45,
		health: 2000,
		armor: 5,
		damage: 62,
		every: 1.7,
		range: 0.8,
		move: 5.2,
		cleave: 0.4,
		radius: 0.95,
		mana: 300,
		cost: [425, 100],
		supply: 6,
		abilities: ['antlertoss', 'gatherhorn', 'stampede'],
		tags: ['large'],
		clips: GREAT
	},
	// ---- Mothveil: unseen, then all at once
	silkspinner: { role: 'worker', size: 1.05, health: 190, damage: 7, every: 1.4, move: 4, cost: [75], supply: 1, clips: CHOPS },
	gloomstitch: { role: 'line', size: 1.32, health: 363, damage: 14, every: 1.1, move: 4.5, cost: [130], supply: 2, clips: TWIN },
	duskneedle: {
		role: 'shooter',
		size: 1.14,
		health: 245,
		damage: 21,
		every: 1.6,
		range: 7.5,
		shot: 21,
		move: 4.3,
		cost: [140, 20],
		supply: 2,
		clips: ['Ranged_Bow_Release']
	},
	veildancer: {
		role: 'line',
		size: 1.22,
		health: 530,
		armor: 1,
		damage: 38,
		every: 1.4,
		move: 4.7,
		cleave: 0.5,
		cost: [190, 30],
		supply: 3,
		clips: [...GREAT, 'Melee_2H_Attack_Stab']
	},
	lampkeeper: {
		role: 'caster',
		size: 1.26,
		health: 360,
		damage: 19,
		every: 1.7,
		range: 6.5,
		shot: 13,
		magic: true,
		move: 4,
		mana: 200,
		cost: [160, 40],
		supply: 2,
		sees: 10,
		abilities: ['lamplight'],
		clips: SPELL
	},
	lullwing: {
		role: 'flyer',
		size: 1.4,
		health: 430,
		damage: 35,
		every: 1.7,
		range: 4.5,
		shot: 12,
		magic: true,
		move: 4.2,
		radius: 0.8,
		flying: true,
		cost: [210, 50],
		supply: 3,
		abilities: ['wingdust'],
		clips: SPELL
	},
	sporelobber: {
		role: 'siege',
		size: 1.35,
		health: 470,
		damage: 68,
		every: 3.6,
		range: 10.5,
		shot: 10,
		splash: 2,
		move: 2.8,
		radius: 1,
		cost: [220, 80],
		supply: 4,
		abilities: ['sporeburst'],
		clips: SHOOT
	},
	thornmantle: {
		role: 'line',
		size: 1.5,
		health: 1160,
		armor: 2,
		damage: 58,
		every: 1.1,
		move: 4.8,
		radius: 0.65,
		cost: [300, 60],
		supply: 4,
		abilities: ['thornvenom'],
		clips: TWIN
	},
	hushweaver: {
		role: 'caster',
		size: 1.36,
		health: 615,
		damage: 38,
		every: 1.8,
		range: 7,
		shot: 13,
		magic: true,
		move: 4,
		mana: 250,
		cost: [280, 90],
		supply: 4,
		abilities: ['lullaby'],
		clips: SPELL
	},
	gloomstag: {
		role: 'giant',
		size: 1.25,
		health: 1490,
		armor: 3,
		damage: 75,
		every: 1.7,
		range: 0.8,
		move: 5,
		radius: 1.05,
		mana: 200,
		cleave: 0.4,
		cost: [350, 90],
		supply: 5,
		abilities: ['nightfall'],
		tags: ['large'],
		clips: BEAST
	},
	palewing: {
		role: 'hero',
		size: 1.68,
		health: 1650,
		armor: 3,
		damage: 62,
		every: 1.5,
		move: 4.5,
		cleave: 0.35,
		radius: 0.65,
		mana: 300,
		cost: [425, 100],
		supply: 6,
		abilities: ['moonfall', 'moonwell', 'moonrise'],
		clips: GREAT
	},
	silkreaver: {
		role: 'hero',
		size: 1.62,
		health: 1850,
		armor: 2,
		damage: 85,
		every: 1.05,
		move: 5,
		radius: 0.85,
		mana: 300,
		cost: [425, 100],
		supply: 6,
		abilities: ['webline', 'cocoon', 'redthread'],
		clips: TWIN
	},
	duskregent: {
		role: 'hero',
		size: 1.62,
		health: 1000,
		armor: 2,
		damage: 42,
		every: 1.7,
		range: 7,
		shot: 14,
		magic: true,
		move: 4.2,
		radius: 0.65,
		mana: 300,
		cost: [425, 100],
		supply: 6,
		abilities: ['mirrorcourt', 'enthrall', 'eclipse'],
		clips: SPELL
	},
	// ---- Dreadmourn: whoever falls to them is one more
	marrowhand: { role: 'worker', size: 1.05, health: 210, damage: 7, every: 1.4, move: 3.8, cost: [75], supply: 1, clips: ['Melee_1H_Attack_Chop'] },
	fleshhook: {
		role: 'line',
		size: 1.16,
		health: 375,
		armor: 1,
		damage: 14,
		every: 1.3,
		move: 4.3,
		cost: [130],
		supply: 2,
		abilities: ['gaff'],
		clips: CLAWS
	},
	spitejaw: {
		role: 'shooter',
		size: 1.12,
		health: 280,
		damage: 18,
		every: 1.7,
		range: 6,
		shot: 17,
		move: 4.1,
		cost: [140, 20],
		supply: 2,
		abilities: ['sourspit'],
		clips: ['Ranged_1H_Shoot']
	},
	liarmouth: {
		role: 'caster',
		size: 1.24,
		health: 350,
		damage: 19,
		every: 1.7,
		range: 6.5,
		shot: 14,
		magic: true,
		move: 3.9,
		mana: 200,
		cost: [160, 50],
		supply: 2,
		sees: 9,
		abilities: ['whisper'],
		clips: SPELL
	},
	bonewright: {
		role: 'caster',
		size: 1.22,
		health: 345,
		damage: 17,
		every: 1.7,
		range: 6.5,
		shot: 13,
		magic: true,
		move: 3.7,
		mana: 200,
		cost: [170, 50],
		supply: 2,
		abilities: ['rouse'],
		clips: SPELL
	},
	goreram: {
		role: 'siege',
		size: 1.5,
		health: 800,
		armor: 4,
		damage: 53,
		every: 2.4,
		range: 0.8,
		move: 3.7,
		radius: 0.95,
		cleave: 0.4,
		cost: [220, 80],
		supply: 4,
		abilities: ['breach'],
		clips: ['Melee_2H_Attack_Chop']
	},
	skinwing: {
		role: 'flyer',
		size: 1.35,
		health: 455,
		damage: 31,
		every: 1.5,
		range: 2,
		shot: 24,
		move: 4.8,
		radius: 0.8,
		flying: true,
		cost: [210, 50],
		supply: 3,
		abilities: ['carrion'],
		clips: SPELL
	},
	dreadhulk: {
		role: 'giant',
		size: 1.75,
		health: 1760,
		armor: 4,
		damage: 80,
		every: 2,
		move: 3.4,
		radius: 0.95,
		cleave: 0.45,
		cost: [340, 70],
		supply: 5,
		abilities: ['gorge'],
		tags: ['large'],
		clips: ['Melee_2H_Attack_Chop', 'Melee_2H_Attack_Slice']
	},
	painchoir: {
		role: 'caster',
		size: 1.45,
		health: 640,
		damage: 36,
		every: 1.8,
		range: 7,
		shot: 13,
		magic: true,
		move: 3.7,
		radius: 0.6,
		mana: 250,
		cost: [290, 100],
		supply: 4,
		abilities: ['tornsong', 'outcry'],
		clips: SPELL
	},
	promisebound: {
		role: 'line',
		size: 1.5,
		health: 1230,
		armor: 4,
		damage: 58,
		every: 1.4,
		move: 4.3,
		radius: 0.65,
		cost: [300, 60],
		supply: 4,
		abilities: ['duesday'],
		clips: ['Melee_2H_Attack_Chop', 'Melee_2H_Attack_Slice']
	},
	skarneth: {
		role: 'hero',
		size: 2.05,
		health: 1740,
		armor: 4,
		damage: 99,
		every: 1.7,
		range: 7,
		shot: 15,
		magic: true,
		move: 3.9,
		radius: 0.75,
		mana: 300,
		cost: [425, 100],
		supply: 6,
		abilities: ['fairbargain', 'opengate', 'nobodyleft'],
		// (what he sends leaves his blade: he does not wave a hand at anybody)
		clips: ['Melee_2H_Attack_Slice', 'Melee_2H_Attack_Chop']
	},
	motherrend: {
		role: 'hero',
		size: 1.75,
		health: 1380,
		armor: 4,
		damage: 48,
		every: 1.4,
		move: 4.2,
		cleave: 0.4,
		radius: 0.8,
		mana: 300,
		cost: [425, 100],
		supply: 6,
		abilities: ['withchild', 'heartscream', 'thelitter'],
		clips: ['Melee_Dualwield_Attack_Chop', 'Melee_2H_Attack_Slice']
	},
	aldrec: {
		role: 'hero',
		size: 1.7,
		health: 2050,
		armor: 7,
		damage: 81,
		every: 1.7,
		move: 3.7,
		cleave: 0.4,
		radius: 0.65,
		mana: 300,
		cost: [425, 100],
		supply: 6,
		abilities: ['drownedlung', 'kingsword', 'knee'],
		clips: ['Melee_2H_Attack_Chop', 'Melee_2H_Attack_Slice']
	},
	// (what Mother Rend gets out of people: knee high, and never one alone)
	rendling: {
		role: 'called',
		size: 0.96,
		health: 120,
		damage: 10,
		every: 0.9,
		move: 5.2,
		radius: 0.3,
		cost: [0],
		supply: 0,
		clips: BEAST
	}
}

/** (two words where the id has run them together) */
const CALLED_BY: Partial<Record<Folk, string>> = { motherrend: 'Mother Rend', hornrider_hessa: 'Hessa', hornrider_kell: 'Kell' }
const title = (id: Folk) => CALLED_BY[id] ?? id[0].toUpperCase() + id.slice(1)
export const tierOf = (id: Folk): 1 | 2 | 3 | undefined => {
	const at = RACES[person(id).race].tiers.findIndex((tier) => (tier as readonly string[]).includes(id))
	return at < 0 ? undefined : ((at + 1) as 1 | 2 | 3)
}

/** The unit types */
export const units: UnitTypeDef[] = FOLK.map((id) => {
	const [of, made, tier] = [FIGHTERS[id], person(id), tierOf(id)]
	const blow = made.clips[of.clips[0]]?.marks?.[0].at ?? 0.4
	const hits = of.hits ?? (of.shot && !of.splash ? (['ground', 'air'] as const) : undefined)
	return {
		id,
		race: made.race,
		name: title(id),
		...(USES[id] && { description: USES[id] }),
		kind: 'unit',
		radius: of.radius ?? 0.45,
		tags: [of.role, ...(tier ? [`tier${tier}`] : []), ...(of.tags ?? [])],
		...(of.flying && { flying: true }),
		stats: {
			health: of.health,
			attackDamage: of.damage,
			attackSpeed: 1 / of.every,
			attackRange: of.range ?? 0.5,
			moveSpeed: of.move,
			armor: of.armor ?? 0,
			...(of.mana && { mana: of.mana, manaRegen: of.role === 'hero' ? 4 : 2 })
		},
		...(of.cost[0] && { cost: { gold: of.cost[0], lumber: of.cost[1] ?? 0 } }),
		supply: of.supply,
		buildTime: 12 + of.supply * 6,
		sight: 12,
		...(of.sees && { trueSight: of.sees }),
		...(of.abilities && { abilities: of.abilities }),
		...(of.role === 'worker' && { harvester: { capacity: 10, gatherTime: 1 } }),
		attacks: [
			{
				damagePoint: Math.min(blow, of.every * 0.6),
				acquisitionRange: Math.max(9, (of.range ?? 0) + 2),
				...(of.magic && { damageType: 'magic' as const }),
				...(of.shot && { projectileSpeed: of.shot }),
				...(hits && { targets: [...hits] }),
				...(of.splash && { splash: of.splash, ground: true, ...(!of.flying && { minRange: 2.5 }) }),
				...(of.cleave && { cleave: { part: of.cleave, radius: 1.6 } })
			}
		]
	}
})

// ---- who lives there and does not fight

export type Townsfolk = keyof typeof art.town

/** The people one belongs to, who fights or lives there */
export const raceOf = (id: Folk | Townsfolk): Race => (id in art.town ? (art.town[id as Townsfolk].race as Race) : person(id as Folk).race)

/** What they are called, and how much a blow takes to fell them */
const TOWN: Record<Townsfolk, { name: string; description: string; child?: true; health?: number; move?: number; radius?: number }> = {
	kiln_mother: { name: 'Mother of the kilns', description: 'Has not put the small one down since the ovens went cold' },
	kiln_child_1: { name: 'Girl of the kilns', description: 'The eldest, and she has decided not to cry', child: true },
	kiln_child_2: { name: 'Boy of the kilns', description: 'Thin, quick, and soot to the eyes', child: true },
	kiln_child_3: { name: 'Smallest of the kilns', description: 'The scarf goes round twice', child: true },
	salt_villager_1: { name: 'Fisher', description: 'Forty years at it, and the rope is never put down' },
	salt_villager_2: { name: 'Old woman of the quay', description: 'Has seen worse than you' },
	salt_villager_3: { name: 'Boy of the harbour', description: 'Barefoot, in a shirt too big for him', child: true },
	wood_mother: { name: 'Mother of the wood', description: 'Holds her shawl shut, and counts under her breath' },
	wood_elder: { name: 'One who came through the door', description: 'Has run once before, and knows how far is far enough' },
	wood_child_1: { name: 'Girl of the wood', description: 'Ten winters or sixty. She wanted to stay and see', child: true },
	wood_child_2: { name: 'Smallest of the wood', description: 'Still half in the cocoon, and not a sound out of it', child: true },
	steppehorse: { name: 'Horse of the steppe', description: 'Its rider is not coming back for it', health: 380, move: 5.7, radius: 0.75 }
}

/**
 * The townsfolk as unit types, for a mission to put on its map: they walk where they are told, hit nobody, and are made nowhere.
 * Of no race, as the rules see it: what makes a race strong (the shell, the herd) is for those who fight
 */
export const townsfolk: UnitTypeDef[] = Object.entries(TOWN).map(([id, { name, description, child, health, move, radius }]) => ({
	id,
	name,
	description,
	kind: 'unit',
	radius: radius ?? (child ? 0.35 : 0.45),
	tags: ['townsfolk'],
	stats: { health: health ?? (child ? 120 : 230), moveSpeed: move ?? 3.7 },
	supply: 0,
	sight: 7
}))
