/**
 * The Dead March (`design/red-centuries/plan.md`, 5.1): whoever dies leaves a body on the nearest lane. At nightfall the dead of the day get up where most of
 * them lie and walk against the side that killed more of them there. They belong to the other side's keeper while they walk, so that side's waves go
 * with them, and every one put down pays whoever defends. In the Long Night they come for both sides, again and again
 */
import {
	defineComponent,
	defineHook,
	defineListener,
	type Entity,
	entityDied,
	heroState,
	type Lane,
	laneMinion,
	lanesOf,
	type SystemDef,
	type UnitTypeDef,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { LONG_NIGHT, MARCH, type Side, SIDE_IDS, sideOf, SIDES } from './numbers'

const WALKER = 'rendling'
const SPITTER = 'fleshhook'
const DEAD = 'dead'

const risen = (id: string, name: string, def: Pick<UnitTypeDef, 'radius' | 'stats' | 'attacks'>, gold: number): UnitTypeDef => ({
	id,
	name,
	kind: 'unit',
	// (a minion to everything that asks: towers go for it first, it grows with the minutes, its blows on what stands are soft)
	tags: ['minion', DEAD],
	corpse: false,
	supply: 0,
	sight: 7,
	bounty: [gold, gold],
	xp: 70,
	...def
})
export const marchUnits: UnitTypeDef[] = [
	risen(
		WALKER,
		'Risen dead',
		{
			radius: 0.42,
			stats: { health: 520, attackDamage: 16, attackSpeed: 0.8, attackRange: 0.6, moveSpeed: 3.2 },
			attacks: [{ damagePoint: 0.4, acquisitionRange: 6 }]
		},
		24
	),
	risen(
		SPITTER,
		'Risen spitter',
		{
			radius: 0.45,
			stats: { health: 340, attackDamage: 24, attackSpeed: 0.67, attackRange: 5, moveSpeed: 3.2 },
			attacks: [{ damagePoint: 0.5, acquisitionRange: 7, projectileSpeed: 14 }]
		},
		20
	)
]

type Counts = Record<Side, number>
/** Who killed how many on each lane since the last night, and which night was marched last */
const fallen = defineComponent<{ lanes: Record<string, Counts>; night: boolean; late: number }>({
	id: 'rc.fallen',
	default: () => ({ lanes: {}, night: false, late: 0 })
})
/** What the march of this night has done to something that stands, of its health */
const marched = defineComponent<{ night: number; dealt: number }>({ id: 'rc.marched' })
export const marchComponents = [fallen, marched]

const nightOf = (world: World) => Math.floor(world.time / 360)

function offLane(lane: Lane, at: Vec2): number {
	let best = Infinity
	for (let i = 1; i < lane.points.length; i++) {
		const [a, b] = [lane.points[i - 1], lane.points[i]]
		const [dx, dz] = [b.x - a.x, b.z - a.z]
		const t = Math.max(0, Math.min(((at.x - a.x) * dx + (at.z - a.z) * dz) / (dx * dx + dz * dz || 1), 1))
		best = Math.min(best, (at.x - a.x - dx * t) ** 2 + (at.z - a.z - dz * t) ** 2)
	}
	return best
}

/** The middle of a lane by its length, and the way it goes there */
function middleOf(lane: Lane): { at: Vec2; way: Vec2 } {
	const lengths = lane.points.slice(1).map((b, i) => Math.sqrt((b.x - lane.points[i].x) ** 2 + (b.z - lane.points[i].z) ** 2))
	let left = lengths.reduce((sum, length) => sum + length, 0) / 2
	for (const [i, length] of lengths.entries()) {
		if (left > length) {
			left -= length
			continue
		}
		const [a, b] = [lane.points[i], lane.points[i + 1]]
		const way = { x: (b.x - a.x) / length, z: (b.z - a.z) / length }
		return { at: { x: a.x + way.x * left, z: a.z + way.z * left }, way }
	}
	return { at: lane.points[0], way: { x: 1, z: 0 } }
}

const sizeOf = (dead: number) => Math.min(Math.round(dead / MARCH.deadForOne), MARCH.most)

/** Where the dead lie thickest now, whom they would walk against, and how many */
export function gathering(world: World): { lane: string; against: Side; size: number } | undefined {
	const { lanes } = world.state(fallen)
	let best: { lane: string; against: Side; size: number; dead: number } | undefined
	for (const lane in lanes) {
		const { sworn, forsworn } = lanes[lane]
		const dead = sworn + forsworn
		if (sworn === forsworn || (best && best.dead >= dead)) continue
		best = { lane, against: sworn > forsworn ? 'sworn' : 'forsworn', size: sizeOf(dead), dead }
	}
	return best && best.size > 0 ? { lane: best.lane, against: best.against, size: best.size } : undefined
}

/** Sends units down a lane as one of its waves goes, from the middle of it or from their own end */
export function down(world: World, path: string, owner: number, types: readonly string[], start: 'middle' | 'home'): Entity[] {
	const lane = lanesOf(world).find((lane) => lane.path === path)
	if (!lane) return []
	const from = lane.ends[0]?.player === owner ? 0 : 1
	const middle = middleOf(lane)
	const points = from === 0 ? lane.points : [...lane.points].reverse()
	const length = Math.sqrt((points[1].x - points[0].x) ** 2 + (points[1].z - points[0].z) ** 2)
	const at = start === 'middle' ? middle.at : points[0]
	const ahead =
		start === 'home'
			? { x: (points[1].x - points[0].x) / length, z: (points[1].z - points[0].z) / length }
			: from === 0
				? middle.way
				: { x: -middle.way.x, z: -middle.way.z }
	const sent = types.map((type, i) => {
		const [row, side] = [Math.floor(i / 4), types.length === 1 ? 0 : (i % 4) - 1.5]
		const unit = world.spawn(type, owner, {
			x: at.x - ahead.x * row * 1.2 - ahead.z * side * 1.1,
			z: at.z - ahead.z * row * 1.2 + ahead.x * side * 1.1
		})
		unit.set(laneMinion, { lane: path, from })
		return unit
	})
	const entities = sent.map(({ id }) => id)
	world.issue({ type: 'order', player: owner, entities, order: { type: 'attackPath', path, towards: from === 0 ? 'last' : 'first' } })
	return sent
}

/** Sends the dead down a lane from its middle, against a side */
export function march(world: World, path: string, against: Side, size: number): Entity[] {
	const types = Array.from({ length: size }, (_, i) => (Math.floor(i / 4) % 2 ? SPITTER : WALKER))
	return down(world, path, SIDES[against === 'sworn' ? 'forsworn' : 'sworn'].keeper, types, 'middle')
}

export const marchSystems: SystemDef[] = [
	{
		name: 'rc.march',
		every: 15,
		update(world) {
			const state = world.state(fallen)
			const { night } = world.clock
			if (world.time >= LONG_NIGHT.from) {
				const number = 1 + Math.floor((world.time - LONG_NIGHT.from) / MARCH.lateEvery)
				if (number <= state.late) return
				state.late = number
				const lane = gathering(world)?.lane ?? lanesOf(world)[0]?.path
				const size = Math.round(MARCH.most * 0.6 * (1 + MARCH.lateMore * (number - 1)))
				if (lane) for (const side of SIDE_IDS) march(world, lane, side, size)
				state.lanes = {}
				return
			}
			if (night === state.night) return
			state.night = night
			if (!night) return
			const next = gathering(world)
			if (next) march(world, next.lane, next.against, next.size)
			state.lanes = {}
		}
	}
]

export const marchListeners = [
	defineListener({
		event: entityDied,
		id: 'rc.bodies',
		run(world, { entity, killer }) {
			if (!killer || entity.isStructure || entity.def.tags?.includes(DEAD)) return
			const { team } = world.player(killer.owner)
			if (team !== SIDES.sworn.team && team !== SIDES.forsworn.team) return
			let [near, distance] = [undefined as string | undefined, MARCH.reach ** 2]
			for (const lane of lanesOf(world)) {
				const off = offLane(lane, entity.pos)
				if (off < distance) [near, distance] = [lane.path, off]
			}
			if (near === undefined) return
			const counts = (world.state(fallen).lanes[near] ??= { sworn: 0, forsworn: 0 })
			counts[sideOf(team)] += entity.has(heroState) ? MARCH.hero : 1
		}
	})
]

export const marchHooks = [
	// the dead alone take a third of a tower at most, each night
	defineHook({
		hook: 'beforeDamage',
		id: 'rc.soft',
		run(world, event) {
			const { target, source } = event
			if (event.cancelled || !target.isStructure || !source?.def.tags?.includes(DEAD)) return
			const night = nightOf(world)
			const before = target.get(marched)
			const dealt = before?.night === night ? before.dealt : 0
			event.amount = Math.min(event.amount, Math.max(target.maxHealth * MARCH.ofTower - dealt, 0))
			if (event.amount <= 0) return event.cancel()
			target.set(marched, { night, dealt: dealt + event.amount })
		}
	})
]
