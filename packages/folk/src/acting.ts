/**
 * The folk playing their parts in a cutscene: the clips made for it (`art/acting.py`; which there are and what each is for: `art/ACTING.md`) lie in
 * a file of their own beside each model (`folk/tidesworn.acting.glb`), and nobody loads them who does not ask:
 *
 * 	film.actor(acting('tidesworn', { armed: false }), { x: 40, z: 42 }).play(2, 'Kneel_Down', { … })
 *
 * Two who do something together have a clip each and stand as `beside` says
 */
import type { ModelDef } from '@v12-engine/client'
import told from './acting.json'
import { looks } from './looks'
import { stateModel } from './states'

/** Where the other of the two stands, seen from the first: metres ahead and to the left, and turned so many degrees to the left of how the first faces */
interface Pair {
	/** The clip of the other */
	other: string
	forward: number
	left: number
	turn: number
	/** How high who is carried is: its hips so far over the shoulder or the hip of who carries */
	lift?: [over: 'shoulder' | 'hip', by: number]
}

/** What a clip of acting is */
export interface ActingClip {
	seconds: number
	loop: boolean
	/** What happens in it, and at which second: `hit`, `foot`, `let go`, … */
	marks?: [what: string, at: number][]
	/** Made for empty hands: play it on `acting(id, { armed: false })` */
	empty?: boolean
	pair?: Pair
}

/** Every clip there is for a film, by its name. (`Execute` is there for who holds something in the right hand, `Free_CrossArms` for who stands on two legs) */
export const actingClips = told.clips as unknown as Readonly<Record<string, ActingClip>>

const strides = told.strides as Readonly<Record<string, Readonly<Record<string, number>>>>
const bodies = told.bodies as Readonly<Record<string, { hip: number; shoulder: number } | undefined>>

/** How large one of the folk is drawn in the game */
const drawn = (id: string): number => (looks as Readonly<Record<string, { model?: ModelDef } | undefined>>)[id]?.model?.scale ?? 1

/**
 * Metres a second the feet cover in each of one's walks of acting, played at its own speed, as large as it is drawn: for `film.actor(…, { strides })`.
 * Who walks backward has less than none. `scale`: how many times larger than in the game it is drawn
 */
export function actingStrides(id: string, scale = 1): Readonly<Record<string, number>> {
	return Object.fromEntries(Object.entries(strides[id] ?? {}).map(([clip, far]) => [clip, far * drawn(id) * scale]))
}

/**
 * The model of one of the folk with the clips for cutscenes beside its own. `armed: false`: with empty hands, as most of them are made for; `state`:
 * one of its states (`stateModel`). The same model each time for the same words: a new one would be built again
 */
export function acting(id: keyof typeof looks, options: { armed?: boolean; state?: string } = {}): ModelDef {
	const { armed = true, state = '' } = options
	const key = `${id} ${armed} ${state}`
	const known = models.get(key)
	if (known) return known
	const usual = state ? stateModel(id, state) : looks[id].model!
	const made: ModelDef = { ...usual, clipsFile: `folk/${id}.acting.glb`, ...(armed ? {} : { hold: [] }) }
	models.set(key, made)
	return made
}
const models = new Map<string, ModelDef>()

/** One of the two: which of the folk, how many times larger than in the game it is drawn, where it stands and which way it faces (radians, as units do) */
interface Standing {
	id: string
	scale?: number
	x: number
	z: number
	facing: number
}

/** How much larger one of two may be who touch each other, for hands to land where they should */
const UNEVEN = 1.12

/**
 * The `scale` each of two is drawn with who touch each other in a film. In the game a hero is much larger than a villager (1.7 to 1), and no hand of
 * theirs would reach the other's collar: drawn so, they meet in the middle, the hero still the larger. For the shot in which they touch, for the
 * actors and for `beside`
 */
export function evened(first: string, other: string): [first: number, other: number] {
	const [one, two] = [drawn(first), drawn(other)]
	if (Math.max(one, two) / Math.min(one, two) <= UNEVEN) return [1, 1]
	const middle = Math.sqrt(one * two)
	const more = Math.sqrt(UNEVEN)
	return one > two ? [(middle * more) / one, middle / more / two] : [middle / more / one, (middle * more) / two]
}

/**
 * Where the other of two stands for a clip they play together, given the one who does it: who grabs, shoves, holds, carries
 *
 * 	const place = beside('Grab_Collar', { id: 'cinderhart', x: 40, z: 40, facing: 0 }, { id: 'tidesworn' })
 * 	orsen.stand(2, place, place.facing)
 */
export function beside(
	clip: string,
	first: Standing,
	other: { id: string; scale?: number }
): { x: number; z: number; facing: number; y: number; clip: string } {
	const pair = actingClips[clip]?.pair
	if (!pair) throw new Error(`folk: ${clip} is not a clip of two`)
	const [one, two] = [drawn(first.id) * (first.scale ?? 1), drawn(other.id) * (other.scale ?? 1)]
	// (whoever the larger of them is, they do not stand in each other)
	const size = pair.lift ? one : (one + two) / 2
	// (a facing grows to the right, seen from above)
	const [sin, cos] = [Math.sin(first.facing), Math.cos(first.facing)]
	const [forward, left] = [pair.forward * size, pair.left * size]
	const [mine, theirs] = [bodies[first.id], bodies[other.id]]
	const y = pair.lift && mine && theirs ? (mine[pair.lift[0]] + pair.lift[1]) * one - theirs.hip * two : 0
	return {
		x: first.x + sin * forward - cos * left,
		z: first.z + cos * forward + sin * left,
		facing: first.facing - (pair.turn * Math.PI) / 180,
		y,
		clip: pair.other
	}
}
