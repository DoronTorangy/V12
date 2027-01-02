/**
 * The numbers of a match of The Red Centuries in one place (`design/red-centuries/plan.md`): its clock, what is paid, how a hero grows.
 * Lengths are in cells, times in seconds
 */
import type { EntityState, UnitTypeDef } from '@v12-engine/engine'

/** When things happen, from the start of a match */
export const CLOCK = {
	firstWave: 30,
	/** (seldom enough that one wave is mostly gone before the next is there: `MINION_BLOWS`) */
	everyWave: 40,
	/** The jungle wakes, and how long a camp takes to be back */
	camps: 75,
	campsBack: 100,
	/** The outer towers are hard to hurt until then */
	outerTowers: 12 * 60,
	/** A fallen hero may be bought back from then on, once a match */
	buyback: 20 * 60
} as const

/** Four minutes of day and two of night, from the first light: night falls at 4:00, 10:00, 16:00 and so on */
export const DAY = { length: 360, start: 4, dawn: 4, dusk: 20 } as const

/** From then on it stays night, and what stands weakens: by such a part of its armour each minute */
export const LONG_NIGHT = { from: 28 * 60, weaker: 0.1 } as const

/** The dead who walk at nightfall: one for so many who fell on the lane, a hero counting for more, and never more than about two waves */
export const MARCH = {
	deadForOne: 7,
	hero: 5,
	most: 14,
	/** How far from a lane a body still lies on it */
	reach: 14,
	/** The part of one tower's health they can take in a night */
	ofTower: 1 / 3,
	/** From this minute on everybody is told where they gather */
	told: 3 * 60,
	/** In the Long Night: how often they come, and how many more each time */
	lateEvery: 90,
	lateMore: 0.12
} as const

/** The Oathbones: when they wake, and what their guardians' tricks are measured in */
export const BONES = {
	dawns: [6 * 60, 12 * 60, 18 * 60, 24 * 60],
	/** Seconds before its dawn that everybody is told which and where */
	told: 60,
	health: 1700,
	leash: 15,
	/** The part of a blow that goes through while its trick is not found */
	shut: 0.25,
	/** How long a lantern put out, a cracked shell, a mast's lightning keep it open */
	opened: 10,
	cracked: 6,
	pulled: 8,
	tide: 12,
	turn: 8,
	strike: 4,
	/** Blows until the Kilnback bursts */
	hot: 60,
	/** Seconds a bone nobody touches lies there */
	crumbles: 60
} as const

/** The Gaol: when it walks, and what being inside it is like */
export const GAOL = {
	/** From the night of minute 10 on, so long after nightfall */
	from: 10 * 60,
	after: 20,
	health: 2600,
	swallows: 15,
	reach: 4.5,
	holds: 6,
	/** The part of its health each second its fire takes of who is inside */
	burns: 0.07,
	/** The part of its own health a side has to take from outside to break somebody out */
	ribs: 0.08,
	/** The Keys: so many giants on each lane, one every so often, and the part of their health its heroes are mended to */
	giants: 3,
	giantsEvery: 50,
	mends: 0.75
} as const

/** The Last Door: when it lights up, and what it asks and gives */
export const DOOR = {
	at: [26 * 60, 30 * 60],
	told: 30,
	burns: 90,
	circle: 6,
	/** Seconds to stand there unopposed, and what each bone at home takes off */
	stand: 12,
	boneTakes: 2,
	/** Seconds somebody has to walk in, and how near an arch is in it */
	offered: 8,
	step: 1.2,
	/** Seconds they are gone, and the part of a blow those who are left are spared */
	gone: 60,
	spares: 0.2,
	host: 5200
} as const

/** Who walks is so much wider than its type says: as they are drawn larger too (`look/sizes.ts`), what is hit is what is seen */
export const WIDER = 1.15

/** Minions grow so much stronger by the minute, both sides' alike */
export const MINION_GROWTH = { health: 0.03, damage: 0.03 } as const

/**
 * What a minion's blow is worth by what it lands on: heroes outlive a wave, and a wave alone is slow to take a tower. About each other they are slower
 * while a hero is near enough (`reach`, in cells) to take the last hit and one of them is nearly down: that is the time a player has for it.
 * Where no hero is a wave fights in earnest (`alone`), or the lanes would fill up
 */
export const MINION_BLOWS = { hero: 0.4, structure: 0.4, minion: 1, nearlyDown: 0.45, nearly: 0.3, reach: 11, alone: 1.9 } as const

/** What a hero's plain attack deals to a minion on top: a last hit forgives being a little early */
export const LAST_HIT = { more: 12 } as const

export const GOLD = {
	start: 500,
	/** By itself, each second, from the first wave on */
	second: 3,
	kill: 300,
	/** On top of a kill, for ending a streak: with the kill's own, 700 at most */
	streakMost: 400
} as const

export const LAST_LEVEL = 15
/** Experience in all to be of a level: the fifth around minute 4 and the last around minute 24, for one alone on a lane */
export const xpForLevel = (level: number): number => 70 * (level - 1) * (level + 3)

/** Seconds until a fallen hero is back: 6 at the first level, 40 at the last */
export const fallenFor = (level: number): number => Math.round(6 + ((level - 1) * 34) / (LAST_LEVEL - 1))

/**
 * A hero's blow under way: for the last `part` of its windup, and `most` seconds at the most, a move no longer calls it off: it lands, and the hero moves
 * in the same moment. A target getting away calls it off only past so many cells more than it reaches (`reach`)
 */
export const SWING = { part: 0.35, most: 0.1, reach: 3 } as const

/** How near its own core a hero is mended, the part of its health and mana a second */
export const HOME = { reach: 9, part: 0.09 } as const

/** The two sides. Each has five seats, and a player of its own that nobody plays: whose its waves, towers and core are */
export const SIDES = {
	sworn: { team: 1, seats: [1, 2, 3, 4, 5], keeper: 11 },
	forsworn: { team: 2, seats: [6, 7, 8, 9, 10], keeper: 12 }
} as const
export type Side = keyof typeof SIDES
export const SIDE_IDS = Object.keys(SIDES) as Side[]
export const sideOf = (team: number): Side => (team === SIDES.sworn.team ? 'sworn' : 'forsworn')

/**
 * How a match is told over the line. At 80 ms there and back a click is seen after some 140 ms so, against 200 with the engine's own numbers (20 a second,
 * two in hand), which are for armies. One's own hero answers at once all the same: it is shown where it will be (`predict`), and a click is seen in the
 * next frame or two
 */
export const LINE = { sendRate: 30, player: { buffer: 1 }, predict: (_unit: EntityState, def: UnitTypeDef): boolean => !!def.hero } as const
