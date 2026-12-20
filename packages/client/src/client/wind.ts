import { smoothstep, type Vec2, type WindGust } from '@v12-engine/engine'
import type { MapWind } from '#client/client/maps/looks'

/**
 * The wind as it blows this moment (`MapWind`, its gusts worked in): which way, as a unit vector on the ground, and how
 * strong, 0 to about 1.3 at the top of a gust of a gale. What the grass, the rain, the snow and a game's own parts move
 * with (`CellLayerFrame.wind`, `WeatherView.frame`, `client.wind`)
 *
 * @beta
 */
export interface WindNow {
	/** Where it blows towards, a unit vector on the ground */
	readonly x: number
	/** The other ground axis of the unit vector it blows towards (with `x`) */
	readonly z: number
	/** How strong, gusts and all */
	readonly strength: number
	/** Whether the map has a wind at all: without one, the grass sways a little as it always has */
	readonly blowing: boolean
}

/** How much a wind that says nothing of it comes and goes */
const GUSTS = 0.3

/**
 * The way a wind blows, as a unit vector on the ground, from degrees around from north (towards -z), clockwise seen
 * from above: 0 north, 90 east (+x)
 *
 * @beta
 */
export function windDirection(around: number): { x: number; z: number } {
	const angle = (around * Math.PI) / 180
	return { x: Math.sin(angle), z: -Math.cos(angle) }
}

/** A smooth value noise in time, 0 to 1, for the gusts: two waves of no common period, eased */
const swell = (t: number, seed: number) => {
	const a = Math.sin(t * 0.73 + seed) * 0.5 + Math.sin(t * 1.91 + seed * 2.3) * 0.3 + Math.sin(t * 0.29 + seed * 0.7) * 0.2
	return a * 0.5 + 0.5
}

/**
 * How many local gusts blow at once (`SceneWind.gust`, `client.gust`): a gust more takes the place of the one nearest
 * its end
 *
 * @internal
 */
export const GUST_SLOTS = 4

/** Cells between one wave over a field and the next, along the wind @internal */
export const WAVE_SPACING = 12

/** The waves' phase is kept below this, a whole number of the noise's periods of both its octaves */
const WAVE_WRAP = 512

/** How long it takes the waves' way to turn to a new wind's, in seconds */
const WAVE_TURN = 1

/** A gust's seconds when it says none (`WindGust.lasts`) */
const GUST_LASTS = 0.6

/** A local gust blowing: where, how far and hard, which way (none: outwards, a ring), how long, how long so far */
interface Gust {
	x: number
	z: number
	radius: number
	strength: number
	/** The way it blows, a unit vector: none for a ring outwards from its middle */
	way?: { x: number; z: number }
	lasts: number
	age: number
}

/**
 * The wind of a scene, as it blows each frame: set from the map's (`set`), its gusts moved on (`frame`). One a scene
 * (`windOf`), so that what draws in it reads the same wind. Besides the wind itself, what every layer of grass and bushes
 * in the scene moves with alike, so that their waves and gusts line up: the waves rolling downwind over a field
 * (`waves`), and the local gusts blowing (`gusts`, `gust`)
 *
 * @beta
 */
export class SceneWind {
	private wind?: MapWind
	private time = 0
	private current: WindNow = { x: 0.8, z: 0.6, strength: 0, blowing: false }
	/**
	 * The waves over a field: how far they have rolled, in waves (kept under `WAVE_WRAP`), the way they roll (x, z: the
	 * map's wind's, its gusts' turning left out, turning to a new wind's over a second), and the wind's strength now
	 */
	readonly waves = new Float32Array([0, 0.8, 0.6, 0])
	/**
	 * The local gusts blowing, two vec4 a slot (`GUST_SLOTS`): x, z, how far out it reaches now (a ring's front, a push's
	 * radius), how hard it pushes now (0 for a free slot); the way it pushes (x, z, none for outwards), how wide a ring's
	 * front is, 0 for a ring or 1 for a push one way
	 */
	readonly gusts = new Float32Array(GUST_SLOTS * 8)
	private readonly slots: (Gust | undefined)[] = new Array(GUST_SLOTS)
	private steadied = false

	/** The map's wind from now on: none is still */
	set(wind: MapWind | undefined): void {
		this.wind = wind && wind.strength > 0 ? wind : undefined
		this.update()
	}

	/** As it blows now */
	get now(): WindNow {
		return this.current
	}

	/** Every frame: the gusts come and go, the waves roll on, the local gusts spread and die down */
	frame(dt: number): void {
		this.time += dt
		this.update()
		this.roll(dt)
		this.blowGusts(dt)
	}

	/**
	 * A gust of wind at a place (`WindGust`): a ring blowing outwards from it as it spreads (an explosion's), or a push
	 * one way over its radius (`around`), dying down over its seconds. `GUST_SLOTS` at once: one more takes the place of
	 * the one nearest its end
	 */
	gust(at: Vec2, gust: WindGust): void {
		const radius = gust.radius
		const strength = gust.strength
		const lasts = gust.lasts ?? GUST_LASTS
		if (!(radius > 0) || !Number.isFinite(radius) || !(strength > 0) || !Number.isFinite(strength) || !(lasts > 0)) return
		const { slots } = this
		let into = 0
		let latest = -1
		for (let i = 0; i < GUST_SLOTS; i++) {
			const slot = slots[i]
			if (!slot) {
				into = i
				break
			}
			const along = slot.age / slot.lasts
			if (along > latest) {
				latest = along
				into = i
			}
		}
		slots[into] = {
			x: at.x,
			z: at.z,
			radius,
			strength: Math.min(strength, 3),
			...(gust.around !== undefined && Number.isFinite(gust.around) && { way: windDirection(gust.around) }),
			lasts,
			age: 0
		}
		this.blowGusts(0)
	}

	/** How many local gusts blow now */
	get gusting(): number {
		let count = 0
		for (let i = 0; i < GUST_SLOTS; i++) if (this.slots[i]) count++
		return count
	}

	/** The waves rolled on downwind, as fast as the wind is strong, their way turned to the wind's */
	private roll(dt: number): void {
		const { waves, wind } = this
		const strength = this.current.strength
		if (wind) {
			const way = windDirection(wind.around)
			if (!this.steadied) {
				waves[1] = way.x
				waves[2] = way.z
				this.steadied = true
			} else {
				const t = 1 - Math.exp(-dt / WAVE_TURN)
				const x = waves[1] + (way.x - waves[1]) * t
				const z = waves[2] + (way.z - waves[2]) * t
				const length = Math.hypot(x, z) || 1
				waves[1] = x / length
				waves[2] = z / length
			}
		}
		// cells a second, 2 in a breeze to 8 in a gale, in waves
		waves[0] = (waves[0] + (dt * (2 + 6 * strength)) / WAVE_SPACING) % WAVE_WRAP
		waves[3] = strength
	}

	/** The local gusts a frame on: a ring's front spreads and each dies down, gone at its end */
	private blowGusts(dt: number): void {
		const { slots, gusts } = this
		for (let i = 0; i < GUST_SLOTS; i++) {
			const slot = slots[i]
			const o = i * 8
			if (slot) slot.age += dt
			if (!slot || slot.age >= slot.lasts) {
				slots[i] = undefined
				gusts.fill(0, o, o + 8)
				continue
			}
			const k = slot.age / slot.lasts
			gusts[o] = slot.x
			gusts[o + 1] = slot.z
			if (slot.way) {
				// a push one way: up at once, dying down over its second half
				const rise = Math.min(1, slot.age / Math.min(0.15, slot.lasts * 0.12))
				const fall = 1 - smoothstep(0.4, 1, k)
				gusts[o + 2] = slot.radius
				gusts[o + 3] = slot.strength * rise * fall
				gusts[o + 4] = slot.way.x
				gusts[o + 5] = slot.way.z
				gusts[o + 6] = 0
				gusts[o + 7] = 1
			} else {
				// a ring: its front spreads out fast and slows, dying down as it goes
				gusts[o + 2] = slot.radius * (0.1 + 0.9 * (1 - (1 - k) * (1 - k)))
				gusts[o + 3] = slot.strength * (1 - k) * Math.sqrt(1 - k)
				gusts[o + 4] = 0
				gusts[o + 5] = 0
				gusts[o + 6] = Math.max(1.2, slot.radius * 0.3)
				gusts[o + 7] = 0
			}
		}
	}

	private update(): void {
		const { wind } = this
		if (!wind) {
			this.current = { x: 0.8, z: 0.6, strength: 0, blowing: false }
			return
		}
		const gusts = Math.min(Math.max(wind.gusts ?? GUSTS, 0), 1)
		const t = this.time
		// a gust is stronger, and turns the wind a little
		const strength = wind.strength * (1 - gusts * 0.5 + gusts * 0.8 * swell(t, 1.3))
		const turn = gusts * 18 * (swell(t * 0.6, 4.1) - 0.5)
		const { x, z } = windDirection(wind.around + turn)
		this.current = { x, z, strength: Math.max(0, strength), blowing: true }
	}
}
