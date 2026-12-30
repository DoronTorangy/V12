/** What the mountain's four films share: who is in them, where the kiln is, its light, the things they carry, the lines they say */
import type { Cinematic, ModelDef } from '@v12-engine/client'
import type { Vec2 } from '@v12-engine/engine'
import { looks } from 'folk/view'
import { ENEMY, PLAYER, RIVAL } from '../../ids'
import { type Actor, chance, type Film, makeFilm, type ShotLook, type View } from '../kit'

/** The map's own points (`scripts/maps/coldmountain/land.ts`, `names.ts`) */
export const SHELF: Vec2 = { x: 112, z: 178 }
export const MOUTH: Vec2 = { x: 112, z: 199 }
export const GATE: Vec2 = { x: 112, z: 128 }
export const CAMP: Vec2 = { x: 112, z: 65 }

/** Those of the story, whose colours they wear, and how high their eyes are */
const CAST = {
	orsen: ['tidesworn', PLAYER, 2.5],
	vaela: ['krakenbride', PLAYER, 2.75],
	torrun: ['stormshepherd', PLAYER, 2.7],
	sylie: ['palewing', PLAYER, 2.6],
	ashka: ['cinderhart', ENEMY, 2.5],
	oma: ['glazemother', ENEMY, 2.6],
	malcor: ['duskregent', RIVAL, 2.75]
} as const satisfies Record<string, readonly [keyof typeof looks, number, number]>
export type Who = keyof typeof CAST

export const model = (type: keyof typeof looks) => looks[type].model as ModelDef

/** Of what is on the map, never out of the picture: walls, vents, the hall's own */
const STAYS = new Set(['kilnvent', 'slagspout', 'gibbetlight', 'pressyard', 'brinekeep', 'bloodpool'])

/** Seconds between the pictures of a film that are drawn once before it plays */
const WARMS = 4

/**
 * A film on the mountain. The map's own people near its places are out of sight for as long as it lasts: an army stands wherever the player left
 * it, and that is in front of the camera. And nothing is drawn half through because somebody stands behind it. Black while its people are
 * fetched and every place it goes to is drawn once
 */
export const filmed =
	(seconds: number, clear: readonly (Vec2 & { radius: number })[], make: (film: Film) => Promise<void>): Cinematic =>
	async (cut, params) => {
		cut.stage.screen?.set({ fade: { color: [0, 0, 0], opacity: 1 } })
		for (const { id, type, x, z } of cut.state.entities())
			if (type in looks && !STAYS.has(type) && clear.some((near) => Math.hypot(x - near.x, z - near.z) < near.radius)) cut.units.hide(id)
		const film = makeFilm(cut, { seconds, from: Number(params?.t ?? 0) })
		film.set(0, () => cut.env.apply({ seeThrough: { on: false } }, 0))
		await make(film)
		await film.warm(Array.from({ length: Math.ceil(seconds / WARMS) }, (_, i) => (i + 0.5) * WARMS))
		await film.play()
	}

/** Close to a face, a little lower than the middle of the picture: `aside` is how many degrees round from looking straight into it */
export function close(
	film: Film,
	from: number,
	until: number,
	who: Actor,
	view: { aside: number; distance: number; to?: number },
	look: ShotLook = {}
): void {
	const looksAt = (who.facing(film.world(from + 0.1)) * 180) / Math.PI + 180
	const framed: View = { on: who, h: who.eyes - 0.1, distance: view.distance, yaw: looksAt + view.aside, pitch: 0, lens: 28 }
	film.shot(from, until, framed, { to: { distance: view.to ?? view.distance }, aperture: 1.9, ...look })
}

/** One of them as an actor; the one the map has under that name is not seen while the film plays */
export function someone(film: Film, who: Who, at: Vec2, facing: number): Promise<Actor> {
	const [type, owner, eyes] = CAST[who]
	film.cut.units.hide(who)
	return film.actor(model(type), { at, facing, owner, eyes })
}

/** A thing of the scenery, where it is made by now; `lying` on its back */
export const thing = (
	film: Film,
	src: string,
	at: Vec2,
	{ lying, ...options }: { facing?: number; scale?: number; owner?: number; lying?: boolean } = {}
): Promise<Actor | undefined> => film.thing({ src, scale: 1, ...(lying && { up: 'z' }) }, { at, ...options }).catch(() => undefined)

/** A line of theirs, by its key among the mission's words */
export function says(film: Film, at: number, speaker: string, key: string, seconds = 2.6): void {
	// (a skipped film ends its lines with it: nothing to say about that)
	film.at(at, () => void film.cut.say(speaker, { key: `coldmountain.${key}` }, seconds).catch(() => {}))
}

/** The kiln's own light, as the map has it (`scripts/maps/coldmountain/standing.ts`) */
const GLOW = {
	id: 1,
	x: MOUTH.x,
	z: MOUTH.z - 9,
	color: [1, 0.47, 0.12] as [number, number, number],
	range: 30,
	intensity: 0.7,
	height: 7,
	flicker: 0.18,
	when: 'always' as const,
	priority: 5
}

/** That light from so many times as strong to so many times, in steps over some seconds: the kiln breathes in, or goes out. (No other lamp is lit meanwhile: only where none is seen) */
export function kilnlight(film: Film, at: number, from: number, to: number, over: number): void {
	const steps = Math.max(1, Math.round(over * 6))
	for (let i = 1; i <= steps; i++) {
		const times = from + ((to - from) * i) / steps
		film.set(at + (over * i) / steps, () =>
			film.cut.env.apply({ lights: [{ ...GLOW, intensity: GLOW.intensity * times, range: GLOW.range * Math.sqrt(times) }] }, 0)
		)
	}
}

/** Something carried before somebody's chest: it goes where they go, from one second of the world to another */
export function carried(load: Actor | undefined, by: Actor, from: number, until: number, held: { ahead?: number; high?: number } = {}): void {
	if (!load) return
	const { ahead = 1.05, high = 1.9 } = held
	const before = (at: number): Vec2 => {
		const [place, facing] = [by.place(at), by.facing(at)]
		return { x: place.x + Math.sin(facing) * ahead, z: place.z + Math.cos(facing) * ahead }
	}
	load.stand(from, before(from), by.facing(from)).lift(from, high, 0)
	for (let at = from + 0.1; at <= until; at += 0.1) load.shift(at, before(at), 0.1, 'steady')
}

/** So many puffs of one effect along a line, one after another from a second on: a slide coming down, a border drawn */
export function along(
	film: Film,
	at: number,
	seconds: number,
	from: Vec2,
	to: Vec2,
	count: number,
	effect: string,
	options: { scale?: number; wide?: number; h?: number; params?: Record<string, unknown> } = {}
): void {
	const { scale = 1, wide = 0, h = 0, params } = options
	for (let i = 0; i < count; i++) {
		const t = i / Math.max(count - 1, 1)
		const place = {
			x: from.x + (to.x - from.x) * t + (chance(i * 3 + at) - 0.5) * wide,
			z: from.z + (to.z - from.z) * t + (chance(i * 5 + at) - 0.5) * wide
		}
		film.at(at + t * seconds, () => film.cut.fx(effect, { at: place, offset: [0, h, 0], scale, params }))
	}
}
