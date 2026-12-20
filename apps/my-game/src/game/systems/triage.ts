import {
	type AbilityDef,
	abilityCast,
	defineComponent,
	defineEffect,
	defineEvent,
	defineListener,
	type EffectType,
	type Entity,
	type GamePack,
	type World
} from '@v12-engine/engine'
import { MSG, PLAYER, UNIT } from '../../ids'
import { treated } from '../units/heroes'
import { writeName } from './ledger'

declare module '@v12-engine/engine' {
	interface EffectTypes {
		'warden.tend': object
	}
}

/*
 * Triage (`book-two.md` §5, §6, `campaign.md` II.8): the wounded of a mission (`wound`: units lying where they were
 * found), each with a clock nobody sees and a state everybody does, from how long it has left (grave, serious, light).
 * The healers' work costs willow from the player's store (`setWillow`): Edrin's Field Dressing one willow a wounded,
 * his Triage two for the three gravest near him, a Surgeon's own hands (`tend`) nothing but time. A wounded treated is
 * saved; one whose clock runs out dies, and is written (`lost`). What the hall holds, by state, is on the HUD
 * (`triageReport`)
 */

export type WoundState = 'grave' | 'serious' | 'light' | 'saved'

/** A wounded's clock, the rules' alone: when they die untreated */
export const wound = defineComponent<{ until: number }>({ id: 'warden.wound', index: true })
/** What everybody sees of a wounded: how bad */
export const woundState = defineComponent<WoundState>({ id: 'warden.woundState', replicate: 'everyone' })

export interface TriageState {
	willow: number
	saved: number
	lost: number
}

export const triageState = defineComponent<TriageState>({ id: 'warden.triage', default: () => ({ willow: 0, saved: 0, lost: 0 }) })

export const woundSaved = defineEvent<{ wounded: number; by: number }>({ id: 'warden.woundSaved', replicate: 'everyone' })
export const woundLost = defineEvent<{ wounded: number }>({ id: 'warden.woundLost', replicate: 'everyone' })

/** The states by the seconds a clock has left: under these, grave, then serious */
export const STATES = { grave: 300, serious: 600 }
/** What the healers' work costs in willow */
export const WILLOW = { dressing: 1, triage: 2 }
/** How far round Edrin Triage finds its three */
export const TRIAGE_REACH = 8

const stateOf = (world: World) => world.state(triageState)

/** The willow in store */
export function setWillow(world: World, willow: number): void {
	world.setState(triageState, { ...stateOf(world), willow })
}

/** The triage so far */
export const triageOf = (world: World): Readonly<TriageState> => stateOf(world)

/** How bad a wounded is, by their clock */
export const stateBy = (left: number): WoundState => (left < STATES.grave ? 'grave' : left < STATES.serious ? 'serious' : 'light')

/** A wounded where they were found, with so many seconds to live untreated */
export function addWounded(world: World, at: { x: number; z: number }, seconds: number): Entity {
	const wounded = world.spawn(UNIT.wounded, PLAYER, at)
	wounded.set(wound, { until: world.time + seconds })
	wounded.set(woundState, stateBy(seconds))
	return wounded
}

/** Whether a unit is a wounded still to treat */
const untreated = (entity: Entity) => entity.alive && !!entity.get(wound)

/** A wounded treated: saved */
function save(world: World, wounded: Entity, by: Entity): void {
	wounded.remove(wound)
	wounded.set(woundState, 'saved')
	world.setState(triageState, { ...stateOf(world), saved: stateOf(world).saved + 1 })
	world.events.emit(woundSaved, { wounded: wounded.id, by: by.id })
}

/** Takes willow from the store, or says there is none */
function spendWillow(world: World, amount: number): boolean {
	const state = stateOf(world)
	if (state.willow < amount) {
		world.hint(PLAYER, MSG['b2.after.noWillow'], { seconds: 5 })
		return false
	}
	world.setState(triageState, { ...state, willow: state.willow - amount })
	return true
}

/** Edrin's Field Dressing on a wounded: one willow, and saved */
const dressed = defineListener({
	id: 'warden.woundDressed',
	event: treated,
	run(world, { healer, patient }) {
		const wounded = world.get(patient)
		const by = world.get(healer)
		if (!wounded || !by || !untreated(wounded) || !spendWillow(world, WILLOW.dressing)) return
		save(world, wounded, by)
	}
})

/** Edrin's Triage among the wounded: two willow, the three gravest near him saved */
const triaged = defineListener({
	id: 'warden.woundsTriaged',
	event: abilityCast,
	run(world, { caster, ability }) {
		if (ability.id !== 'triage' || caster.owner !== PLAYER) return
		const near = world.spatial
			.query(caster.pos.x, caster.pos.z, TRIAGE_REACH, [])
			.filter(untreated)
			.sort((a, b) => a.get(wound)!.until - b.get(wound)!.until || a.id - b.id)
			.slice(0, 3)
		if (!near.length || !spendWillow(world, WILLOW.triage)) return
		for (const each of near) save(world, each, caster)
	}
})

/** Twice a second: every clock, and the state everybody sees; a clock out is a death */
const triageSystem = {
	name: 'warden.triage',
	phase: 'cleanup' as const,
	every: 15,
	update(world: World) {
		for (const wounded of world.index.with(wound)) {
			if (!untreated(wounded)) continue
			const left = wounded.get(wound)!.until - world.time
			if (left <= 0) {
				wounded.remove(wound)
				writeName(world, wounded)
				world.setState(triageState, { ...stateOf(world), lost: stateOf(world).lost + 1 })
				world.events.emit(woundLost, { wounded: wounded.id })
				world.hint(PLAYER, MSG['b2.after.lost'], { seconds: 4 })
				world.kill(wounded, undefined, false, 'removed')
				continue
			}
			const now = stateBy(left)
			if (wounded.get(woundState) !== now) wounded.set(woundState, now)
		}
	}
}

/** A Surgeon's own hands: slow, and no willow */
export const triageAbilities: AbilityDef[] = [
	{
		id: 'tend',
		name: 'Tend',
		description: 'A Surgeon’s own work on a wounded: no willow, but slow',
		hotkey: 'T',
		target: 'unit',
		targets: { allies: true, kinds: ['unit'] },
		range: 1.5,
		castTime: 8,
		cooldown: 1,
		effects: [{ type: 'warden.tend' }]
	}
]

export const triageEffects: EffectType[] = [
	defineEffect({ type: 'warden.tend', run: ({ world, caster, target }) => {
		if (target && untreated(target)) save(world, target, caster)
	} })
]

/** What the HUD shows of the hall: the wounded by state, the saved and lost, the willow */
export function triageReport(world: World): Record<string, unknown> {
	const state = stateOf(world)
	const counts = { grave: 0, serious: 0, light: 0 }
	let any = false
	for (const each of world.index.with(wound)) {
		if (!untreated(each)) continue
		any = true
		counts[stateBy(each.get(wound)!.until - world.time) as keyof typeof counts]++
	}
	if (!any && !state.saved && !state.lost) return {}
	return { triage: { ...counts, saved: state.saved, lost: state.lost, willow: state.willow } }
}

/** Triage, as a pack of the rules */
export function withTriage(): GamePack {
	return {
		id: 'warden.triage',
		components: [wound, woundState, triageState],
		events: [woundSaved, woundLost],
		systems: [triageSystem],
		listeners: [dressed, triaged]
	}
}
