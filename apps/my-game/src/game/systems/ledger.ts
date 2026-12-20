import { defineComponent, defineEvent, defineListener, entityDied, type Entity, type GamePack, type World } from '@v12-engine/engine'
import { PLAYER, UNIT } from '../../ids'
import { aldarenUnits } from '../units/aldaren'
import { heroes, ledgerNamed, noQuarterUntil, treated } from '../units/heroes'

/*
 * The Ledger (`book-one.md` §6, `campaign.md` 3.4): the campaign's spine as a system. Two numbers: `named`, the dead
 * written (every Aldar who dies, and an ally of any people The Ledger names in Edrin's sight); `spared`, lives on the
 * other side the player let live when the mission let them not (a foe Edrin treated, a rider held, one the mission lets
 * go). Both are kept in the world (a save has them), both feed the Hearth's warmth, and the campaign carries both on
 * (`carry.ts`). It is never a score on the screen: the HUD shows the Hearth's flame
 */

/** What the Ledger holds in a world: the two counts, who was spared (once each), and what was written */
export interface LedgerState {
	named: number
	spared: number
	/** The entities spared this mission, by id: each counted once */
	sparedIds: number[]
	/** What was written this mission, a line each */
	sheet: string[]
}

/** The Ledger of the world, as the mission has written it so far (with what was carried in) */
export const ledger = defineComponent<LedgerState>({ id: 'warden.ledger', default: () => ({ named: 0, spared: 0, sparedIds: [], sheet: [] }) })

/** A name written: an Aldar dead, or an ally named by The Ledger. `count` people (a crowd is twenty) */
export const nameWritten = defineEvent<{ entity: number; type: string; count: number }>({ id: 'warden.nameWritten', replicate: 'everyone' })
/** A life spared on the other side */
export const lifeSpared = defineEvent<{ entity: number; type: string; how: SpareHow }>({ id: 'warden.lifeSpared', replicate: 'everyone' })

/** How a life was spared: treated by Edrin, held instead of finished, or let go by the mission */
export type SpareHow = 'treated' | 'held' | 'letGo'

/** The Ledger's counts, as they stand */
export const ledgerOf = (world: World): Readonly<LedgerState> => world.state(ledger)

/** The Aldaren who are people (a boat is not, nor a dog) */
const ALDAREN = new Set<string>([...aldarenUnits, ...heroes].map((def) => def.id).filter((id) => id !== UNIT.rowboat && id !== UNIT.dog))
const peopleIn = (entity: Entity) => (entity.def.id === UNIT.civilian ? 20 : 1)

/** Writes the dead into the Ledger: `count` names */
export function writeName(world: World, entity: Entity, count = peopleIn(entity)): void {
	const state = world.state(ledger)
	world.setState(ledger, { ...state, named: state.named + count, sheet: [...state.sheet, `${entity.def.name}${count > 1 ? ` (${count})` : ''}`] })
	world.events.emit(nameWritten, { entity: entity.id, type: entity.def.id, count })
}

/** Writes names of the dead who are no entity of the world: those the sea took, a count of them */
export function writeNames(world: World, count: number, what: string): void {
	if (count <= 0) return
	const state = world.state(ledger)
	world.setState(ledger, { ...state, named: state.named + count, sheet: [...state.sheet, `${what} (${count})`] })
	world.events.emit(nameWritten, { entity: 0, type: what, count })
}

/** Counts a life spared, once for each who was: a foe treated, held, or let go; `count` for one that is many (a crew) */
export function spare(world: World, entity: Entity, how: SpareHow, count = 1): boolean {
	const state = world.state(ledger)
	if (state.sparedIds.includes(entity.id)) return false
	world.setState(ledger, { ...state, spared: state.spared + count, sparedIds: [...state.sparedIds, entity.id] })
	world.events.emit(lifeSpared, { entity: entity.id, type: entity.def.id, how })
	return true
}

/** The Ledger's numbers as a mission starts with them: what the campaign carried in */
export function openLedger(world: World, carried: { named?: number; spared?: number }): void {
	world.setState(ledger, { named: carried.named ?? 0, spared: carried.spared ?? 0, sparedIds: [], sheet: [] })
}

/** An Aldar of the player's who dies is written; one whose death the mission says is not (a holed boat's people are counted by the boat) is the mission's to leave out */
const aldarDied = defineListener({
	id: 'warden.aldarDied',
	event: entityDied,
	run(world, { entity, reason }) {
		if (entity.owner !== PLAYER || !ALDAREN.has(entity.def.id) || reason === 'removed') return
		// No Quarter runs: the Ledger does not count (Caddoc's R, `units/heroes.ts`)
		if (world.state(noQuarterUntil) > world.time) return
		writeName(world, entity)
	}
})

/** The Ledger held open names an ally of another people too (an Aldar is written already) */
const ledgerWrote = defineListener({
	id: 'warden.ledgerWrote',
	event: ledgerNamed,
	run(world, { dead }) {
		const entity = world.get(dead)
		if (entity && !ALDAREN.has(entity.def.id) && world.state(noQuarterUntil) <= world.time) writeName(world, entity, 1)
	}
})

/** A foe treated by Edrin is spared */
const foeTreated = defineListener({
	id: 'warden.foeTreated',
	event: treated,
	run(world, { patient, hostile }) {
		const entity = world.get(patient)
		if (hostile && entity?.alive) spare(world, entity, 'treated')
	}
})

/** The Ledger, as a pack of the rules */
export function withLedger(): GamePack {
	return {
		id: 'warden.ledger',
		components: [ledger, noQuarterUntil],
		events: [nameWritten, lifeSpared],
		listeners: [aldarDied, ledgerWrote, foeTreated]
	}
}
