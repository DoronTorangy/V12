/** What the moth wood's films share: places of its map, who is in them and in whose colours, lamps that are lit and put out */
import type { ModelDef } from '@v12-engine/client'
import type { Vec2 } from '@v12-engine/engine'
import { FIGHTERS } from 'folk'
import { looks } from 'folk/view'
import { ALLY, ENEMY, PLAYER } from '../../ids'
import { type Actor, type Film, sound } from '../kit'

/** A place by the played part's own corner, as `scripts/maps/mothwood.ts` counts them */
export const at = (x: number, z: number): Vec2 => ({ x: 34 + x, z: 34 + z })
export const NORTH = 0
export const EAST = Math.PI / 2
export const SOUTH = Math.PI
export const WEST = -Math.PI / 2

const CAST = {
	sylie: ['palewing', PLAYER],
	vesh: ['silkreaver', ENEMY],
	malcor: ['duskregent', ENEMY],
	ashka: ['cinderhart', ALLY]
} as const satisfies Record<string, readonly [keyof typeof looks, number]>

export const model = (type: keyof typeof looks) => looks[type].model as ModelDef

/** One of the story's; the one the rules have by that name is not seen meanwhile */
export function someone(film: Film, who: keyof typeof CAST, where: Vec2, facing: number): Promise<Actor> {
	const [type, owner] = CAST[who]
	if (film.cut.stage.named(who)) film.cut.units.hide(who)
	return film.actor(model(type), { at: where, facing, owner })
}

/** The units that stand near a place are not in the picture as long as the film runs: it has its own */
export function alone(film: Film, near: Vec2, radius: number): void {
	for (const { id, type, x, z } of film.cut.state.entities())
		if (type in FIGHTERS && Math.hypot(x - near.x, z - near.z) < radius) film.cut.units.hide(id)
}

/** A thing of the scenery, where it is made by now */
export const thing = (film: Film, src: string, where: Vec2, options: { facing?: number; scale?: number } = {}): Promise<Actor | undefined> =>
	film.thing({ src, scale: 1 }, { at: where, ...options }).catch(() => undefined)

/** A line, by its key among the mission's words */
export function says(film: Film, when: number, speaker: string, key: string, seconds = 2.6): void {
	// (a skipped film ends its lines with it: nothing to say about that)
	film.at(when, () => void film.cut.say(speaker, { key: `mothwood.${key}` }, seconds).catch(() => {}))
}

export const GREEN = '#7dffc4'
export const ROSE = '#ff7aa6'

/** Light that is there from a second of the film to another, so high over a place or over somebody who carries it: as a lamp is lit, and as it goes out */
export function lamp(
	film: Film,
	from: number,
	until: number,
	by: Vec2 | Actor,
	options: { color?: string; h?: number; size?: number; shine?: number; lit?: boolean } = {}
): void {
	const { color = GREEN, h = 1.7, size = 1, shine = 1.6, lit = false } = options
	film.during(from, until, () => {
		const place = 'place' in by ? by.place(film.world(film.time)) : by
		const handle = film.cut.fx('lamp-glow', { at: place, offset: [0, h, 0], scale: size, params: { color, shine } })
		return () => handle?.stop()
	})
	if (lit) sound(film, from, 'lamp-lit', { volume: 0.7 })
	const out = 'place' in by ? by.place(film.world(until)) : by
	film.at(until, () => void film.cut.fx('lamp-out', { at: out, offset: [0, h, 0], scale: size, params: { color } }))
}

/** Before and after: the picture of the wood's films, and as play has it again by the last second */
export function wood(film: Film): void {
	film.grade(0, { saturation: 1.08, contrast: 1.05, vignette: 0.28, bloom: 0.5, grain: 0.05 })
	film.grade(film.seconds, { saturation: 1, contrast: 1, vignette: 0, bloom: 0, grain: 0 }, 2)
}
