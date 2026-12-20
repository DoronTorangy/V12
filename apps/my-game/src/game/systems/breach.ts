import { areaShapeOf, cellsIn, defineComponent, defineEvent, defineListener, entityDied, type GamePack, type World } from '@v12-engine/engine'
import { TILE, UNIT } from '../../ids'
import { tileAt } from './terraform'
import { floodCells, wallCells } from './tide'

/*
 * The breach (`book-two.md` §5 "Destructible dyke, breach", `campaign.md` II.4): where a mission names the ground a dyke
 * keeps (`setEnclosure`: a region of the map), a piece of the dyke killed (the pick-riders dig it: `pickOnlyDykes`)
 * is a breach. The sea comes through it into the enclosure a field at a time (every few seconds the nearest dry
 * cells of it to the breach, a field's worth), and a dyke built again on the breach's cell (a Dredger's work, Sera's
 * Raise the Dyke) closes it: the water drains back out the way it came, as fast. The fields lost to the salt are counted
 * by how long the breaches stood open (`fieldsLost`: two to a minute)
 */

export interface Breach {
	/** The cell of the dyke that was dug */
	cell: number
	/** The enclosure's cells it has flooded, in the order it took them */
	flooded: number[]
	open: boolean
	/** When it next takes a field, or gives one back */
	next: number
}

export interface BreachState {
	/** The region the dyke keeps, and how often the sea takes a field of it */
	enclosure?: { region: string; every: number; field: number }
	breaches: Breach[]
	/** Seconds a breach stood open, all of them told */
	openSeconds: number
}

export const breachState = defineComponent<BreachState>({ id: 'warden.breach', default: () => ({ breaches: [], openSeconds: 0 }) })

export const breached = defineEvent<{ cell: number }>({ id: 'warden.breached', replicate: 'everyone' })
export const mended = defineEvent<{ cell: number }>({ id: 'warden.mended', replicate: 'everyone' })
export const fieldFlooded = defineEvent<{ cell: number; cells: number }>({ id: 'warden.fieldFlooded', replicate: 'everyone' })

/** Fields lost to the salt a minute a breach stands open */
export const LOST_A_MINUTE = 2

const stateOf = (world: World) => world.state(breachState)

/** The ground a dyke keeps: a region of the map; the sea takes a field of it (`field` cells) every `every` seconds */
export function setEnclosure(world: World, region: string, { every = 4, field = 8 }: { every?: number; field?: number } = {}): void {
	world.setState(breachState, { ...stateOf(world), enclosure: { region, every, field } })
}

/** The fields lost to the salt so far */
export const fieldsLost = (world: World) => Math.floor((stateOf(world).openSeconds / 60) * LOST_A_MINUTE)

/** The breaches open now */
export const openBreaches = (world: World) => stateOf(world).breaches.filter((each) => each.open)

/** The enclosure's cells */
function enclosureCells(world: World): Set<number> {
	const enclosure = stateOf(world).enclosure
	const shape = enclosure && areaShapeOf({ region: enclosure.region }, world.map.regions)
	return new Set(shape ? cellsIn(world.terrain, shape) : [])
}

/** The next field of the enclosure the sea takes from a breach: the dry cells nearest it through the water it has */
function nextField(world: World, breach: Breach, inside: Set<number>, size: number, walls: Set<number>): number[] {
	const { width, depth, water } = world.terrain
	const taken = new Set(breach.flooded)
	const seen = new Set<number>([breach.cell])
	const queue = [breach.cell]
	const out: number[] = []
	for (let i = 0; i < queue.length && out.length < size; i++) {
		const cell = queue[i]
		const [x, z] = [cell % width, Math.floor(cell / width)]
		for (const next of [x > 0 ? cell - 1 : -1, x < width - 1 ? cell + 1 : -1, z > 0 ? cell - width : -1, z < depth - 1 ? cell + width : -1]) {
			if (next < 0 || seen.has(next) || !inside.has(next) || walls.has(next)) continue
			seen.add(next)
			// through what it has already, to what is dry beyond
			if (taken.has(next) || water[next] !== 0) {
				queue.push(next)
				continue
			}
			out.push(next)
			queue.push(next)
			if (out.length >= size) break
		}
	}
	return out
}

/** A dyke piece down inside a mission that keeps an enclosure: a breach where it stood */
const dykeDown = defineListener({
	id: 'warden.dykeDown',
	event: entityDied,
	run(world, { entity, reason }) {
		const state = stateOf(world)
		if (entity.def.id !== UNIT.dyke || !state.enclosure || reason === 'removed') return
		const cell = Math.floor(entity.pos.z) * world.terrain.width + Math.floor(entity.pos.x)
		if (state.breaches.some((each) => each.cell === cell && each.open)) return
		const was = state.breaches.find((each) => each.cell === cell)
		const breach: Breach = { cell, flooded: was?.flooded ?? [], open: true, next: world.time + state.enclosure.every }
		world.setState(breachState, { ...state, breaches: [...state.breaches.filter((each) => each !== was), breach] })
		world.events.emit(breached, { cell })
	}
})

/** Twice a second: each breach open takes a field when its time comes, each mended gives one back */
const breachSystem = {
	name: 'warden.breach',
	phase: 'cleanup' as const,
	every: 15,
	update(world: World) {
		const state = stateOf(world)
		if (!state.enclosure || !state.breaches.length) return
		const walls = wallCells(world)
		const inside = enclosureCells(world)
		let openSeconds = state.openSeconds
		const breaches = state.breaches.map((breach) => {
			let { open, flooded, next } = breach
			if (open && walls.has(breach.cell)) {
				open = false
				next = world.time + state.enclosure!.every
				world.events.emit(mended, { cell: breach.cell })
			}
			if (open) openSeconds += 0.5
			if (world.time < next) return { ...breach, open, next }
			next = world.time + state.enclosure!.every
			if (open) {
				const field = nextField(world, { ...breach, flooded }, inside, state.enclosure!.field, walls)
				if (field.length) {
					floodCells(world, field, 1)
					flooded = [...flooded, ...field]
					world.events.emit(fieldFlooded, { cell: breach.cell, cells: field.length })
				}
			} else if (flooded.length) {
				// drained back the way it came: the last field taken first
				const field = flooded.slice(-state.enclosure!.field)
				floodCells(world, field, 0)
				flooded = flooded.slice(0, -field.length)
			}
			return { ...breach, open, flooded, next }
		})
		world.setState(breachState, { ...state, breaches: breaches.filter((each) => each.open || each.flooded.length), openSeconds })
	}
}

/** The fields of the enclosure under water now: its `field` tiles the sea has */
export function fieldsUnderWater(world: World): number {
	let count = 0
	for (const breach of stateOf(world).breaches) for (const cell of breach.flooded) if (tileAt(world, cell) === TILE.field) count++
	return count
}

/** The breach, as a pack of the rules */
export function withBreach(): GamePack {
	return {
		id: 'warden.breach',
		components: [breachState],
		events: [breached, mended, fieldFlooded],
		systems: [breachSystem],
		listeners: [dykeDown]
	}
}
