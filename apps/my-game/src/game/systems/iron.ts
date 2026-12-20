import {
	areaShapeOf,
	cellsIn,
	defineComponent,
	defineEvent,
	defineHook,
	defineListener,
	type Entity,
	type GamePack,
	inShape,
	type PlayerId,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { MSG, PLAYER } from '../../ids'
import { tideAsked } from '../units/heroes'
import { underTheHand } from './allied'
import { floodCells } from './tide'

/*
 * The Spire (`book-two.md` §5 "Silence region", §6 "Iron", `campaign.md` II.5), with the engine's own hook (`canCast`):
 *
 * - **The iron.** Where a mission names it (`setIron`: a point of the map), no ability is cast within three cells of it,
 *   and the player is told why; the view draws the silence on the ground, cold (`look/iron.ts`, from `ironLaid`)
 * - **The deep hall.** A region the water stands in (`setDeepHall`): Sera's Pump cast on its pump site drains it over
 *   thirty seconds, a row at a time from the stair; on Ledger it rises again after a while
 * - **Two parties.** An ally's party coming in by another way (`converge`), on a route of points it walks a point at a
 *   time; when a unit of each is within a room's reach of the other they have met (`partiesMet`), and the ally's are
 *   under the player's hand (`allied.ts`)
 */

/** How near the iron nothing is cast */
export const SILENCE = 3

export interface IronState {
	iron?: Vec2
	hall?: { region: string; pumpSite: string; seconds: number; refills: number; drainedAt?: number; rows: number[][]; left: number; since?: number }
	party?: { ally: PlayerId; route: Vec2[]; at: number; every: number; next: number; reach: number; met: boolean }
}

export const ironState = defineComponent<IronState>({ id: 'warden.iron', default: () => ({}) })

export const ironLaid = defineEvent<{ x: number; z: number; radius: number }>({ id: 'warden.ironLaid', replicate: 'everyone' })
export const hallDrained = defineEvent<{ region: string }>({ id: 'warden.hallDrained', replicate: 'everyone' })
export const hallRising = defineEvent<{ region: string }>({ id: 'warden.hallRising', replicate: 'everyone' })
export const partiesMet = defineEvent<{ ally: PlayerId }>({ id: 'warden.partiesMet', replicate: 'everyone' })

const stateOf = (world: World) => world.state(ironState)

/** The iron of the Spire at a point of the map: the silence round it */
export function setIron(world: World, point: string): void {
	const iron = world.map.point(point)
	world.setState(ironState, { ...stateOf(world), iron: { x: iron.x, z: iron.z } })
	world.events.emit(ironLaid, { x: iron.x, z: iron.z, radius: SILENCE })
}

/** Whether a point is in the iron's silence */
export function inSilence(world: World, at: Vec2): boolean {
	const iron = stateOf(world).iron
	return !!iron && Math.hypot(at.x - iron.x, at.z - iron.z) <= SILENCE
}

/** Nothing is cast near the iron */
const ironSilence = defineHook({
	hook: 'canCast',
	id: 'warden.ironSilence',
	run(world, event) {
		if (!event.cancelled && inSilence(world, event.caster.pos)) event.cancel(MSG['b2.spire.silence'])
	}
})

/** The deep hall under water, drained by Sera's Pump at its pump site over so many seconds; again full after `refills` (0: never) */
export function setDeepHall(
	world: World,
	region: string,
	pumpSite: string,
	{ seconds = 30, refills = 0 }: { seconds?: number; refills?: number } = {}
): void {
	const shape = areaShapeOf({ region }, world.map.regions)
	if (!shape) return
	const cells = cellsIn(world.terrain, shape)
	floodCells(world, cells, 1)
	// drained a row at a time, from the end nearest the pump site
	const site = areaShapeOf({ region: pumpSite }, world.map.regions)
	const { width } = world.terrain
	const byRow = new Map<number, number[]>()
	for (const cell of cells) byRow.set(Math.floor(cell / width), [...(byRow.get(Math.floor(cell / width)) ?? []), cell])
	const siteZ = site && site.kind !== 'polygon' ? site.z : 0
	const rows = [...byRow.entries()].sort(([a], [b]) => Math.abs(a - siteZ) - Math.abs(b - siteZ) || a - b).map(([, row]) => row)
	world.setState(ironState, { ...stateOf(world), hall: { region, pumpSite, seconds, refills, rows, left: 0 } })
}

/** Sera's Pump on the pump site: the deep hall starts draining */
const pumpTheHall = defineListener({
	id: 'warden.pumpTheHall',
	event: tideAsked,
	run(world, { how, x, z }) {
		const hall = stateOf(world).hall
		if (how !== 'pump' || !hall || hall.left > 0 || hall.drainedAt !== undefined) return
		const site = areaShapeOf({ region: hall.pumpSite }, world.map.regions)
		if (!site || !inShape(site, { x, z })) return
		world.setState(ironState, { ...stateOf(world), hall: { ...hall, left: hall.rows.length, since: world.time } })
	}
})

/** Starts an ally's party along a route of points, a point every so many seconds, until it meets the player's */
export function converge(world: World, ally: PlayerId, route: string[], { every = 30, reach = 10 }: { every?: number; reach?: number } = {}): void {
	const points = route.map((name) => world.map.point(name))
	world.setState(ironState, { ...stateOf(world), party: { ally, route: points, at: -1, every, next: world.time, reach, met: false } })
}

/** Whether the two parties have met */
export const partiesHaveMet = (world: World) => stateOf(world).party?.met ?? false

const unitsOf = (world: World, player: PlayerId): Entity[] =>
	[...world.index.ownedBy(player)].filter((each) => each.alive && each.def.kind === 'unit' && !each.def.invulnerable)

/** Twice a second: the hall draining a row at a time, filling again; the ally's party on its way, and meeting */
const ironSystem = {
	name: 'warden.iron',
	phase: 'cleanup' as const,
	every: 15,
	update(world: World) {
		const state = stateOf(world)
		let { hall, party } = state
		if (hall && hall.left > 0) {
			// the rows drained by now, of all of them in the hall's seconds
			const from = hall.rows.length - hall.left
			const by = Math.min(hall.rows.length, Math.floor(((world.time - (hall.since ?? world.time)) / hall.seconds) * hall.rows.length))
			for (const row of hall.rows.slice(from, by)) floodCells(world, row, 0)
			hall = { ...hall, left: hall.rows.length - Math.max(from, by) }
			if (hall.left === 0) {
				hall = { ...hall, drainedAt: world.time }
				world.events.emit(hallDrained, { region: hall.region })
				world.hint(PLAYER, MSG['b2.spire.drained'], { seconds: 5 })
			}
		} else if (hall?.drainedAt !== undefined && hall.refills > 0 && world.time - hall.drainedAt >= hall.refills) {
			for (const row of hall.rows) floodCells(world, row, 1)
			hall = { ...hall, drainedAt: undefined }
			world.events.emit(hallRising, { region: hall.region })
			world.hint(PLAYER, MSG['b2.spire.rising'], { seconds: 5 })
		}
		if (party && !party.met) {
			const theirs = unitsOf(world, party.ally)
			const ours = unitsOf(world, PLAYER)
			const reach = party.reach
			if (theirs.some((a) => ours.some((b) => Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z) <= reach))) {
				party = { ...party, met: true }
				underTheHand(world, party.ally, PLAYER)
				world.events.emit(partiesMet, { ally: party.ally })
				world.hint(PLAYER, MSG['b2.spire.met'], { seconds: 6 })
			} else if (world.time >= party.next && party.at < party.route.length - 1) {
				const at = party.at + 1
				const point = party.route[at]
				if (theirs.length) world.issue({ type: 'order', player: party.ally, entities: theirs.map((each) => each.id), order: { type: 'move', point } })
				party = { ...party, at, next: world.time + party.every }
			}
		}
		if (hall !== state.hall || party !== state.party) world.setState(ironState, { ...stateOf(world), hall, party })
	}
}

/** The iron sent again every ten seconds, so a game loaded later draws it too */
const ironShown = {
	name: 'warden.ironShown',
	phase: 'cleanup' as const,
	every: 300,
	update(world: World) {
		const iron = stateOf(world).iron
		if (iron) world.events.emit(ironLaid, { x: iron.x, z: iron.z, radius: SILENCE })
	}
}

/** The Spire's iron, deep hall and parties, as a pack of the rules */
export function withIron(): GamePack {
	return {
		id: 'warden.iron',
		components: [ironState],
		events: [ironLaid, hallDrained, hallRising, partiesMet],
		systems: [ironSystem, ironShown],
		listeners: [pumpTheHall],
		hooks: [ironSilence]
	}
}
