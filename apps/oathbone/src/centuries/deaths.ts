/** What every death of a hero is remembered by: who did it, and what of whose hurt them in the seconds before. The screen of who fell shows it, and the news at the side */
import { damaged, defineComponent, defineListener, type Entity, entityDied, heroState, type World } from '@v12-engine/engine'

/** Seconds back from a death that a blow still counts to it */
const RECENT = 12
/** So many deaths are kept for the news at the side */
const KEPT = 6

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
	what?: 'tower' | 'gatehouse'
}

const hurts = defineComponent<(Striker & { at: number; amount: number; by: string })[]>({ id: 'rc.hurts' })
const death = defineComponent<Death>({ id: 'rc.death' })
const news = defineComponent<{ next: number; list: News[] }>({ id: 'rc.news', default: () => ({ next: 1, list: [] }) })

/** The hero behind something: itself, or the player's whose summons struck */
function strikerOf(world: World, source: Entity): Striker {
	if (!source.has(heroState)) for (const hero of world.index.with(heroState, source.owner)) return { type: hero.def.id, player: source.owner }
	return { type: source.def.id, player: source.owner }
}

export const deathOf = (hero: Entity): Death | undefined => hero.get(death)
export const newsOf = (world: World): News[] => world.state(news).list

export const deathComponents = [hurts, death, news]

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
	defineListener({
		event: entityDied,
		id: 'rc.deaths',
		run(world, { entity, killer }) {
			const hero = entity.has(heroState)
			const what = entity.def.tags?.includes('tower') ? 'tower' : entity.def.tags?.includes('gatehouse') ? 'gatehouse' : undefined
			if (!hero && !what) return
			const by = killer && killer !== entity ? strikerOf(world, killer) : undefined
			const all = world.state(news)
			const victim = { type: entity.def.id, player: entity.owner }
			all.list = [...all.list, { id: all.next++, at: world.time, victim, ...(by && { killer: by }), ...(what && { what }) }].slice(-KEPT) as News[]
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
