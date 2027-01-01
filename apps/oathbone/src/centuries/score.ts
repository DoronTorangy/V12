/** What a match is looked back on by once it is over: the damage each hero did, the gold they made, and how far ahead a side was, minute by minute */
import { damaged, defineComponent, defineListener, entityDied, heroState, type SystemDef, type World } from '@v12-engine/engine'
import { SEATS } from './match'
import { SIDE_IDS, SIDES } from './numbers'
import { CORE } from './units'

/** Seconds between two notes of what each side has made */
export const NOTED = 30

export interface Scored {
	/** Damage done to heroes of the other side, by the hero and by what it called */
	dealt: number
	/** All the gold made, what was spent of it included */
	earned: number
}
/** Gold made by each side, every `NOTED` seconds from the start */
export type Course = Record<'sworn' | 'forsworn', number[]>

const tally = defineComponent<{ dealt: Record<number, number>; earned: Record<number, number>; had: Record<number, number>; course: Course }>({
	id: 'rc.score',
	default: () => ({ dealt: {}, earned: {}, had: {}, course: { sworn: [], forsworn: [] } })
})

export const scoredBy = (world: World, player: number): Scored => {
	const { dealt, earned } = world.state(tally)
	return { dealt: Math.round(dealt[player] ?? 0), earned: Math.round(earned[player] ?? 0) }
}
export const courseOf = (world: World): Course => world.state(tally).course

/** Gold more than a player had a moment ago is gold made: what is spent in the same moment is not told apart, and is little */
function count(world: World): void {
	const all = world.state(tally)
	for (const seat of SEATS) {
		const player = world.players.get(seat)
		if (!player) continue
		const gold = player.resources.gold ?? 0
		const before = all.had[seat] ?? 0
		if (gold > before) all.earned[seat] = (all.earned[seat] ?? 0) + gold - before
		all.had[seat] = gold
	}
}

export const scoreComponents = [tally]
/** How far around a core that fell everybody sees it, and how long: the camera goes there (`client/over.ts`) */
const LAST_LOOK = { radius: 13, seconds: 60 }

export const scoreListeners = [
	defineListener({
		event: entityDied,
		id: 'rc.last-look',
		run(world, { entity }) {
			if (entity.def.id !== CORE) return
			for (const side of SIDE_IDS) world.reveal(SIDES[side].team, entity.pos, LAST_LOOK.radius, LAST_LOOK.seconds, { quiet: true })
		}
	}),
	defineListener({
		event: damaged,
		id: 'rc.score',
		run(world, { target, source, amount }) {
			if (!source || amount <= 0 || !target.has(heroState) || !SEATS.includes(source.owner)) return
			if (world.player(source.owner).team === world.player(target.owner).team) return
			const { dealt } = world.state(tally)
			dealt[source.owner] = (dealt[source.owner] ?? 0) + amount
		}
	})
]
export const scoreSystems: SystemDef[] = [
	{ name: 'rc.score', every: 3, update: count },
	{
		name: 'rc.course',
		every: 15,
		update(world) {
			const { earned, course } = world.state(tally)
			if (world.time < course.sworn.length * NOTED) return
			for (const side of SIDE_IDS) course[side].push(Math.round(SIDES[side].seats.reduce((sum, seat) => sum + (earned[seat] ?? 0), 0)))
		}
	}
]
