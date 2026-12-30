/** What the films of mission I share: the players' own units out of sight while a film's stand-ins play them, and where things are on the map */
import type { Cut, Cinematic } from '@v12-engine/client'
import type { Vec2 } from '@v12-engine/engine'
import { looks, townLooks } from 'folk/view'
import { ALLY, PLAYER } from '../../ids'
import type { Word } from '../../words/en'
import type { Speaker } from '../../cast'
import { type Actor, type Film, line as said, makeFilm } from '../kit'

export const at = (x: number, z: number): Vec2 => ({ x, z })
/** A heading, from degrees: 0 looks up the map, 90 to the east */
export const towards = (degrees: number) => (degrees * Math.PI) / 180

/** How the game's own camera looks: every film that goes on into play ends there */
export const PLAYED = { distance: 30, yaw: 0, pitch: 54, lens: 34 }

/** The picture's exposure as the maps have it (`src/look/environments.ts`): what a film goes back to */
export const EXPOSURE = 1.25
/** A film whose stand-ins take the places of these owners' units near a spot, for as long as it plays (also when it is skipped) */
export const staged =
	(
		seconds: number,
		near: Vec2 & { radius: number },
		make: (film: Film, cut: Cut) => Promise<void>,
		owners: readonly number[] = [PLAYER, ALLY]
	): Cinematic =>
	async (cut, params) => {
		const away = cut.state
			.entities()
			// (the great lamp is no stand-in's place to take: it is what the last film looks at)
			.filter((one) => one.type !== 'greatlamp' && owners.includes(one.owner) && Math.hypot(one.x - near.x, one.z - near.z) < near.radius)
			.map(({ id }) => id)
		const hide = (hidden: boolean) => away.forEach((id) => cut.stage.hide(id, hidden))
		hide(true)
		try {
			const film = makeFilm(cut, { seconds, from: Number(params?.t ?? 0) })
			// (nothing is drawn half through because somebody stands behind it)
			film.set(0, () => cut.env.apply({ seeThrough: { on: false } }, 0))
			// (a film's own rest is 1, which is darker than the game the player has just seen)
			film.grade(0, { exposure: EXPOSURE })
			await make(film, cut)
			await film.play()
		} finally {
			hide(false)
		}
	}

/** A line said at a second of a film, by whom, for so long: acted by whoever in the film it is (`kit.ts`) */
export function line(film: Film, time: number, speaker: Speaker, text: Word, seconds = 3): void {
	said(film, time, speaker, { key: text }, seconds)
}
/** A sound of the film's, everywhere, or at a place */
export function sound(film: Film, time: number, name: string, place?: Vec2, volume = 1): void {
	film.at(time, () => film.cut.audio.sound(name, { ...(place && { at: place }), volume }))
}

export const tortoise = (film: Film, place: Vec2, facing: number): Promise<Actor> =>
	film.actor(looks.harborshell.model!, { at: place, facing, owner: ALLY })
export const orsenAt = (film: Film, place: Vec2, facing: number): Promise<Actor> =>
	film.actor(looks.tidesworn.model!, { at: place, facing, owner: PLAYER })
export const pellAt = (film: Film, place: Vec2, facing: number): Promise<Actor> =>
	film.actor(looks.netmender.model!, { at: place, facing, owner: ALLY })
const COAST = [townLooks.salt_villager_1, townLooks.salt_villager_2, townLooks.salt_villager_3]
/** The coast's people, of all three kinds in turn, one at each place */
export const villagers = (film: Film, places: readonly Vec2[], facing: number): Promise<Actor[]> =>
	Promise.all(places.map((place, i) => film.actor(COAST[i % COAST.length].model!, { at: place, facing, owner: ALLY })))
/** Orsen's handful, one at each place */
export const guards = (film: Film, places: readonly Vec2[], facing: number | Vec2): Promise<Actor[]> =>
	film.crowd(looks.shoalguard.model!, places, { facing, owner: PLAYER })

/** A shot against the light, between two cuts: the picture is brighter for as long as it lasts, so that a face can be read */
export function brighter(film: Film, from: number, until: number): void {
	film.grade(from, { exposure: 2.3 }, 0.02)
	film.grade(until, { exposure: EXPOSURE }, 0.02)
}

/** The camera down from wherever it was to where the player's own hangs over a place; it begins so many degrees `aside` */
export function backToPlay(film: Film, from: number, place: Vec2, aside = -14): void {
	const { distance, yaw, pitch, lens } = PLAYED
	film.shot(
		from,
		film.seconds,
		{ ...place, h: 1, distance: distance * 0.62, yaw: yaw + aside, pitch: 24, lens },
		{ to: { h: 0, distance, yaw, pitch, lens } }
	)
}
