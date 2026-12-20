import { defineComponent, defineEvent, type GamePack, type ObjectiveDef, type World } from '@v12-engine/engine'
import { PLAYER, type WardenMessage } from '../../ids'

/*
 * Phases (`book-two.md` §5 "Two-phase mission", `campaign.md` II.7): a mission of two halves. The mission moves to a
 * phase (`toPhase`): the objectives of the one before are ended as it says (done or failed), the new
 * phase's given, and the phase's name is on the HUD (`phaseReport`, a status line)
 */

export interface PhaseState {
	phase: number
	/** The phase's name, by the words' key */
	name?: WardenMessage
	/** When it began, in the world's seconds */
	since: number
}

export const phaseState = defineComponent<PhaseState>({ id: 'warden.phase', default: () => ({ phase: 0, since: 0 }) })

export const phaseChanged = defineEvent<{ phase: number; name?: string }>({ id: 'warden.phaseChanged', replicate: 'everyone' })

/** The phase a mission is in, 0 before the first */
export const phaseOf = (world: World) => world.state(phaseState).phase

/** Seconds into the phase */
export const inPhaseFor = (world: World) => world.time - world.state(phaseState).since

/** What happens to an objective of the phase that ends */
export type PhaseEnd = { id: string; how: 'done' | 'failed' }

/** Moves the mission to a phase: the old objectives ended as said, the new given */
export function toPhase(
	world: World,
	phase: number,
	{ name, end = [], give = [] }: { name?: WardenMessage; end?: PhaseEnd[]; give?: ObjectiveDef[] } = {}
): void {
	for (const { id, how } of end) {
		const open = world.objectives.of(PLAYER).some((each) => each.id === id && each.status === 'open')
		if (!open) continue
		if (how === 'done') world.objectives.complete(PLAYER, id)
		else world.objectives.fail(PLAYER, id)
	}
	for (const def of give) if (!world.objectives.has(PLAYER, def.id)) world.objectives.add(PLAYER, def)
	world.setState(phaseState, { phase, name, since: world.time })
	world.events.emit(phaseChanged, { phase, name })
}

/** What the HUD shows of the phase: its number and name */
export function phaseReport(world: World): Record<string, unknown> {
	const { phase, name } = world.state(phaseState)
	return phase > 0 ? { phase: { phase, name: name ?? null } } : {}
}

/** Phases, as a pack of the rules */
export function withPhases(): GamePack {
	return { id: 'warden.phases', components: [phaseState], events: [phaseChanged] }
}
