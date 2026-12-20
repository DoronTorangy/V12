import {
	applyBuff,
	type BuffDef,
	constructionFinished,
	defineComponent,
	defineEffect,
	defineEvent,
	defineListener,
	type AbilityDef,
	type EffectType,
	type Entity,
	type GamePack,
	inShape,
	type World
} from '@v12-engine/engine'
import { MSG, PLAYER, UNIT } from '../../ids'

/*
 * The Compact's line (`book-two.md` §6, `campaign.md` II.1): the map's path `line`, which the Reach agreed not to build
 * past. An Aldaren building finished with a cell of its footprint on the far side of it (the side of the map's
 * `redhandCamp`, east where the map has none) is the line crossed (`lineCrossed`), carried; a region a mission names
 * (`exemptFromLine`: II.1's joint land) does not count. The view draws the line as a dashed white mark on the ground
 * (`look/line.ts`), from what this sends (`lineDrawn`). A Kinsman pushes a cow (`push`): it is moved four cells away
 * from him and does not go back to its herder for a while, which is not an attack
 */

declare module '@v12-engine/engine' {
	interface EffectTypes {
		'warden.push': object
	}
}

/** Whether the line has been crossed, and the regions where building past it does not count */
export interface LineState {
	crossed: boolean
	exempt: string[]
	/** The buildings that crossed it, by type, for a line of the steward's and the debrief */
	by: string[]
}

export const lineState = defineComponent<LineState>({ id: 'warden.line', default: () => ({ crossed: false, exempt: [], by: [] }) })

/** The line crossed, the first time and every time after */
export const lineCrossed = defineEvent<{ building: number; type: string }>({ id: 'warden.lineCrossed', replicate: 'everyone' })
/** The line's points, for the view to draw: sent at the start and now and then, so a game loaded later has it too */
export const lineDrawn = defineEvent<{ points: { x: number; z: number }[] }>({ id: 'warden.lineDrawn', replicate: 'everyone' })

/** How far a push moves a cow */
export const PUSH = 4

/** The buildings that mark the line rather than cross it: a fence along it, a door in it */
const ON_THE_LINE = new Set<string>([UNIT.fence, UNIT.door])

const stateOf = (world: World) => world.state(lineState)

/** Whether the line has been crossed in this game */
export const lineWasCrossed = (world: World) => stateOf(world).crossed

/** Lets building past the line in a region not count (II.1's joint land), or count again */
export function exemptFromLine(world: World, region: string, exempt = true): void {
	const state = stateOf(world)
	const rest = state.exempt.filter((each) => each !== region)
	world.setState(lineState, { ...state, exempt: exempt ? [...rest, region] : rest })
}

/** Which side of a line of points a point is on: + or −, by the segment nearest it */
function sideOf(points: readonly { x: number; z: number }[], at: { x: number; z: number }): number {
	let best = Number.POSITIVE_INFINITY
	let side = 0
	for (let i = 1; i < points.length; i++) {
		const a = points[i - 1]
		const b = points[i]
		const [dx, dz] = [b.x - a.x, b.z - a.z]
		const t = Math.max(0, Math.min(1, ((at.x - a.x) * dx + (at.z - a.z) * dz) / (dx * dx + dz * dz || 1)))
		const d = Math.hypot(a.x + dx * t - at.x, a.z + dz * t - at.z)
		if (d >= best) continue
		best = d
		side = Math.sign(dx * (at.z - a.z) - dz * (at.x - a.x))
	}
	return side
}

/** Whether a point is past the line: on the side of the map's `redhandCamp`, or east of it where the map has none */
export function pastTheLine(world: World, at: { x: number; z: number }): boolean {
	if (!world.map.has('line')) return false
	const { points } = world.map.path('line')
	const far = world.map.has('redhandCamp') ? world.map.point('redhandCamp') : { x: Math.max(...points.map((each) => each.x)) + 100, z: points[0].z }
	const side = sideOf(points, at)
	return side !== 0 && side === sideOf(points, far)
}

/** The cells of a building's footprint, by their middles */
function cellsOf(building: Entity): { x: number; z: number }[] {
	const { w, d } = building.def.footprint ?? { w: 1, d: 1 }
	const [x0, z0] = [Math.floor(building.pos.x - w / 2), Math.floor(building.pos.z - d / 2)]
	return Array.from({ length: w * d }, (_, i) => ({ x: x0 + (i % w) + 0.5, z: z0 + Math.floor(i / w) + 0.5 }))
}

/** An Aldaren building finished past the line: the line crossed */
const builtPastTheLine = defineListener({
	id: 'warden.builtPastTheLine',
	event: constructionFinished,
	run(world, building) {
		if (building.owner !== PLAYER || ON_THE_LINE.has(building.def.id) || !world.map.has('line')) return
		const state = stateOf(world)
		const cells = cellsOf(building)
		if (!cells.some((cell) => pastTheLine(world, cell))) return
		if (state.exempt.some((region) => world.areas.has(region) && cells.every((cell) => inShape(world.areas.get(region).shape, cell)))) return
		world.setState(lineState, { ...state, crossed: true, by: [...state.by, building.def.id] })
		world.events.emit(lineCrossed, { building: building.id, type: building.def.id })
		world.hint(PLAYER, MSG['b2.fences.lineCrossed.1'], { seconds: 6 })
	}
})

/** The line's points for the view, at the start and every ten seconds */
const lineSystem = {
	name: 'warden.line',
	phase: 'cleanup' as const,
	every: 300,
	update(world: World) {
		if (world.map.has('line')) world.events.emit(lineDrawn, { points: world.map.path('line').points.map(({ x, z }) => ({ x, z })) })
	}
}

/** A cow pushed: it keeps away from its herder for a while */
export const lineBuffs: BuffDef[] = [{ id: 'pushed', name: 'Pushed', description: 'Driven off', duration: 6 }]

export const lineAbilities: AbilityDef[] = [
	{
		id: 'push',
		name: 'Push',
		description: 'Drives a cow off: four cells away from him, and not back to its herder for a while. Not an attack',
		hotkey: 'P',
		target: 'unit',
		targets: { allies: true, enemies: true, kinds: ['unit'] },
		range: 2,
		castTime: 0.5,
		cooldown: 2,
		effects: [{ type: 'warden.push' }]
	}
]

export const lineEffects: EffectType[] = [
	defineEffect({ type: 'warden.push', run: ({ world, caster, target }) => {
		if (!target?.alive || target.def.id !== UNIT.cow) return
		const [dx, dz] = [target.pos.x - caster.pos.x, target.pos.z - caster.pos.z]
		const length = Math.hypot(dx, dz) || 1
		applyBuff(world, target, 'pushed', 6, caster)
		const point = { x: target.pos.x + (dx / length) * PUSH, z: target.pos.z + (dz / length) * PUSH }
		world.issue({ type: 'order', player: target.owner, entities: [target.id], order: { type: 'move', point } })
	} })
]

/** The line, as a pack of the rules */
export function withLine(): GamePack {
	return { id: 'warden.line', components: [lineState], events: [lineCrossed, lineDrawn], systems: [lineSystem], listeners: [builtPastTheLine] }
}
