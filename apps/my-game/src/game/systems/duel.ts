import {
	areaShapeOf,
	defineComponent,
	defineEvent,
	defineHook,
	defineListener,
	type Entity,
	type GamePack,
	inShape,
	type World
} from '@v12-engine/engine'
import { MSG, PLAYER } from '../../ids'
import { treated } from '../units/heroes'

/*
 * The Moot's ways (`book-two.md` §5 "Duel ring", §6, `campaign.md` II.6):
 *
 * - **The duel.** A mission sets two champions in a ring of the map (`startDuel`). While it lasts nothing else's blow
 *   lands on either of them and theirs land on nobody else; inside the ring no one else strikes anyone. It ends when one
 *   is beaten (a fifth of his health left): he yields, the blow that would have gone further does not, both stand down,
 *   and the duel is the player's champion's to have `won` or `lost` (`duelEnded`)
 * - **The sick.** A camp's sick (`sickCamp`): Edrin's Field Dressing on each (the `treated` event) is one fewer to
 *   treat (`sickTreated`); a mission swears the chief when none is left
 */

export interface Duel {
	ring: string
	/** The player's champion and the other */
	ours: number
	theirs: number
	/** What is left of a champion's health when he yields: a part of all of it */
	yieldAt: number
	result?: 'won' | 'lost'
}

export interface MootState {
	duel?: Duel
	sick: number[]
	treated: number[]
}

export const mootState = defineComponent<MootState>({ id: 'warden.moot', default: () => ({ sick: [], treated: [] }) })

export const duelEnded = defineEvent<{ winner: number; loser: number; result: 'won' | 'lost' }>({ id: 'warden.duelEnded', replicate: 'everyone' })
export const sickTreated = defineEvent<{ patient: number; left: number }>({ id: 'warden.sickTreated', replicate: 'everyone' })

const stateOf = (world: World) => world.state(mootState)

/** Two champions in a ring: the player's and the other's; one yields at a fifth of his health */
export function startDuel(world: World, ring: string, ours: Entity, theirs: Entity, yieldAt = 0.2): void {
	world.setState(mootState, { ...stateOf(world), duel: { ring, ours: ours.id, theirs: theirs.id, yieldAt } })
	world.hint(PLAYER, MSG['b2.moot.hint.ring'], { seconds: 8 })
}

/** How the duel went, or undefined while it lasts or if there was none */
export const duelResult = (world: World) => stateOf(world).duel?.result

/** A camp's sick, for Edrin to treat each */
export function sickCamp(world: World, sick: readonly Entity[]): void {
	world.setState(mootState, { ...stateOf(world), sick: sick.map((each) => each.id), treated: [] })
}

/** How many of a camp's sick are still to treat */
export const sickLeft = (world: World) => stateOf(world).sick.length - stateOf(world).treated.length

/** The ring's rules: only the champions strike, only each other; the beaten one yields */
const ringRules = defineHook({
	hook: 'beforeDamage',
	id: 'warden.ringRules',
	run(world, event) {
		const duel = stateOf(world).duel
		if (!duel || duel.result) return
		const champions = [duel.ours, duel.theirs]
		const { target, source } = event
		const shape = areaShapeOf({ region: duel.ring }, world.map.regions)
		const inRing = (entity: Entity | undefined) => !!entity && !!shape && inShape(shape, entity.pos)
		const champion = champions.includes(target.id)
		const byChampion = !!source && champions.includes(source.id)
		// a champion is struck by the other alone, and strikes him alone; nobody else fights in the ring
		if (champion !== byChampion || (champion && source?.id === target.id)) {
			if (champion || byChampion || inRing(target) || inRing(source)) event.cancelled = true
			return
		}
		if (!champion) return
		const floor = target.maxHealth * duel.yieldAt
		if (target.health - event.amount > floor) return
		event.amount = Math.max(0, target.health - floor)
		const result: 'won' | 'lost' = target.id === duel.theirs ? 'won' : 'lost'
		world.setState(mootState, { ...stateOf(world), duel: { ...duel, result } })
		for (const id of champions) {
			const each = world.get(id)
			if (each?.alive) world.issue({ type: 'order', player: each.owner, entities: [each.id], order: { type: 'stop' } })
		}
		world.events.emit(duelEnded, { winner: source!.id, loser: target.id, result })
	}
})

/** Edrin's dressing on one of the sick: one fewer to treat */
const sickDressed = defineListener({
	id: 'warden.sickDressed',
	event: treated,
	run(world, { patient }) {
		const state = stateOf(world)
		if (!state.sick.includes(patient) || state.treated.includes(patient)) return
		const now = { ...state, treated: [...state.treated, patient] }
		world.setState(mootState, now)
		world.events.emit(sickTreated, { patient, left: now.sick.length - now.treated.length })
	}
})

/** The Moot's ways, as a pack of the rules */
export function withMoot(): GamePack {
	return { id: 'warden.moot', components: [mootState], events: [duelEnded, sickTreated], hooks: [ringRules], listeners: [sickDressed] }
}
