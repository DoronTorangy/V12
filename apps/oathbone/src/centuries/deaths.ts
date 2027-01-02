/**
 * What every death of a hero is remembered by: who did it, and what of whose hurt them in the seconds before. The screen of who fell shows it, and the news
 * at the side; what made it more than a death (the first of the match, two in a row, a streak ended) is what it is called out by (`look/titles.ts`)
 */
import {
	damaged,
	defineComponent,
	defineListener,
	type Entity,
	type EntityId,
	entityDied,
	heroAssisted,
	heroShutdown,
	heroState,
	type World
} from '@v12-engine/engine'
import { GAOL_TYPE } from './gaol'
import { type Side, SIDE_IDS, sideOf, SIDES } from './numbers'

/** Seconds back from a death that a blow still counts to it */
const RECENT = 12
/** So many deaths are kept for the news: two whole sides in one fight, and what stood there */
const KEPT = 12
/** Seconds after a kill that the next one is counted with it, and after the fourth, when the fifth may have run */
const ROW = { next: 10, fifth: 30 }
/** So many kills without falling are a streak */
export const STREAK = 3

/** Who or what struck: a player's hero (or what it called), or something of the land's */
export interface Striker {
	/** The unit type, for its face and its name */
	type: string
	player: number
}
export interface Blows extends Striker {
	/** All it took, in health */
	amount: number
	/** By what: an ability's id, `attack` for plain blows */
	by: Record<string, number>
}
export interface Death {
	/** When, in seconds of the match */
	at: number
	killer?: Striker
	/** Who hurt them, the most first */
	blows: Blows[]
}
export interface News {
	id: number
	at: number
	victim: Striker
	killer?: Striker
	/** What fell where it was no hero */
	what?: 'tower' | 'gatehouse' | 'gaol'
	/** The heroes who had a hand in it */
	assists?: Striker[]
	/** The first hero of the match who fell to another */
	first?: true
	/** So many in a row, from two on */
	row?: number
	/** So many since the killer last fell, from `STREAK` on */
	streak?: number
	/** So many the fallen had since they last fell, from `STREAK` on, and the gold there was for ending it */
	ended?: number
	gold?: number
	/** They fell to whom they had last felled themselves */
	revenge?: true
	/** With them the whole side is down */
	ace?: true
}

/** What is counted for the news: each player's kills in a row and since they fell, whom each fell to last, and what stood and fell */
interface Counted {
	first: boolean
	row: Record<number, { count: number; at: number }>
	streak: Record<number, number>
	fellTo: Record<number, number>
	/** What the engine has told of a death that is about to be news */
	assists: Record<EntityId, Striker[]>
	gold: Record<EntityId, number>
	/** Towers and gatehouses each side has brought down */
	towers: Record<Side, number>
}

const hurts = defineComponent<(Striker & { at: number; amount: number; by: string })[]>({ id: 'rc.hurts' })
const death = defineComponent<Death>({ id: 'rc.death' })
const counted = defineComponent<Counted>({
	id: 'rc.counted-kills',
	default: () => ({ first: false, row: {}, streak: {}, fellTo: {}, assists: {}, gold: {}, towers: { sworn: 0, forsworn: 0 } })
})
const news = defineComponent<{ next: number; list: News[] }>({ id: 'rc.news', default: () => ({ next: 1, list: [] }) })

/** The hero behind something: itself, or the player's whose summons struck */
function strikerOf(world: World, source: Entity): Striker {
	if (!source.has(heroState)) for (const hero of world.index.with(heroState, source.owner)) return { type: hero.def.id, player: source.owner }
	return { type: source.def.id, player: source.owner }
}

export const deathOf = (hero: Entity): Death | undefined => hero.get(death)
export const newsOf = (world: World): News[] => world.state(news).list
/** Towers and gatehouses each side has brought down */
export const towersOf = (world: World): Readonly<Record<Side, number>> => world.state(counted).towers

/** What one hero felling another is beside a kill */
function countKill(world: World, victim: Entity, by: Striker): Partial<News> {
	const all = world.state(counted)
	const fallen = victim.owner
	const ended = all.streak[fallen] ?? 0
	const gold = all.gold[victim.id]
	all.streak[fallen] = 0
	delete all.row[fallen]
	const team = SIDES[sideOf(world.player(fallen).team)]
	const down = team.seats.flatMap((seat) => [...world.index.with(heroState, seat)])
	const ace = down.length > 1 && down.every((hero) => hero === victim || !hero.alive)
	const more: Partial<News> = {
		...(ended >= STREAK && { ended, ...(gold && { gold }) }),
		...(ace && { ace })
	}
	// (a tower, a beast or a minion counts for nobody)
	if (![...world.index.with(heroState, by.player)].length || world.player(by.player).team === world.player(fallen).team) return more
	const before = all.row[by.player]
	const row = before && world.time - before.at <= (before.count >= 4 ? ROW.fifth : ROW.next) && before.count < 5 ? before.count + 1 : 1
	all.row[by.player] = { count: row, at: world.time }
	const streak = (all.streak[by.player] = (all.streak[by.player] ?? 0) + 1)
	const revenge = all.fellTo[by.player] === fallen
	if (revenge) delete all.fellTo[by.player]
	all.fellTo[fallen] = by.player
	const first = !all.first
	all.first = true
	return { ...more, ...(first && { first }), ...(row > 1 && { row }), ...(streak >= STREAK && { streak }), ...(revenge && { revenge }) }
}

export const deathComponents = [hurts, death, news, counted]

export const deathListeners = [
	defineListener({
		event: damaged,
		id: 'rc.hurts',
		run(world, { target, source, amount, attack, ability }) {
			if (!source || source === target || amount <= 0 || !target.has(heroState)) return
			const list = (target.get(hurts) ?? []).filter(({ at }) => world.time - at < RECENT)
			const striker = strikerOf(world, source)
			const by = attack || !ability ? 'attack' : ability
			// (what burns does so many times a second: one line of it)
			const same = list.find((one) => one.player === striker.player && one.type === striker.type && one.by === by)
			if (same) [same.amount, same.at] = [same.amount + amount, world.time]
			else list.push({ ...striker, at: world.time, amount, by })
			target.set(hurts, list)
		}
	}),
	// (both are said before the death itself is)
	defineListener({
		event: heroAssisted,
		id: 'rc.assists',
		run(world, { type, player, victim }) {
			const { assists } = world.state(counted)
			assists[victim] = [...(assists[victim] ?? []), { type, player }]
		}
	}),
	defineListener({
		event: heroShutdown,
		id: 'rc.shutdown',
		run(world, { hero, gold }) {
			world.state(counted).gold[hero] = gold
		}
	}),
	defineListener({
		event: entityDied,
		id: 'rc.deaths',
		run(world, { entity, killer, reason }) {
			const hero = entity.has(heroState)
			// (one who gives way to another in practice has not fallen)
			if (hero && reason === 'removed') return
			const { tags } = entity.def
			const what = tags?.includes('tower')
				? 'tower'
				: tags?.includes('gatehouse')
					? 'gatehouse'
					: entity.def.id === GAOL_TYPE && reason !== 'removed'
						? 'gaol'
						: undefined
			if (!hero && !what) return
			const by = killer && killer !== entity ? strikerOf(world, killer) : undefined
			const all = world.state(news)
			const counts = world.state(counted)
			if (what === 'tower' || what === 'gatehouse')
				for (const side of SIDE_IDS) if (SIDES[side].team !== world.player(entity.owner).team) counts.towers[side]++
			const assists = counts.assists[entity.id]
			const one: News = {
				id: all.next++,
				at: world.time,
				victim: { type: entity.def.id, player: entity.owner },
				...(by && { killer: by }),
				...(what && { what }),
				...(assists && { assists }),
				...(hero && by && countKill(world, entity, by))
			}
			delete counts.assists[entity.id]
			delete counts.gold[entity.id]
			all.list = [...all.list, one].slice(-KEPT)
			if (!hero) return
			const blows = new Map<string, Blows>()
			for (const { type, player, amount, by, at } of entity.get(hurts) ?? []) {
				if (world.time - at > RECENT) continue
				const key = `${player} ${type}`
				const from = blows.get(key) ?? { type, player, amount: 0, by: {} }
				from.amount += amount
				from.by[by] = (from.by[by] ?? 0) + amount
				blows.set(key, from)
			}
			entity.set(death, { at: world.time, ...(by && { killer: by }), blows: [...blows.values()].sort((a, b) => b.amount - a.amount) })
			entity.set(hurts, [])
		}
	})
]
