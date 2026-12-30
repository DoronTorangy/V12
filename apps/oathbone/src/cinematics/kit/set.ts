/**
 * How a film is lit and seen, shot by shot, as on a set: a key light from beside the camera and a stronger one from behind, which draws the
 * edges of whoever the shot is of; a lens that is sharp on them and soft behind; a hand that holds it; and something in the air between.
 *
 * ```ts
 * dress(film, { key: '#ffd0a0', rim: '#9fb8ff', air: 'spray' })
 * dress(film, { from: 41, key: '#ff9a50', much: 1.4, air: 'embers' }) // from there on, another place
 * ```
 *
 * A shot that says something itself (`aperture`, `handheld`) keeps it. One of the land, or of a crowd from far off, is only given the air.
 */
import type { FxDef, ParticleDef } from '@v12-engine/client'
import type { Actor } from './actor'
import type { Film } from './film'
import { RADIANS } from './sums'

/** What hangs or falls in the air of a place */
export type Air = keyof typeof AIR

export interface Dress {
	/** The film's seconds it goes for: all of it when left out */
	from?: number
	until?: number
	/** The colour of the light from beside the camera, and of the one behind them */
	key?: string
	rim?: string
	/** How strong both are (1), and the one behind them alone */
	much?: number
	rimMuch?: number
	/** What is in the air: nothing when left out */
	air?: Air
	/** How much a hand that holds the camera wanders, where a shot says nothing: 0.05 when left out */
	handheld?: number
	/** How soft what is not looked at is: 1 as it comes, 0 not at all, 2 twice as much */
	soft?: number
}

/** From further off than this no lamp reaches anybody, and the lens is sharp all the way */
const NEAR = 15
/** How far round from the camera each stands, how far from who is lit, how high */
const KEY = { turned: 48, away: 4.6, h: 3.6 }
const RIM = { turned: 206, away: 3.8, h: 4.4 }

export function dress(film: Film, how: Dress = {}): void {
	const { from = 0, until = Infinity, key = '#ffe2c4', rim = '#b9cdf2', much = 1, rimMuch = 1, air, handheld = 0.05, soft = 1 } = how
	const dressed = new Set<Film['shots'][number]>()
	film.last(() => {
		for (const shot of film.shots) {
			if (shot.from < from || shot.from >= until || dressed.has(shot)) continue
			dressed.add(shot)
			const distance = shot.view.distance ?? 30
			const ends = Math.min(shot.until, film.shots[film.shots.indexOf(shot) + 1]?.from ?? Infinity, film.seconds)
			shot.handheld ??= handheld
			if (soft > 0 && distance < NEAR) shot.aperture ??= (stop(distance) * (film.subjectsOf(shot).length > 1 ? 1.7 : 1)) / soft
			film.during(shot.from, ends, () => {
				const lamps: ({ stop(): void } | undefined)[] = []
				const [who] = distance < NEAR ? film.subjectsOf(shot) : []
				if (who) {
					const lamp = ({ turned, away, h }: typeof KEY, color: string, strength: number) =>
						lamps.push(film.fx('film-lamp', { ...lampAt(film, who, (shot.view.yaw ?? 0) + turned, away, h), params: { much: strength, color } }))
					lamp(KEY, key, 0.26 * much)
					lamp(RIM, rim, 0.75 * much * rimMuch)
				}
				if (air) lamps.push(film.fx(`film-air-${air}`, { at: looksAt(film, shot.view), params: { wide: Math.min(4 + distance * 0.8, 22) } }))
				return () => lamps.forEach((lamp) => lamp?.stop())
			})
		}
	})
}

/** The f-stop for so far off: a face alone is sharp from close by, two who talk are both */
const stop = (distance: number): number => (distance < 3 ? 1.8 : distance < 7 ? 2.2 : distance < 10 ? 3.4 : 6)

/** A lamp that goes along with somebody, so far round them */
function lampAt(film: Film, who: Actor, turned: number, away: number, h: number) {
	const way = turned * RADIANS
	const world = film.world(film.time)
	return { on: who.prop.id, offset: [-Math.sin(way) * away, h + who.high(world), -Math.cos(way) * away] as const }
}

/** The place on the ground a shot looks at as it begins */
function looksAt(film: Film, { on, along, x = 0, z = 0 }: Film['shots'][number]['view']) {
	const world = film.world(film.time)
	const goes = along?.(world) ?? on?.place(world)
	return goes ? { x: goes.x + x, z: goes.z + z } : { x, z }
}

// ---- what is in the air

/** Bits in the air of a place, all about who is looked at and on the way to them: how many, how large, how they fall and what they are like */
const bits = (about: string, particles: ParticleDef): FxDef => ({
	about,
	tags: ['film'],
	loop: true,
	params: { wide: 8 },
	parts: [
		{
			offset: [0, 2, 0],
			particles: {
				shape: (p) => ({ type: 'box', size: [p.wide, 4.4, p.wide] }),
				direction: [
					[-1, -0.4, -1],
					[1, 0.4, 1]
				],
				texture: 'soft',
				blend: 'alpha',
				prewarm: 4,
				alpha: [
					[0, 0],
					[0.15, 1],
					[0.8, 0.8],
					[1, 0]
				],
				...particles
			}
		}
	]
})

const AIR = {
	/** Dust that light falls on: a room, a dry road */
	dust: bits('Dust in the light', {
		rate: 26,
		lifetime: [4, 7],
		speed: [0.02, 0.12],
		size: 0.024,
		color: '#ffe6c2',
		noise: { strength: 0.25, scale: 2 },
		wind: 0.15
	}),
	/** Fine water off the sea */
	spray: bits('Fine water in the wind', {
		rate: 90,
		lifetime: [1.2, 2.4],
		speed: [0.2, 0.7],
		size: 0.027,
		color: '#d6e6f0',
		gravity: 0.5,
		wind: 0.8
	}),
	/** What a fire has let go of, still falling */
	ash: bits('Ash coming down', {
		rate: 34,
		lifetime: [4, 7],
		speed: [0.02, 0.15],
		size: 0.043,
		color: '#8d8783',
		gravity: 0.06,
		noise: { strength: 0.35, scale: 1.6 },
		wind: 0.35
	}),
	embers: bits('Embers going by', {
		rate: 26,
		lifetime: [1.6, 3.4],
		speed: [0.2, 0.8],
		size: 0.032,
		color: '#ff8a3a',
		blend: 'add',
		gravity: -0.35,
		noise: { strength: 0.9, scale: 1.2 },
		wind: 0.5
	}),
	snow: bits('Snow close by', {
		rate: 70,
		lifetime: [3, 5],
		speed: [0.05, 0.2],
		size: 0.039,
		color: '#eef3fa',
		gravity: 0.35,
		noise: { strength: 0.3, scale: 1.8 },
		wind: 0.6
	}),
	/** What moths leave behind them */
	scales: bits('Dust off wings, that shines', {
		rate: 22,
		lifetime: [3, 6],
		speed: [0.03, 0.15],
		size: 0.028,
		color: '#cbb6ff',
		blend: 'add',
		noise: { strength: 0.5, scale: 1.4 },
		wind: 0.2
	})
}

export const setEffects = {
	'film-lamp': {
		about: 'A lamp of the set, out of the picture: what a shot is lit with',
		tags: ['film'],
		loop: true,
		params: { much: 1, range: 11, color: '#b9cdf2' },
		parts: [{ light: { color: (p) => p.color, intensity: (p) => 2 * p.much, range: (p) => p.range, fadeIn: 0, fade: 0 } }]
	} as FxDef,
	...Object.fromEntries(Object.entries(AIR).map(([name, def]) => [`film-air-${name}`, def]))
}
