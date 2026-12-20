import {
	abilityCast,
	applyBuff,
	type BuffDef,
	defineCellLayer,
	defineComponent,
	defineEvent,
	defineListener,
	type Entity,
	type GamePack,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { LAYER, PLAYER, UNIT } from '../../ids'
import { type BoatLoad, boat, loadBoat } from './boats'
import { spare } from './ledger'
import { aboard, takeAboard } from './return'

/*
 * The sea war (`book-two.md` §5 "Boarding and the blockade", §6, `campaign.md` II.3), over `boats.ts`, game-side (the
 * fallback of §5: no engine change). A galley that keeps within boarding reach of a boat of the Reach's for three
 * seconds boards it: a rowboat's people are taken, a ship loses a boarding party's worth of them (`boarded`: lost to the
 * Return). Galleys draw deep: they may not go into the `shallows` (a layer the map paints by the year's tide), and one
 * that finds itself there is put back where it last floated free. Where a mission says the channel is the sea's
 * (`channelFog`), Anneth's Sea-Fog is fog at scale: every boat of the Reach's in the channel is hidden for a minute.
 * A galley run onto rock is aground (`runAground`): still, and boarded in its turn by the Reach's boats beside it for
 * five seconds, its crew taken off and spared (`crewSpared`)
 */

/** The shallows: the water a galley draws too much for */
export const shallowsLayer = defineCellLayer({
	id: LAYER.shallows,
	name: 'Shallows',
	description: 'Water too shallow for a galley',
	color: [0.55, 0.75, 0.7]
})

/** How near a galley comes to board, how long it must keep there, and what it takes from a ship */
export const BOARDING = { reach: 2, seconds: 3, fromShip: 40 }
/** How long the Reach's boats keep beside a galley aground to take her crew off, and how many they are */
export const AGROUND = { seconds: 5, crew: 20 }
/** How long the fog at scale hides the boats */
export const FOG_AT_SCALE = 60

/** The galleys that draw deep and board: the Queen's; Vey's galley does not board (II.3) */
const BOARDERS = new Set<string>([UNIT.galley])
const DEEP = new Set<string>([UNIT.galley, UNIT.vey])

export interface NavalState {
	/** Since when each galley has kept beside each boat, by `galley:boat` */
	contact: Record<string, number>
	/** People taken by boarding, all told */
	boarded: number
	/** Whether Sea-Fog is fog at scale over the channel */
	channelFog: boolean
}

export const navalState = defineComponent<NavalState>({ id: 'warden.naval', default: () => ({ contact: {}, boarded: 0, channelFog: false }) })

/** Where a galley last floated free */
const lastDeep = defineComponent<Vec2>({ id: 'warden.lastDeep' })
/** A galley on the rocks: still, its crew aboard until the Reach takes them off */
export const aground = defineComponent<{ crew: number }>({ id: 'warden.aground', replicate: 'everyone', index: true })

export const boarded = defineEvent<{ galley: number; boat: number; count: number }>({ id: 'warden.boarded', replicate: 'everyone' })
export const ranAground = defineEvent<{ galley: number }>({ id: 'warden.ranAground', replicate: 'everyone' })
export const crewSpared = defineEvent<{ galley: number; count: number }>({ id: 'warden.crewSpared', replicate: 'everyone' })
export const fogLaid = defineEvent<{ boats: number; seconds: number }>({ id: 'warden.fogLaid', replicate: 'everyone' })

export const navalBuffs: BuffDef[] = [
	{ id: 'aground', name: 'Aground', description: 'On the rocks: she does not move', harmful: true, stun: true },
	{ id: 'seaFogScale', name: 'In the fog', description: 'Hidden in the fog over the channel', duration: FOG_AT_SCALE, invisible: true },
	// a captain who has hailed and been answered, and takes her time (II.3's Vey)
	{ id: 'heaveTo', name: 'Hove to', description: 'Slowed: her captain is in no hurry', duration: 60, percent: { moveSpeed: -0.6 } }
]

const stateOf = (world: World) => world.state(navalState)

/** The people taken by boarding so far */
export const boardedOf = (world: World) => stateOf(world).boarded

/** Makes Anneth's Sea-Fog fog at scale over the channel, for a mission of the sea (II.3), or not */
export function channelFog(world: World, on = true): void {
	world.setState(navalState, { ...stateOf(world), channelFog: on })
}

/** Whether a point is in the shallows */
export function inShallows(world: World, at: Vec2): boolean {
	const { width, depth } = world.terrain
	const [x, z] = [Math.floor(at.x), Math.floor(at.z)]
	return x >= 0 && z >= 0 && x < width && z < depth && (world.terrain.cells[LAYER.shallows]?.[z * width + x] ?? 0) > 0
}

/** A galley onto rock: still, her crew aboard */
export function runAground(world: World, galley: Entity, crew = AGROUND.crew): void {
	galley.set(aground, { crew })
	applyBuff(world, galley, 'aground', 100000)
	world.issue({ type: 'order', player: galley.owner, entities: [galley.id], order: { type: 'stop' } })
	world.events.emit(ranAground, { galley: galley.id })
}

const distance = (a: Entity, b: Entity) => Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z)
const within = (a: Entity, b: Entity, reach: number) => distance(a, b) - (a.def.radius ?? 0) - (b.def.radius ?? 0) <= reach

/** The boats afloat with people in them, whoever's: rowboats with people, ships with people aboard (a galley boards its enemies') */
function boatsOf(world: World): Entity[] {
	return [...world.units.values()].filter(
		(each) =>
			each.alive &&
			((each.def.id === UNIT.rowboat && ((each.get(boat) as BoatLoad | undefined)?.people ?? 0) > 0) ||
				(each.def.id === UNIT.ship && (each.get(aboard) ?? 0) > 0))
	)
}

/** Takes the people off a boat a galley has boarded: a rowboat's all, a ship's a party's worth */
function board(world: World, galley: Entity, target: Entity): void {
	let count: number
	if (target.def.id === UNIT.ship) {
		const had = target.get(aboard) ?? 0
		count = had - takeAboard(target, BOARDING.fromShip)
	} else {
		const load = target.get(boat) as BoatLoad
		count = load.people
		loadBoat(target, 0, load.pot)
	}
	world.setState(navalState, { ...stateOf(world), boarded: stateOf(world).boarded + count })
	world.events.emit(boarded, { galley: galley.id, boat: target.id, count })
}

/** Galleys beside the Reach's boats, and the Reach's boats beside a galley aground: so long, and it is boarded */
function boarding(world: World): void {
	const state = stateOf(world)
	const contact: Record<string, number> = {}
	const boats = boatsOf(world)
	const rowboats = [...world.units.values()].filter(
		(each) => each.alive && each.owner === PLAYER && (each.def.id === UNIT.rowboat || each.def.id === UNIT.ship)
	)
	for (const galley of world.units.values()) {
		if (!galley.alive || !DEEP.has(galley.def.id)) continue
		const stuck = galley.get(aground)
		if (stuck) {
			// the Reach's boats beside her take her crew off
			if (!rowboats.some((each) => within(each, galley, BOARDING.reach))) continue
			const key = `aground:${galley.id}`
			contact[key] = state.contact[key] ?? world.time
			if (world.time - contact[key] < AGROUND.seconds) continue
			galley.remove(aground)
			spare(world, galley, 'held', stuck.crew)
			world.events.emit(crewSpared, { galley: galley.id, count: stuck.crew })
			delete contact[key]
			continue
		}
		if (!BOARDERS.has(galley.def.id)) continue
		const team = world.player(galley.owner).team
		for (const target of boats) {
			if (!world.areEnemies(galley.owner, target.owner) || !within(galley, target, BOARDING.reach) || !world.isVisibleTo(target, team)) continue
			const key = `${galley.id}:${target.id}`
			contact[key] = state.contact[key] ?? world.time
			if (world.time - contact[key] < BOARDING.seconds) continue
			board(world, galley, target)
			// a new party, a new three seconds
			contact[key] = world.time
		}
	}
	world.setState(navalState, { ...stateOf(world), contact })
}

/** Galleys kept off the shallows: one found there is put back where it last floated free */
function draught(world: World): void {
	for (const galley of world.units.values()) {
		// a galley on the rocks stays where the rocks have her
		if (!galley.alive || !DEEP.has(galley.def.id) || galley.get(aground)) continue
		if (!inShallows(world, galley.pos)) {
			galley.set(lastDeep, { x: galley.pos.x, z: galley.pos.z })
			continue
		}
		const back = galley.get(lastDeep)
		if (!back) continue
		world.place(galley, back)
		world.issue({ type: 'order', player: galley.owner, entities: [galley.id], order: { type: 'stop' } })
	}
}

const navalSystem = {
	name: 'warden.naval',
	phase: 'cleanup' as const,
	every: 5,
	update(world: World) {
		draught(world)
		boarding(world)
	}
}

/** Anneth's Sea-Fog where the channel is the sea's: every boat of the Reach's on the channel hidden for a minute */
const fogAtScale = defineListener({
	id: 'warden.fogAtScale',
	event: abilityCast,
	run(world, { caster, ability }) {
		if (ability.id !== 'seaFog' || caster.owner !== PLAYER || !stateOf(world).channelFog) return
		const channel = world.terrain.cells[LAYER.channel]
		const { width } = world.terrain
		const hidden = [...world.units.values()].filter(
			(each) =>
				each.alive &&
				each.owner === PLAYER &&
				(each.def.id === UNIT.rowboat || each.def.id === UNIT.ship) &&
				(!channel || channel[Math.floor(each.pos.z) * width + Math.floor(each.pos.x)] > 0)
		)
		for (const each of hidden) applyBuff(world, each, 'seaFogScale', FOG_AT_SCALE, caster)
		world.events.emit(fogLaid, { boats: hidden.length, seconds: FOG_AT_SCALE })
	}
})

/** The sea war, as a pack of the rules */
export function withNaval(): GamePack {
	return {
		id: 'warden.naval',
		components: [navalState, lastDeep, aground],
		events: [boarded, ranAground, crewSpared, fogLaid],
		systems: [navalSystem],
		listeners: [fogAtScale]
	}
}
