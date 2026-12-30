/**
 * A downpour seen from the ground, for a film (`cinematics/duel/storm.ts` turns it on and moves it): rain that is heavy near the eye, what it does
 * where it lands, water standing on the top of a hill and shining, and a bolt far off. It only draws (`wetGround.ts`, `downpour.ts`), and everything in
 * it is worked out of `clock` alone, the film's *world* second: slowed, the drops hang; stopped, they stand; sought, they are where they were
 */
import type { Vec2 } from '@v12-engine/engine'

export interface Bolt extends Vec2 {
	/** Metres from the ground to where it leaves the clouds, and how far to the sides it reaches */
	high: number
	wide: number
	/** Which one: no two are the same */
	seed: number
	/** How bright it is just now, 0..1 */
	bright: number
}

export interface Wet {
	/** The middle of the ground that is wet, and how far round it is */
	middle: Vec2
	reach: number
	/** The height water stands at, as the ground's own heights are: where the ground is lower, there is a puddle */
	level: number
	/** How far round the middle there are puddles */
	pools: number
}

export const tempest: {
	/** What is wet: nothing of all this is drawn while there is none */
	wet?: Wet
	/** The world's second */
	clock: number
	/** How fast the world goes: a drop is drawn as long as it falls while a shutter is open */
	rate: number
	/** How hard it rains, 0..1 */
	rain: number
	/** The wind's way and speed, metres a second */
	wind: Vec2
	/** How much of a stroke of lightning lights the drops just now, 0..1 */
	flash: number
	bolt?: Bolt
} = { clock: 0, rate: 1, rain: 1, wind: { x: 0, z: 0 }, flash: 0 }

/** The storm is over: nothing of it is drawn */
export function calm(): void {
	Object.assign(tempest, { wet: undefined, bolt: undefined, clock: 0, rate: 1, rain: 1, wind: { x: 0, z: 0 }, flash: 0 })
}
