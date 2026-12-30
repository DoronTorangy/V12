/** What the high grass' films share: who is in them, the map's own people out of the way meanwhile, faces found by the camera, the wind */
import type { Cinematic, Cut, ModelDef } from '@v12-engine/client'
import type { Vec2 } from '@v12-engine/engine'
import { looks } from 'folk/view'
import { ALLY, ENEMY, PLAYER, RIVAL } from '../../ids'
import { type Actor, type Film, makeFilm, type ShotLook, type View } from '../kit'

export { at, backToPlay, line, sound, towards } from '../drowned/stage'

/** Where the map has things (`scripts/maps/windsteads.ts`) */
export const CAMP: Vec2 = { x: 58, z: 58 }
export const CAIRN: Vec2 = { x: 92, z: 58 }
export const GIANT: Vec2 = { x: 102, z: 100 }
export const PENS: Vec2 = { x: 122, z: 126 }
export const PARLEY: Vec2 = { x: 78, z: 84 }

/** Those of the story, whose colours they wear, and how high their eyes are */
const CAST = {
	torrun: ['stormshepherd', PLAYER, 2.75],
	ilka: ['skyquiver', PLAYER, 2.75],
	bram: ['herdfather', PLAYER, 2.9],
	oma: ['glazemother', ENEMY, 2.8],
	orsen: ['tidesworn', ALLY, 3.05]
} as const satisfies Record<string, readonly [keyof typeof looks, number, number]>

export const model = (type: keyof typeof looks) => looks[type].model as ModelDef

/** One of them as an actor */
export function someone(film: Film, who: keyof typeof CAST, place: Vec2, facing: number): Promise<Actor> {
	const [type, owner, eyes] = CAST[who]
	return film.actor(model(type), { at: place, facing, owner, eyes })
}

/** A thing of the scenery, where it is made by now */
export const thing = (
	film: Film,
	src: string,
	place: Vec2,
	options: { facing?: number; scale?: number; owner?: number } = {}
): Promise<Actor | undefined> => film.thing({ src, scale: 1 }, { at: place, ...options }).catch(() => undefined)

/**
 * A film in which these people of the map, near a place, are played by others: they are out of sight for as long as it lasts, also when it is skipped.
 * `cleared` leaves nothing of either side there, for a place somebody may have pitched a camp on
 */
export const staged =
	(seconds: number, near: Vec2 & { radius: number; cleared?: boolean }, make: (film: Film, cut: Cut) => Promise<void>): Cinematic =>
	async (cut, params) => {
		const heroes = new Set<string>(['stormshepherd', 'skyquiver', 'herdfather'])
		const kiln = ({ type, owner }: { type: string; owner: number }) => [ENEMY, RIVAL].includes(owner) && type !== 'ashhall'
		const away = cut.state
			.entities()
			.filter(
				(one) =>
					heroes.has(one.type) ||
					(one.type in looks && one.type !== 'markstone' && Math.hypot(one.x - near.x, one.z - near.z) < near.radius && (near.cleared || kiln(one)))
			)
		for (const { id } of away) cut.units.hide(id)
		const film = makeFilm(cut, { seconds, from: Number(params?.t ?? 0) })
		film.grade(0, { vignette: 0.24, saturation: 1.05, bloom: 0.35 })
		film.grade(seconds, { vignette: 0, saturation: 1, bloom: 0 }, 1.5)
		await make(film, cut)
		await film.play()
	}

/** Where in `Idle_A` the hands begin to be still for five seconds: before it and after they come up, and what they hold covers the face */
export const STILL = 5.8

/**
 * Close to a face: `aside` degrees round from looking straight into it, over 0 to their left, where their eyes go too and nothing is held. Whoever
 * `walks` through the shot goes on walking, the others stand still, from a second of `idle` where their head is turned the right way
 */
export function close(
	film: Film,
	from: number,
	until: number,
	who: Actor,
	view: { aside: number; distance: number; walks?: boolean; idle?: { from: number; rate?: number } } & Omit<View, 'on' | 'yaw' | 'distance'>,
	look: ShotLook = {}
): void {
	const { aside, walks, idle = { from: STILL }, ...rest } = view
	if (!walks) who.play(from, 'Idle_A', { loop: true, blend: 0, ...idle })
	const looksAt = (who.facing(film.world(from + 0.1)) * 180) / Math.PI + 180
	film.shot(from, until, { on: who, h: who.eyes, pitch: -1, lens: 30, yaw: looksAt + aside, ...rest }, { aperture: 1.9, ...look })
}

/** Seeds and petals blown along over the grass between two seconds: the wind as something one sees */
export function blown(film: Film, from: number, until: number, middle: Vec2, radius = 12): void {
	film.during(from, until, () => {
		const handle = film.cut.fx('petals', { at: middle, params: { radius, rate: 9 } })
		return () => handle?.stop()
	})
}
