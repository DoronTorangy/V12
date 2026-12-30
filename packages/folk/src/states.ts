/**
 * The states of the folk: a second look of a unit, in a file of its own beside it (`shoalguard.unburied.glb`), made by the art's scripts in the
 * same run as the unit (`art/states.py`; which there are, `folk.json` says). It stands on the unit's own joints and is played with the unit's own
 * clips, so whatever plays the one plays the other. What a state is in the rules is its race's own (`isUnburied`, …)
 */
import type { ModelDef } from '@v12-engine/client'
import art from './folk.json'
import { looks } from './looks'

/** What the art says of whoever has states */
interface Stated {
	states?: string[]
}

/** The states a unit has a model of its own for, by name: a fighter's or one of the townsfolk's */
export function statesOf(id: string): readonly string[] {
	return ({ ...art.town, ...art.folk } as unknown as Record<string, Stated | undefined>)[id]?.states ?? []
}

/**
 * How a model shines (`art/brush.py`, `Card.shines`): its files say next to nothing of how bright, for its light to be its picture's alone, so its
 * halo is asked for so many times over. 1 is as bright as it was painted
 */
export function halo(much: number): number {
	return much * 50
}

/** What burns inside the demons and the dead has a halo of its own colour; as strong as the files' own (`art/model.py`, `SHINE`). A white one makes salmon of it */
export const AMBER_HALO: [number, number, number] = [0.02, 0.0085, 0.001]

/** What the look of a state says of it, beside its file. (more halo than this, and the light in the ribs of the dead goes white) */
const SAYS: Readonly<Record<string, Partial<ModelDef>>> = {
	unburied: { glow: halo(0.4), material: { lit: { emissive: AMBER_HALO }, torn: { emissive: AMBER_HALO } } }
}

/** The model of a unit in a state, given its usual one: that one itself where the unit has no such state. `more`: what else its look says of it */
export function inState(usual: ModelDef, id: string, state: string, more: Partial<ModelDef> = {}): ModelDef {
	if (!statesOf(id).includes(state)) return usual
	// (the demons shine less than the others, and hurt no more than before)
	return { ...usual, src: `folk/${id}.${state}.glb`, glow: usual.glow ?? halo(1), ...SAYS[state], ...more }
}

/**
 * The model of a unit in a state (`stateModel('shoalguard', 'unburied')`), for a look's `modelFor`, one of its `looks`, or an actor's in a film. Its
 * usual model where it has no such state. The same model each time for the same words: a new one would be built again
 */
export function stateModel(id: keyof typeof looks, state: string): ModelDef {
	const { model, looks: kinds } = looks[id]
	return kinds?.[state] ?? model!
}
