/**
 * The fight as it was made (`fight.json`, written by `packages/folk/art/duel.py`): what happens in it and when, and where everybody's body and blade
 * is at each moment of it. What the sparks, the blood, the sounds, the loose skulls and the cameras go by
 */
import type { Vec2 } from '@v12-engine/engine'
import { clamp, mix } from '../kit/sums'
import told from './fight.json'
import { C, K } from './places'

/** A point over the hill's top: on the map, and how high in metres */
export type Point = Vec2 & { h: number }

export type Fighter = keyof typeof told.tracks
const PARTS = ['hips', 'head', 'footL', 'footR', 'grip', 'tip'] as const
export type Part = (typeof PARTS)[number]

/** Something that happens in it: who does it or has it done to them, where, how hard (1 as usual), which way it goes and for how long */
export interface Happening {
	/** The fight's second */
	t: number
	what: string
	who?: string | string[]
	at?: number[]
	much?: number
	way?: number[]
	long?: number
}

export const HAPPENS = told.events as readonly Happening[]
/** The clips it is played in: from which second to which, and by whom */
export const CLIPS = told.clips
export const modelOf = (who: Fighter) => told.tracks[who]

/** A place of the fight (east, south, up, in the metres of the rigs) on the map */
export const placed = ([east, south, up]: readonly number[]): Point => ({ x: C.x + east * K, z: C.z - south * K, h: Math.max(up * K, 0.02) })
/** Which way that goes there, as the engine turns things: radians round */
export const heading = ([east, south]: readonly number[]): number => Math.atan2(east, -south)

/** Where a part of somebody is at a second of the fight (before they come, where they come in; after it, where they stopped) */
export function where(who: Fighter, part: Part, world: number): Point {
	const { from, every, at } = told.tracks[who] as { from: number; every: number; at: number[][] }
	const moment = clamp((world - from) / every, 0, at.length - 1.001)
	const [before, after] = [at[Math.floor(moment)], at[Math.floor(moment) + 1]]
	const first = PARTS.indexOf(part) * 3
	return placed([0, 1, 2].map((axis) => mix(before[first + axis], after[first + axis], moment % 1)))
}

/** Where on the ground somebody's hips are at each tenth of a second: what their model goes along while its clip plays over that place (`ground_under`) */
export function* way(who: Fighter): Generator<{ t: number; at: Point }> {
	const { from, every, at } = modelOf(who)
	for (let i = 0; i < at.length; i++) yield { t: from + i * every, at: placed(at[i]) }
}

/** How far to each side of a moment a camera feels what it follows, in seconds: it goes along with a body, not with each jolt of it */
const LAZY = 0.45

/** The middle of some of them, for a camera to go along with: each a fighter's part (their head, where none is named) */
export function middle(...of: readonly (Fighter | readonly [Fighter, Part])[]): (world: number) => Point {
	const parts = of.map((each) => (typeof each === 'string' ? ([each, 'head'] as const) : each))
	return (world) => {
		const sum = { x: 0, z: 0, h: 0 }
		let weights = 0
		for (let step = -3; step <= 3; step++) {
			const weight = 1 - Math.abs(step) / 4
			for (const [who, part] of parts) {
				const point = where(who, part, world + (step / 3) * LAZY)
				sum.x += point.x * weight
				sum.z += point.z * weight
				sum.h += point.h * weight
				weights += weight
			}
		}
		return { x: sum.x / weights, z: sum.z / weights, h: sum.h / weights }
	}
}

/** The seconds one's feet come down at, and where: each step of the fight is heard, and seen in the wet */
export function steps(who: Fighter): { t: number; at: Point }[] {
	const { from, every, at } = modelOf(who)
	const found: { t: number; at: Point }[] = []
	for (const part of ['footL', 'footR'] as const) {
		let up = 0
		for (let i = 1; i < at.length; i++) {
			const t = from + i * every
			const now = where(who, part, t)
			up = Math.max(up, now.h)
			const down = now.h <= where(who, part, t - every).h && now.h <= where(who, part, t + every).h
			const last = found.at(-1)
			if (down && up - now.h > 0.14 && !(last && t - last.t < 0.12)) {
				found.push({ t, at: now })
				up = now.h
			}
		}
	}
	return found.sort((a, b) => a.t - b.t)
}
