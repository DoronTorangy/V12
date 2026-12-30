/** What the films of Lantern Harbor share: where things are, and who makes room for the film's own people */
import type { Cinematic, Cut } from '@v12-engine/client'
import type { Vec2 } from '@v12-engine/engine'
import { looks } from 'folk/view'
import { ALLY, ENEMY, PLAYER, RIVAL } from '../../ids'
import { RAID } from '../../game/missions/harbor/places'
import { TOWNSFOLK } from '../../game/missions/harbor/types'
import { at } from '../drowned/stage'
import { type Actor, type Film, makeFilm } from '../kit'

export const LAMP = at(60, 48)
/** How high over the ground its glass is */
export const TOWER = 19
export const HOME = at(68, 96)
export const SEA_GATE = at(105, 80)
/** The water beside the dock, where she comes up, and the place on the dock over it, so high over the sea's bed */
export const WATER = at(112, 76.6)
export const DOCK = { ...at(109.4, 79.7), deck: 1.9 }
/** Where Fusewick stands and looks over the bay */
export const LOOKOUT = at(154.6, 82.2)
/** His store */
export const STORE = at(173, 80)

const isSomebody = (type: string) => type in looks || TOWNSFOLK.some((each) => each === type)

/** Whoever is about in the town while a film plays there: a raider who runs through a word to his daughter is not in it either */
const FOES = [ENEMY, RIVAL, RAID]

/** A film the harbour's people make room for, near a spot, as long as it plays: those who walk, not what stands there */
export const played =
	(
		seconds: number,
		near: Vec2 & { radius: number },
		make: (film: Film, cut: Cut) => Promise<void>,
		owners: readonly number[] = [PLAYER, ALLY]
	): Cinematic =>
	async (cut, params) => {
		for (const one of cut.state.entities())
			if (isSomebody(one.type) && [...owners, ...FOES].includes(one.owner) && Math.hypot(one.x - near.x, one.z - near.z) < near.radius)
				cut.units.hide(one.id)
		const film = makeFilm(cut, { seconds, from: Number(params?.t ?? 0) })
		// (nothing is drawn half through because somebody stands behind it)
		film.set(0, () => cut.env.apply({ seeThrough: { on: false } }, 0))
		await make(film, cut)
		await film.play()
	}

export const harrowAt = (film: Film, place: Vec2, facing: number): Promise<Actor> =>
	film.actor(looks.whalebane.model!, { at: place, facing, owner: PLAYER })
