/** What each player's screen is told of the match, beside what it sees: who is who, the score, who is down and for how long */
import {
	type Entity,
	heroOf,
	heroState,
	heroTally,
	inventorySlots,
	lastHitsOf,
	patchAt,
	purchases,
	respawnIn,
	sellValue,
	shopNear,
	undoable,
	type World
} from '@v12-engine/engine'
import { type BoneKind, bonesOf, boneTold } from './bones'
import { deathOf, type News, newsOf, towersOf } from './deaths'
import { doorTold, goneFor } from './door'
import { gaolTold } from './gaol'
import { liesOnMinimap } from './heroes/whist'
import { gathering } from './march'
import { CLOCK, DAY, LONG_NIGHT, MARCH, SIDE_IDS, SIDES } from './numbers'
import { practiceOf, type PracticeTold, practiceTold } from './practice'
import { partLeft } from './resources'
import { type Course, courseOf, type Scored, scoredBy } from './score'
import { GRASS } from './tiles'
import { VOW_IDS } from './vows'

export interface HeroTold {
	player: number
	name: string
	side: 'sworn' | 'forsworn'
	/** Its unit type */
	hero: string
	level: number
	kills: number
	deaths: number
	assists: number
	minions: number
	/** The vow they took */
	vow?: string
	/** Seconds until it is back, while it is down */
	back: number
	/** Of one's own side only */
	id?: number
	health?: number
	/** What is left of their mana, or of what they have for it: none where they pay with nothing */
	mana?: number
	/** All the gold they have made */
	gold?: number
	/** They stand in tall grass: seen there by the other side, or not */
	grass?: 'hidden' | 'seen'
}

export interface MatchTold {
	/** Whole seconds since the match began */
	time: number
	/** Kills of heroes, by side */
	kills: { sworn: number; forsworn: number }
	/** Towers and gatehouses each side has brought down */
	towers: { sworn: number; forsworn: number }
	heroes: HeroTold[]
	/** What comes next, and in how many seconds */
	next: { what: 'night' | 'dawn' | 'wave'; in: number }
	/** Where the dead of the day gather, against whom, and how many: from minute 3 on, by day */
	dead?: { lane: string; against: 'sworn' | 'forsworn'; size: number }
	/** The Oathbone that is awake, or will be within the minute, and where */
	bone?: ReturnType<typeof boneTold>
	/** The Gaol, while it walks, and the Last Door from shortly before it lights up */
	gaol?: ReturnType<typeof gaolTold>
	door?: ReturnType<typeof doorTold>
	/** What each side brought home */
	bones: Record<'sworn' | 'forsworn', readonly BoneKind[]>
	/** Where this side's minimap shows an enemy who is not there */
	lies?: ReturnType<typeof liesOnMinimap>
	/** How the player at this screen fell, while they are down: who did it, and what each took of them by what */
	fell?: { killer?: { type: string; player: number }; blows: { type: string; player: number; amount: number; by: Record<string, number> }[] }
	/** What the player at this screen trades with while they are down, as nobody sees the fallen: the shop at home, what they carry, what may be taken back */
	down?: Down
	/** Who fell lately, to whom: the last few */
	news: News[]
	/** What coming back at once costs, once it can be bought */
	buyback?: number
	/** What is asked for where this is no match but practice */
	practice?: PracticeTold
	/** Once it is over: what everybody did and carried, and the gold of both sides as it went */
	over?: { heroes: Record<number, Scored & { items: string[] }>; course: Course }
}

export interface Down {
	shop: number
	bag: ({ id: number; item: string; charges: number; sells: number } | null)[]
	undo?: { item: string; seconds: number }
}

/** Gold made is told by steps of so much: nobody reads the single pieces, and each change is sent */
const GOLD_TOLD = 50
/** Seconds somebody's fall is news */
const NEWS = 8

const share = (now: number, most: number) => (most > 0 ? Math.round((now / most) * 100) / 100 : 0)

/** Whether one of a side stands in tall grass, and whether that hides them: nobody of the other side sees them there */
function inGrass(world: World, hero: Entity): HeroTold['grass'] {
	if (!hero.alive || hero.hidden || !patchAt(world, GRASS, hero.pos.x, hero.pos.z)) return undefined
	const theirs = world.player(hero.owner).team === SIDES.sworn.team ? SIDES.forsworn : SIDES.sworn
	return world.isVisibleTo(hero, theirs.team) ? 'seen' : 'hidden'
}

function told(world: World, hero: Entity, ours: boolean): HeroTold {
	const tally = hero.get(heroTally)
	const player = world.player(hero.owner)
	const grass = ours ? inGrass(world, hero) : undefined
	const vow = hero.abilities.find(({ id }) => VOW_IDS.includes(id))?.id
	const left = partLeft(hero)
	return {
		player: hero.owner,
		name: player.name,
		side: player.team === SIDES.sworn.team ? 'sworn' : 'forsworn',
		hero: hero.def.id,
		level: heroOf(hero)?.level ?? 1,
		kills: tally?.kills ?? 0,
		deaths: tally?.deaths ?? 0,
		assists: tally?.assists ?? 0,
		minions: lastHitsOf(world, hero.owner).lastHits,
		...(vow && { vow }),
		back: hero.alive ? Math.ceil(goneFor(world, hero)) : Math.ceil(respawnIn(world, hero) ?? 0),
		...(ours && {
			id: hero.id,
			health: hero.alive ? share(hero.health, hero.maxHealth) : 0,
			...(left !== undefined && { mana: hero.alive ? share(left, 1) : 0 }),
			gold: Math.floor(scoredBy(world, hero.owner).earned / GOLD_TOLD) * GOLD_TOLD
		}),
		...(grass && { grass })
	}
}

/** What a hero who is down may trade, and where */
function tradesDown(world: World, hero: Entity): Down | undefined {
	const shop = shopNear(world, hero)
	if (!shop) return undefined
	const last = hero
		.get(purchases)
		?.filter((purchase) => undoable(world, hero, purchase))
		.at(-1)
	return {
		shop: shop.id,
		bag: (hero.get(inventorySlots) ?? []).map(
			(slot) => slot && { id: slot.id, item: slot.item, charges: slot.charges, sells: sellValue(world.registry, slot.item, slot.charges) }
		),
		...(last && { undo: { item: last.item, seconds: Math.max(0, Math.ceil(last.at + world.settings.shop.undo - world.time)) } })
	}
}

/** The next thing of the clock: the first wave, then nightfall and dawn by turns, until the night that stays */
function comes(world: World): MatchTold['next'] {
	const { time } = world
	if (time < CLOCK.firstWave && practiceOf(world)?.waves !== false) return { what: 'wave', in: Math.ceil(CLOCK.firstWave - time) }
	const day = DAY.length * ((DAY.dusk - DAY.dawn) / 24)
	const into = time % DAY.length
	if (time >= LONG_NIGHT.from) return { what: 'dawn', in: 0 }
	return into < day ? { what: 'night', in: Math.ceil(day - into) } : { what: 'dawn', in: Math.ceil(DAY.length - into) }
}

/** Everybody's match, whole: told to both sides, since there is nothing left to hide */
function lookedBack(world: World): NonNullable<MatchTold['over']> {
	const heroes: NonNullable<MatchTold['over']>['heroes'] = {}
	for (const hero of world.index.with(heroState))
		if (hero.def.hero)
			heroes[hero.owner] = { ...scoredBy(world, hero.owner), items: (hero.get(inventorySlots) ?? []).flatMap((slot) => (slot ? [slot.item] : [])) }
	return { heroes, course: courseOf(world) }
}

export function report(world: World, player: number): { match: MatchTold } {
	const { team } = world.player(player)
	const heroes = [...world.index.with(heroState)]
		.filter((hero) => hero.def.hero)
		.sort((a, b) => a.owner - b.owner)
		.map((hero) => told(world, hero, world.player(hero.owner).team === team))
	const kills = { sworn: 0, forsworn: 0 }
	for (const side of SIDE_IDS) kills[side] = heroes.filter((hero) => hero.side === side).reduce((sum, hero) => sum + hero.kills, 0)
	const next = comes(world)
	const own = [...world.index.with(heroState, player)][0]
	const buyback = own && !own.alive ? world.settings.heroes.buybackCost(world, own)?.gold : undefined
	const fell = own && !own.alive ? deathOf(own) : undefined
	const down = own && !own.alive ? tradesDown(world, own) : undefined
	const dead = world.time >= MARCH.told && !world.clock.night ? gathering(world) : undefined
	const bone = boneTold(world)
	const gaol = gaolTold(world)
	const door = doorTold(world)
	const lies = liesOnMinimap(world, team)
	const practice = practiceTold(world, player)
	return {
		match: {
			time: Math.floor(world.time),
			kills,
			towers: { ...towersOf(world) },
			heroes,
			next,
			news: newsOf(world).filter(({ at }) => world.time - at < NEWS),
			...(fell && { fell: { ...(fell.killer && { killer: fell.killer }), blows: fell.blows.slice(0, 5) } }),
			...(down && { down }),
			bones: { sworn: bonesOf(world, 'sworn'), forsworn: bonesOf(world, 'forsworn') },
			...(bone && { bone }),
			...(gaol && { gaol }),
			...(door && { door }),
			...(dead && { dead }),
			...(lies.length && { lies }),
			...(buyback !== undefined && { buyback }),
			...(practice && { practice }),
			...(world.winner !== null && { over: lookedBack(world) })
		}
	}
}
