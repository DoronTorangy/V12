/** What each player's screen is told of the match, beside what it sees: who is who, the score, who is down and for how long */
import { type Entity, heroOf, heroState, heroTally, lastHitsOf, respawnIn, type World } from '@v12-engine/engine'
import { CLOCK, SIDE_IDS, SIDES } from './numbers'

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
	/** Seconds until it is back, while it is down */
	back: number
	/** Of one's own side only */
	id?: number
	health?: number
	mana?: number
	items?: string[]
}

export interface MatchTold {
	/** Whole seconds since the match began */
	time: number
	/** Kills of heroes, by side */
	kills: { sworn: number; forsworn: number }
	heroes: HeroTold[]
	/** What comes next, and in how many seconds */
	next: { what: 'wave'; in: number }
	/** What coming back at once costs, once it can be bought */
	buyback?: number
}

const share = (now: number, most: number) => (most > 0 ? Math.round((now / most) * 100) / 100 : 0)

function told(world: World, hero: Entity, ours: boolean): HeroTold {
	const tally = hero.get(heroTally)
	const player = world.player(hero.owner)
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
		back: hero.alive ? 0 : Math.ceil(respawnIn(world, hero) ?? 0),
		...(ours && { id: hero.id, health: hero.alive ? share(hero.health, hero.maxHealth) : 0, mana: hero.alive ? share(hero.mana, hero.maxMana) : 0 })
	}
}

export function report(world: World, player: number): { match: MatchTold } {
	const { team } = world.player(player)
	const heroes = [...world.index.with(heroState)]
		.filter((hero) => hero.def.hero)
		.sort((a, b) => a.owner - b.owner)
		.map((hero) => told(world, hero, world.player(hero.owner).team === team))
	const kills = { sworn: 0, forsworn: 0 }
	for (const side of SIDE_IDS) kills[side] = heroes.filter((hero) => hero.side === side).reduce((sum, hero) => sum + hero.kills, 0)
	const since = world.time - CLOCK.firstWave
	const wait = since < 0 ? -since : CLOCK.everyWave - (since % CLOCK.everyWave)
	const own = [...world.index.with(heroState, player)][0]
	const buyback = own && !own.alive ? world.settings.heroes.buybackCost(world, own)?.gold : undefined
	return {
		match: { time: Math.floor(world.time), kills, heroes, next: { what: 'wave', in: Math.ceil(wait) }, ...(buyback !== undefined && { buyback }) }
	}
}
