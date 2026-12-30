/**
 * The Black Furnace heats up on a clock, and the mountain says how far it is: the snow melts down the slope in a line, from the kiln to the camp,
 * the sky goes from rose to furnace, the smoke thickens, the ground shakes. A vent broken turns the clock back, and the line with it.
 * All of it goes by one number, `heatOf`, so nothing has to be undone
 */
import { cameraFor, type MapEnvironment, type Mission, terrainPatch, type World } from '@v12-engine/engine'
import { hashOf, noise } from '../../../look/noise'
import { PLAYER } from '../../../ids'
import { addTime, away, byDifficulty, countdown, stopCountdown, timeLeft } from '../../lib/index'
import type { LandTile } from '../../tiles'
import { spot } from './places'

const CLOCK = 'blackfurnace'
/** Seconds until it opens, and what a broken vent is worth */
export const BURNS = { easy: 1800, normal: 1260, hard: 1020 }
const VENT = { easy: 120, normal: 90, hard: 75 }

/** The line goes down in so many steps; how many pieces of ground change at once, and how large each is */
const STEPS = 36
const PIECES = 3
const PIECE = 8
/** How far from the kiln it gets, in cells, and how long half-melted snow lies behind it, as a part of that */
const REACH = 172
const SLUSH = 0.06
/** Nearer than this the bare ground is the kiln's own */
const SCORCHED = 58

const FIRST_LETTER = 48
const COLD = new Set<LandTile>(['snow', 'troddenSnow', 'snowPatches'])

interface Heating {
	whole: number
	/** The step the ground shows, and the next of its pieces to look at */
	step: number
	next: number
	/** Which look of the sky is up */
	look: number
	/** Once the kiln is held: how hot it stays */
	held?: number
	/** The sky as the mission began, and the ground's tiles, a letter to a cell: what the cold brings back */
	first?: MapEnvironment
	ground: string
}

interface Slope {
	/** When each cell of snow melts, 0 at the kiln to 1; over 2 where there is none */
	order: Float32Array
	/** What each was, and what it is once the snow is gone */
	was: Uint8Array
	bare: Uint8Array
}
/** Reckoned from the ground as it was alone, so a loaded game finds the same */
const slopes = new WeakMap<World, Slope>()

function slopeOf(world: World, ground: string): Slope {
	const known = slopes.get(world)
	if (known) return known
	const { width, depth } = world.terrain
	const tiles = Uint8Array.from(ground, (letter) => letter.charCodeAt(0) - FIRST_LETTER)
	const index = (tile: LandTile) => world.registry.tile(tile)
	const cold = new Set([...COLD].map(index))
	const [ash, cinder, basalt, scree, path] = (['ash', 'cinder', 'warmBasalt', 'scree', 'path'] as const).map(index)
	const tongues = noise(71, 13)
	const spots = noise(72, 5)
	const kiln = spot(world, 'kilnMouth')
	const slope: Slope = { order: new Float32Array(tiles.length).fill(9), was: tiles, bare: Uint8Array.from(tiles) }
	for (let cell = 0; cell < width * depth; cell++) {
		if (!cold.has(tiles[cell])) continue
		const [x, z] = [(cell % width) + 0.5, Math.floor(cell / width) + 0.5]
		const far = away({ x, z }, kiln)
		// (it runs ahead in tongues, down the hollows)
		slope.order[cell] = far / REACH + (tongues(x, z) - 0.5) * 0.16 + (hashOf(x, z, 5) - 0.5) * 0.02
		const mix = spots(x, z)
		slope.bare[cell] = far < SCORCHED ? (mix > 0.62 ? basalt : mix > 0.4 ? cinder : ash) : mix > 0.6 ? ash : mix > 0.4 ? scree : path
	}
	slopes.set(world, slope)
	return slope
}

const mix = (from: number, to: number, share: number) => from + (to - from) * share
type Rgb = [number, number, number]
const tinted = (from: Rgb, to: Rgb, share: number) => from.map((each, i) => mix(each, to[i], share)) as Rgb

export function theHeat(mission: Mission) {
	const heating = mission.component<Heating>({ id: 'heating', default: () => ({ whole: 0, step: 0, next: 0, look: 0, ground: '' }) })
	const change = (world: World, what: Partial<Heating>) => world.setState(heating, { ...world.state(heating), ...what })

	/** 0 as it was lit, 1 as it opens */
	function heatOf(world: World): number {
		const { whole, held } = world.state(heating)
		if (held !== undefined) return held
		const left = timeLeft(world, CLOCK)
		return whole && left !== undefined ? Math.min(1, Math.max(0, 1 - left / whole)) : 0
	}

	/** One piece of the ground as the heat has it. Whether anything of it changed */
	function melt(world: World, piece: number, front: number): boolean {
		const { width, depth } = world.terrain
		const across = Math.ceil(width / PIECE)
		const [x0, z0] = [(piece % across) * PIECE, Math.floor(piece / across) * PIECE]
		const { order, was, bare } = slopeOf(world, world.state(heating).ground)
		const slush = world.registry.tile('snowPatches')
		const patch = terrainPatch(world.terrain, { x: x0, z: z0, width: Math.min(PIECE, width - x0), depth: Math.min(PIECE, depth - z0) })
		let changed = false
		for (let i = 0; i < patch.tiles.length; i++) {
			const cell = (z0 + Math.floor(i / patch.width)) * width + x0 + (i % patch.width)
			if (order[cell] > 8) continue
			const tile = front > order[cell] + SLUSH ? bare[cell] : front > order[cell] ? slush : was[cell]
			if (patch.tiles[i] === tile || patch.water[i]) continue
			patch.tiles[i] = tile
			changed = true
		}
		if (!changed) return false
		delete patch.cells
		world.reshapeGround(patch)
		return true
	}

	/** The sky, the light, the smoke and the kiln's glow, for a heat */
	function show(world: World, heat: number, over: number): void {
		const { first } = world.state(heating)
		if (!first?.light || !first.horizon) return
		const { light, horizon, fog } = first
		const red = heat * heat * 0.4 + heat * 0.6
		world.setEnvironment(
			{
				sky: tinted(first.sky as Rgb, [0.62, 0.36, 0.34], red),
				light: {
					...light,
					sunColor: tinted(light.sunColor as Rgb, [1, 0.5, 0.3], red),
					ambientColor: tinted(light.ambientColor as Rgb, [0.86, 0.6, 0.66], red)
				},
				...(fog && { fog: { ...fog, color: tinted(fog.color as Rgb, [0.64, 0.4, 0.38], red) } }),
				horizon: {
					...horizon,
					sky: {
						high: tinted([0.33, 0.35, 0.54], [0.34, 0.2, 0.28], red),
						low: tinted([0.82, 0.68, 0.66], [0.95, 0.42, 0.26], red),
						glow: [1, mix(0.55, 0.34, red), mix(0.32, 0.12, red)]
					}
				},
				// what falls is snow for a while yet, and then it is ash
				weather: {
					...first.weather,
					kind: 'snow',
					amount: mix(0.65, 0.9, heat),
					color: tinted([1, 1, 1], [0.34, 0.3, 0.32], Math.min(1, heat * 1.6))
				},
				lights: first.lights?.map((one) => (one.name === 'kilnglow' ? { ...one, intensity: mix(0.6, 1.3, heat), range: mix(26, 40, heat) } : one)),
				fx: first.fx?.map((one) => {
					if (one.name === 'kilnsmoke') return { ...one, params: { ...one.params, size: mix(3.5, 8, heat), rate: mix(3, 8, heat) } }
					return one.name === 'kilnsparks' ? { ...one, params: { ...one.params, rate: mix(14, 70, heat) } } : one
				})
			},
			{ over }
		)
	}

	const LOOKS = 9
	const creeps = mission.timer({
		id: 'melts',
		run(world) {
			const { step, next, look } = world.state(heating)
			const heat = heatOf(world)
			const wanted = Math.floor(heat * STEPS)
			const shown = Math.floor(heat * LOOKS)
			if (shown !== look) {
				show(world, heat, 12)
				change(world, { look: shown })
			}
			const pieces = Math.ceil(world.terrain.width / PIECE) * Math.ceil(world.terrain.depth / PIECE)
			if (next >= pieces) {
				if (wanted !== step) change(world, { step: wanted, next: 0 })
				return
			}
			let [piece, done] = [next, 0]
			for (; piece < pieces && done < PIECES; piece++) if (melt(world, piece, (step / STEPS) * 1.12)) done++
			change(world, { next: piece })
		}
	})

	const shakes = mission.timer({
		id: 'shakes',
		run(world) {
			const heat = heatOf(world)
			if (world.state(heating).held === undefined && heat > 0.08) {
				const kiln = spot(world, 'kilnMouth')
				cameraFor(world, PLAYER, { shake: { strength: 0.12 + heat * 0.5 } })
				world.fx('rubble-fall', { at: kiln, params: { size: 1 + heat * 2, sound: 'kiln-stirs' } })
			}
			world.timers.after(mix(55, 22, heat) + world.rng.range(0, 8), shakes)
		}
	})

	return {
		CLOCK,
		heatOf,
		/** Lit: the clock starts, and all that goes by it */
		light(world: World): void {
			const whole = byDifficulty(world, BURNS)
			const { first } = world.state(heating)
			const ground = String.fromCharCode(...Array.from(world.terrain.tiles, (tile) => tile + FIRST_LETTER))
			world.setState(heating, { whole, step: 0, next: 1e6, look: 0, first: first ?? structuredClone(world.map.environment), ground })
			countdown(world, { id: CLOCK, seconds: whole, label: 'coldmountain.clock' })
			world.timers.every(0.5, creeps, {})
			world.timers.after(30, shakes)
		},
		/** A vent less to breathe through. Gives the seconds it is worth */
		choke(world: World): number {
			const more = byDifficulty(world, VENT)
			addTime(world, CLOCK, Math.min(more, world.state(heating).whole - (timeLeft(world, CLOCK) ?? 0)))
			return more
		},
		/** It is out: the snow lies where it lay, and the sky is as it was */
		cools(world: World): void {
			const { width, depth } = world.terrain
			const { was, order } = slopeOf(world, world.state(heating).ground)
			const patch = terrainPatch(world.terrain, { x: 0, z: 0, width, depth })
			for (let cell = 0; cell < was.length; cell++) if (order[cell] < 9 && !patch.water[cell]) patch.tiles[cell] = was[cell]
			delete patch.cells
			world.reshapeGround(patch)
			change(world, { held: 0, step: 0, next: 1e6 })
			show(world, 0, 0)
		},
		/** Somebody holds its door shut: it gets no hotter */
		hold(world: World): void {
			change(world, { held: heatOf(world) })
			stopCountdown(world, CLOCK)
		},
		/** The sky the mission began with, for what changes it further */
		skyOf: (world: World): MapEnvironment => world.state(heating).first ?? world.map.environment ?? {}
	}
}
export type Heat = ReturnType<typeof theHeat>
