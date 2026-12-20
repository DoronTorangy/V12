import {
	type AbilityDef,
	abilityCast,
	defineComponent,
	defineEffect,
	defineEvent,
	defineListener,
	type EffectType,
	type Entity,
	enteredArea,
	type GamePack,
	type World
} from '@v12-engine/engine'
import { LAYER, MSG, PLAYER, UNIT, type WardenMessage } from '../../ids'
import { alarm } from './alarm'
import { disguise, unmask } from './agents'

/*
 * Leads (`book-two.md` §6, `campaign.md` II.2): an investigation as leads, each a region of the map (`addLead`). Edrin or
 * Anneth walking into one is the lead taken up (`leadEntered`: the mission plays its scene); a lead is done when the
 * mission says (`settleLead`), or by what is found in it. What is found is found by looking: `inspect` (Edrin's, Anneth's
 * and a Kinsman's) on a thing with a clue (`clue`: its words and the lead it settles) says the words and settles it; on
 * a carter, it unmasks an agent. Anneth reading the tide at the start of a trail (`setTrail`: II.2's well) paints the
 * tracks over the water from it toward where it goes, for forty seconds. Accusing someone (`accuse`) is a choice the
 * mission makes; the wrong one is carried (`wrongAccused`)
 */

declare module '@v12-engine/engine' {
	interface EffectTypes {
		'warden.inspect': object
	}
}

export interface Lead {
	id: string
	region: string
	entered: boolean
	done: boolean
}

export interface LeadsState {
	leads: Lead[]
	/** A trail on the water: from a point of the map toward another, painted when the tide is read at its start */
	trail?: { from: string; to: string; seconds: number }
	/** Who was accused, and whether it was the wrong one */
	accused?: { who: string; wrong: boolean }
}

export const leadsState = defineComponent<LeadsState>({ id: 'warden.leads', default: () => ({ leads: [] }) })

/** What looking at a thing finds: its words, and the lead it settles */
export const clue = defineComponent<{ words: WardenMessage; lead?: string }>({ id: 'warden.clue' })

export const leadEntered = defineEvent<{ lead: string; by: number }>({ id: 'warden.leadEntered', replicate: 'everyone' })
export const leadSettled = defineEvent<{ lead: string }>({ id: 'warden.leadSettled', replicate: 'everyone' })
export const inspected = defineEvent<{ by: number; thing: number; words: string }>({ id: 'warden.inspected', replicate: 'everyone' })
export const trailShown = defineEvent<{ cells: number }>({ id: 'warden.trailShown', replicate: 'everyone' })

/** Who takes up a lead by walking into it */
const INVESTIGATORS = new Set<string>([UNIT.edrin, UNIT.anneth])
/** How near the trail's start Anneth reads the tide to see it */
export const TRAIL_READ = 8

const stateOf = (world: World) => world.state(leadsState)

/** The leads as they stand */
export const leadsOf = (world: World): readonly Lead[] => stateOf(world).leads

/** A lead of the investigation, a region of the map */
export function addLead(world: World, id: string, region: string): void {
	const state = stateOf(world)
	world.setState(leadsState, { ...state, leads: [...state.leads.filter((each) => each.id !== id), { id, region, entered: false, done: false }] })
}

/** A lead settled: what was there to find has been found */
export function settleLead(world: World, id: string): void {
	const state = stateOf(world)
	const lead = state.leads.find((each) => each.id === id)
	if (!lead || lead.done) return
	world.setState(leadsState, { ...state, leads: state.leads.map((each) => (each.id === id ? { ...each, done: true } : each)) })
	world.events.emit(leadSettled, { lead: id })
}

/** The trail on the water a mission lays: from a point of the map toward another */
export function setTrail(world: World, from: string, to: string, seconds = 40): void {
	world.setState(leadsState, { ...stateOf(world), trail: { from, to, seconds } })
}

/** Someone accused: the wrong one carried as `wrongAccused` */
export function accuse(world: World, who: string, wrong: boolean): void {
	world.setState(leadsState, { ...stateOf(world), accused: { who, wrong } })
	world.hint(PLAYER, MSG['b2.well.accused'], { seconds: 5 })
}

/** Whether the wrong one was accused */
export const wrongAccused = (world: World) => stateOf(world).accused?.wrong ?? false

/** A place by name: a point of the map, or a named thing on it (II.2's well) */
function placeOf(world: World, name: string): { x: number; z: number } | undefined {
	if (world.map.has(name)) return world.map.point(name)
	const thing = world.named(name)
	return thing ? { x: thing.pos.x, z: thing.pos.z } : undefined
}

/** Paints the trail: the water cells along the line from its start toward where it goes, on the tracks layer, for a while */
export function showTrail(world: World): number {
	const trail = stateOf(world).trail
	if (!trail) return 0
	const from = placeOf(world, trail.from)
	const to = placeOf(world, trail.to)
	if (!from || !to) return 0
	const { width, water } = world.terrain
	const steps = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z))
	const cells = new Set<number>()
	for (let i = 0; i <= steps; i++) {
		const cx: number = Math.floor(from.x + ((to.x - from.x) * i) / steps)
		const cz: number = Math.floor(from.z + ((to.z - from.z) * i) / steps)
		const cell = cz * width + cx
		if (water[cell] !== 0) cells.add(cell)
	}
	if (!cells.size) return 0
	// the alarm's tracks fade them when their time is up (`alarm.ts`)
	const state = world.state(alarm)
	const tracks = { ...state.tracks }
	for (const cell of cells) tracks[cell] = world.time + trail.seconds
	world.setState(alarm, { ...state, tracks })
	world.setCells(LAYER.tracks, [...cells], 1)
	world.events.emit(trailShown, { cells: cells.size })
	world.hint(PLAYER, MSG['b2.well.trail'], { seconds: 6 })
	return cells.size
}

/** Edrin or Anneth into a lead's region: taken up */
const intoLead = defineListener({
	id: 'warden.intoLead',
	event: enteredArea,
	run(world, { area, entity }) {
		if (entity.owner !== PLAYER || !INVESTIGATORS.has(entity.def.id)) return
		const state = stateOf(world)
		const lead = state.leads.find((each) => each.region === area && !each.entered)
		if (!lead) return
		world.setState(leadsState, { ...state, leads: state.leads.map((each) => (each.id === lead.id ? { ...each, entered: true } : each)) })
		world.events.emit(leadEntered, { lead: lead.id, by: entity.id })
	}
})

/** Anneth reads the tide at a trail's start: the trail shows on the water */
const readWater = defineListener({
	id: 'warden.readWater',
	event: abilityCast,
	run(world, { caster, ability }) {
		const trail = stateOf(world).trail
		const from = trail && placeOf(world, trail.from)
		if (ability.id !== 'readTide' || caster.owner !== PLAYER || !from) return
		if (Math.hypot(caster.pos.x - from.x, caster.pos.z - from.z) <= TRAIL_READ) showTrail(world)
	}
})

/** Looks at a thing: its clue, or an agent behind a carter's face */
export function inspect(world: World, by: Entity, thing: Entity): void {
	if (thing.get(disguise)) {
		unmask(world, thing, 'inspected')
		return
	}
	const found = thing.get(clue)
	const words = found?.words ?? MSG['b2.well.clue.nothing']
	world.hint(PLAYER, words, { seconds: 7 })
	world.events.emit(inspected, { by: by.id, thing: thing.id, words })
	if (found?.lead) settleLead(world, found.lead)
}

export const leadAbilities: AbilityDef[] = [
	{
		id: 'inspect',
		name: 'Inspect',
		description: 'Looks close at a thing: a barrel, a wagon, the well, a man. What is there to find is found',
		hotkey: 'I',
		target: 'unit',
		targets: { allies: true, enemies: true, kinds: ['unit', 'building'] },
		range: 2,
		castTime: 2,
		cooldown: 1,
		effects: [{ type: 'warden.inspect' }]
	}
]

export const leadEffects: EffectType[] = [
	defineEffect({ type: 'warden.inspect', run: ({ world, caster, target }) => {
		if (target?.alive) inspect(world, caster, target)
	} })
]

/** Leads, as a pack of the rules */
export function withLeads(): GamePack {
	return {
		id: 'warden.leads',
		components: [leadsState, clue],
		events: [leadEntered, leadSettled, inspected, trailShown],
		listeners: [intoLead, readWater]
	}
}
