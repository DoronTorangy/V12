import {
	defineCommand,
	defineComponent,
	defineEvent,
	type Entity,
	type GamePack,
	oneOf,
	type PlayerId,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { PLAYER, UNIT } from '../../ids'

/*
 * The Return (`book-two.md` §6, `campaign.md` II.3 and II.7): ships of the Reach's people coming home, a ship (`ship`)
 * at the map's `quay` every so many minutes (`startReturn`) with its people aboard as a count (`aboard`). Landed, they
 * are the Reach's as the player has split them (`returnSplit`, in tenths: farmers as Kinsmen, wardens as Wardens,
 * dredgers as Dredgers): a unit for every ten, and the rest of them people in the crowd (a `civilian` for every twenty),
 * so the Hearth counts every one. A blockade (`setBlockade`) keeps the ships away: a ship due does not come. II.3's
 * _Resolve_ is a ship of the mission's (`sendShip`), its people taken by what boards it (`takeAboard`)
 */

/** The share of the arrivals of each kind, in tenths, summing to ten */
export interface ReturnSplit {
	farmers: number
	wardens: number
	dredgers: number
}

export type ReturnKind = keyof ReturnSplit

export interface ReturnState {
	/** Seconds between ships; 0 when none come by the clock */
	every: number
	next: number
	/** How many ships are still to come by the clock */
	left: number
	/** People on each ship */
	people: number
	blockaded: boolean
	split: ReturnSplit
	/** The people landed so far, and the ships that came */
	landed: number
	ships: number
	/** The ships stopped by a blockade */
	stopped: number
}

export const returnState = defineComponent<ReturnState>({ id: 'warden.return', default: () => ({
		every: 0,
		next: 0,
		left: 0,
		people: 0,
		blockaded: false,
		split: { farmers: 6, wardens: 2, dredgers: 2 },
		landed: 0,
		ships: 0,
		stopped: 0
	}) })

/** The people aboard a ship, sent to everyone (the panel, a galley's captain) */
export const aboard = defineComponent<number>({ id: 'warden.aboard', replicate: 'everyone' })

export const shipSighted = defineEvent<{ ship: number; people: number }>({ id: 'warden.shipSighted', replicate: 'everyone' })
export const returnLanded = defineEvent<{ ship: number; people: number } & ReturnSplit>({ id: 'warden.returnLanded', replicate: 'everyone' })
export const returnStopped = defineEvent<{ stopped: number }>({ id: 'warden.returnStopped', replicate: 'everyone' })

/** How near the quay a ship has come in */
export const AT_THE_QUAY = 8
/** People to a unit landed, and to a crowd of the rest */
export const TO_A_UNIT = 10
export const TO_A_CROWD = 20

const KINDS: readonly ReturnKind[] = ['farmers', 'wardens', 'dredgers']
const UNIT_OF: Record<ReturnKind, string> = { farmers: UNIT.kinsman, wardens: UNIT.warden, dredgers: UNIT.dredger }

const stateOf = (world: World) => world.state(returnState)

/** The Return so far */
export const returnOf = (world: World): Readonly<ReturnState> => stateOf(world)

/** Starts the ships by the clock: one every so many seconds, so many ships, so many people each */
export function startReturn(
	world: World,
	{ every, ships, people, first = every }: { every: number; ships: number; people: number; first?: number }
): void {
	world.setState(returnState, { ...stateOf(world), every, next: world.time + first, left: ships, people })
}

/** A blockade on the sea, or lifted: no ship comes while it stands */
export function setBlockade(world: World, on: boolean): void {
	world.setState(returnState, { ...stateOf(world), blockaded: on })
}

/** A tenth more of the arrivals to a kind, taken from the kind that has most of the others */
export function moreOf(split: ReturnSplit, kind: ReturnKind): ReturnSplit {
	if (split[kind] >= 10) return split
	const from = KINDS.filter((each) => each !== kind && split[each] > 0).sort((a, b) => split[b] - split[a])[0]
	return from ? { ...split, [kind]: split[kind] + 1, [from]: split[from] - 1 } : split
}

/** The split of the arrivals, as the player sets it a tenth at a time */
export const returnSplit = defineCommand('warden.returnSplit', { more: oneOf('farmers', 'wardens', 'dredgers') }, (world, player, command) => {
	if (player !== PLAYER) return
	world.setState(returnState, { ...stateOf(world), split: moreOf(stateOf(world).split, command.more) })
})

/** Where a ship comes in from: the map's `ship` or `resolve`, or the far side of the quay from the land */
function offing(world: World): Vec2 {
	for (const name of ['ship', 'resolve']) if (world.map.has(name)) return world.map.point(name)
	const quay = world.map.point('quay')
	return { x: quay.x, z: Math.min(world.terrain.depth - 2, quay.z + 30) }
}

/** A ship sent to the quay with people aboard: by the clock, or the mission's (II.3's _Resolve_) */
export function sendShip(world: World, people: number, at: Vec2 = offing(world), owner: PlayerId = PLAYER): Entity {
	const ship = world.spawn(UNIT.ship, owner, at)
	ship.set(aboard, people)
	if (world.map.has('quay'))
		world.issue({ type: 'order', player: owner, entities: [ship.id], order: { type: 'move', point: world.map.point('quay') } })
	world.events.emit(shipSighted, { ship: ship.id, people })
	return ship
}

/** People taken off a ship (boarded): what is left aboard */
export function takeAboard(ship: Entity, count: number): number {
	const left = Math.max(0, (ship.get(aboard) ?? 0) - count)
	ship.set(aboard, left)
	return left
}

/** The people of a ship ashore at the quay, as the split says */
export function land(world: World, ship: Entity): ReturnSplit {
	const people = ship.get(aboard) ?? 0
	const state = stateOf(world)
	const at = world.map.has('quayLanding') ? world.map.point('quayLanding') : world.map.has('quay') ? world.map.point('quay') : ship.pos
	const counts = { farmers: 0, wardens: 0, dredgers: 0 }
	let placed = 0
	let n = 0
	for (const kind of KINDS) {
		const share = Math.floor((people * state.split[kind]) / 10)
		counts[kind] = share
		for (let i = 0; i < Math.floor(share / TO_A_UNIT); i++, n++) {
			world.spawn(UNIT_OF[kind], ship.owner, { x: at.x + ((n % 6) - 2.5) * 1.1, z: at.z + Math.floor(n / 6) * 1.1 })
			placed += TO_A_UNIT
		}
	}
	// the rest of them, the crowd: the Hearth counts twenty to each
	for (let rest = people - placed; rest >= TO_A_CROWD / 2; rest -= TO_A_CROWD, n++)
		world.spawn(UNIT.civilian, ship.owner, { x: at.x + ((n % 6) - 2.5) * 1.1, z: at.z + Math.floor(n / 6) * 1.1 })
	ship.set(aboard, 0)
	world.setState(returnState, { ...stateOf(world), landed: state.landed + people, ships: state.ships + 1 })
	world.events.emit(returnLanded, { ship: ship.id, people, ...counts })
	return counts
}

/** Twice a second: a ship due, a ship at the quay */
const returnSystem = {
	name: 'warden.return',
	phase: 'cleanup' as const,
	every: 15,
	update(world: World) {
		const state = stateOf(world)
		if (state.every > 0 && state.left > 0 && world.time >= state.next) {
			if (state.blockaded) {
				world.setState(returnState, { ...state, next: state.next + state.every, stopped: state.stopped + 1 })
				world.events.emit(returnStopped, { stopped: state.stopped + 1 })
			} else {
				world.setState(returnState, { ...state, left: state.left - 1, next: state.next + state.every })
				sendShip(world, state.people)
			}
		}
		if (!world.map.has('quay')) return
		const quay = world.map.point('quay')
		for (const ship of world.index.with(aboard)) {
			if (!ship.alive || !(ship.get(aboard) ?? 0) || Math.hypot(ship.pos.x - quay.x, ship.pos.z - quay.z) > AT_THE_QUAY) continue
			land(world, ship)
		}
	}
}

/** What the HUD's panel shows of the Return (`look/hud/ReturnPanel.tsx`): the next ship, the split, the quay */
export function returnReport(world: World): Record<string, unknown> {
	const state = stateOf(world)
	if (state.every === 0 && ![...world.index.with(aboard)].some((each) => each.alive)) return {}
	const quay = [...world.index.ownedBy(PLAYER)].find((each) => each.alive && each.def.id === UNIT.quay)
	return {
		return: {
			next: state.left > 0 ? Math.max(0, state.next - world.time) : null,
			people: state.people,
			blockaded: state.blockaded,
			split: state.split,
			landed: state.landed,
			quay: quay?.id ?? null
		}
	}
}

/** The Return, as a pack of the rules */
export function withReturn(): GamePack {
	return {
		id: 'warden.return',
		components: [returnState, aboard],
		events: [shipSighted, returnLanded, returnStopped],
		systems: [returnSystem],
		commands: [returnSplit]
	}
}
