/**
 * For whoever works on the hill, the storm or the loose things: the place with nobody in it, in a few slow shots from the heights a duel is filmed at
 * (`/?duel&place`), and the fight gone through from low down beside it, with nothing but its fighters and what they kick (`/?duel&place=kicked`)
 */
import type { Cinematic } from '@v12-engine/client'
import { makeFilm, quietSkip, type View } from '../kit'
import { fighters } from './cast'
import { middle } from './fight'
import { C } from './places'
import { skulls, strewn } from './skulls'
import { type Strike, storm } from './storm'
import { BLACK, keepsTime } from './times'

const SHOTS: { seconds: number; from: View; to: View }[] = [
	// along the ground to the north, as the two will be seen: she left, he right
	{ seconds: 9, from: { ...C, h: 1.5, distance: 8.5, yaw: 0, pitch: 1, lens: 34 }, to: { x: C.x + 0.8, distance: 7.6 } },
	{ seconds: 8, from: { ...C, h: 1.3, distance: 7, yaw: 318, pitch: -2, lens: 30 }, to: { yaw: 330 } },
	// low, against the light
	{ seconds: 7, from: { ...C, h: 1, distance: 6, yaw: 48, pitch: 3, lens: 38 }, to: { distance: 5.2 } },
	{ seconds: 7, from: { ...C, h: 1.6, distance: 9, yaw: 88, pitch: 2, lens: 30 }, to: { yaw: 98 } },
	// down on the dead
	{ seconds: 7, from: { ...C, h: 0.2, distance: 5.5, yaw: 12, pitch: 28, lens: 32 }, to: { x: C.x + 1.5 } },
	{ seconds: 7, from: { ...C, h: 2, distance: 34, yaw: 8, pitch: 11, lens: 38 }, to: { distance: 30 } }
]
const STRUCK: readonly { at: number; how: Strike }[] = [
	{ at: 4, how: 'great' },
	{ at: 12, how: 'near' },
	{ at: 20, how: 'far' },
	{ at: 28, how: 'near' },
	{ at: 42, how: 'great' }
]

export const trial: Cinematic = async (cut, params) => {
	const film = makeFilm(cut, { seconds: SHOTS.reduce((sum, { seconds }) => sum + seconds, 0), from: Number(params?.t) || 0 })
	quietSkip(film)
	storm(film, { strikes: STRUCK })
	// two that go round among the skulls, as feet would, and something heavy that comes down
	const loose = await film.loose(strewn())
	loose.pusher((world) => ({ x: C.x + Math.sin(world * 0.9) * 2.2, z: C.z + Math.cos(world * 0.9) * 1.6, r: 0.2 }))
	loose.pusher((world) => ({ x: C.x + Math.sin(world * 0.7 + 2) * 4, z: C.z + Math.cos(world * 1.1) * 3, r: 0.3 }))
	loose.burst(31, C, 5, 5)
	let at = 0
	for (const { seconds, from, to } of SHOTS) film.shot(at, (at += seconds), from, { to, of: [], ease: 'steady', handheld: 0.15 })
	await film.play()
}

export const kicked: Cinematic = async (cut, params) => {
	const film = makeFilm(cut, { seconds: BLACK, from: Number(params?.t) || 0, friends: [] })
	keepsTime(film)
	quietSkip(film)
	await Promise.all([fighters(film), skulls(film)])
	storm(film)
	const between = middle('ashka', 'skarneth')
	film.shot(0, BLACK, { along: (world) => ({ ...between(world), h: 0 }), h: 0.7, distance: 7.5, yaw: 350, pitch: 11, lens: 34 }, { of: [] })
	await film.play()
}
