/**
 * The weather, which is Torrun's: it follows how many stones the Windhollow have had at once. With the second the clouds close up, with
 * the third it is dark and thunders, and with the fourth it breaks. From then on it strikes, every few seconds, at whoever stands
 * on the wrong side of a stone
 */
import { applyBuff, type MapEnvironment, type Mission, type World } from '@v12-engine/engine'
import { ENEMY, PLAYER, RIVAL } from '../../../ids'
import { byDifficulty, isSomeone, placeOf, stonesOf } from '../../lib/index'

/** How far from a held stone the lightning looks for somebody, and how hard it falls */
const REACH = 16
const BOLT = { easy: 150, normal: 120, hard: 90 }
const EVERY = { least: 3.5, most: 7 }

/** The sky by its three steps, over the noon the map begins with (`look/environments.ts`). Hardly blue in the shade: pale ash would turn violet */
const WEATHER: Partial<MapEnvironment>[] = [
	{
		light: {
			ambient: 1,
			ambientColor: [0.83, 0.83, 0.89],
			ground: [0.55, 0.49, 0.38],
			sun: 1.2,
			sunColor: [1, 0.88, 0.66],
			sunAround: 215,
			sunUp: 50
		},
		wind: { around: 90, strength: 1, gusts: 0.85 },
		cloudLayer: { height: 46, scale: 40, cover: 0.58, opacity: 0, shadows: 0.42 },
		horizon: {
			sky: { high: [0.2, 0.36, 0.62], low: [0.72, 0.76, 0.8], glow: [1, 0.88, 0.62] },
			clouds: { cover: 0.72, lit: [0.98, 0.93, 0.84], shade: [0.42, 0.47, 0.62] },
			land: 'grassland'
		}
	},
	{
		sky: [0.36, 0.42, 0.54],
		// a slot of low yellow light under a slate lid: grass that glows before a storm
		light: {
			ambient: 0.95,
			ambientColor: [0.79, 0.78, 0.84],
			ground: [0.52, 0.46, 0.34],
			sun: 1.05,
			sunColor: [1, 0.8, 0.46],
			sunAround: 215,
			sunUp: 40
		},
		fog: { color: [0.62, 0.66, 0.74], start: 30, end: 760 },
		wind: { around: 90, strength: 1.2, gusts: 1 },
		cloudLayer: { height: 44, scale: 38, cover: 0.7, opacity: 0, shadows: 0.48 },
		horizon: {
			sky: { high: [0.2, 0.26, 0.42], low: [0.68, 0.64, 0.56], glow: [1, 0.78, 0.44] },
			clouds: { cover: 0.88, lit: [0.8, 0.74, 0.68], shade: [0.26, 0.29, 0.42] },
			land: 'grassland'
		}
	},
	{
		sky: [0.3, 0.36, 0.48],
		light: {
			ambient: 1,
			ambientColor: [0.76, 0.78, 0.87],
			ground: [0.46, 0.44, 0.4],
			sun: 0.8,
			sunColor: [0.86, 0.86, 0.96],
			sunAround: 215,
			sunUp: 46
		},
		fog: { color: [0.54, 0.6, 0.7], start: 26, end: 520 },
		wind: { around: 90, strength: 1.4, gusts: 1 },
		cloudLayer: { height: 44, scale: 38, cover: 0.82, opacity: 0, shadows: 0.36 },
		weather: { kind: 'rain', amount: 0.6 },
		horizon: {
			sky: { high: [0.18, 0.23, 0.36], low: [0.52, 0.56, 0.64], glow: [0.8, 0.82, 0.9] },
			clouds: { cover: 0.95, lit: [0.62, 0.66, 0.76], shade: [0.22, 0.25, 0.36] },
			land: 'grassland'
		}
	}
]

export function theStorm(mission: Mission) {
	const stage = mission.component<number>({ id: 'storm', default: () => 0 })

	const strike = mission.timer({
		id: 'strike',
		run(world) {
			const foes = stonesOf(world, PLAYER).flatMap((stone) =>
				world.query({ near: placeOf(world, stone), radius: REACH, owner: [ENEMY, RIVAL], kinds: ['unit'], where: isSomeone })
			)
			const target = foes.length ? foes[world.rng.int(0, foes.length - 1)] : undefined
			if (target) {
				world.fx('skybreak', { at: { x: target.pos.x, z: target.pos.z }, overFog: true })
				world.damage(target, byDifficulty(world, BOLT), undefined, { damageType: 'magic' })
				applyBuff(world, target, 'tossed')
			}
			world.timers.after(world.rng.range(EVERY.least, EVERY.most), strike)
		}
	})

	/** Never back: a storm that has come up stays up */
	function to(world: World, next: number, over: number): void {
		if (world.state(stage) >= next) return
		world.setState(stage, next)
		world.setEnvironment(WEATHER[next - 1], { over })
	}
	return {
		gathers: (world: World, most: number) => {
			if (most >= 2) to(world, 1, 40)
			if (most >= 3) to(world, 2, 30)
		},
		breaks(world: World): void {
			to(world, 3, 6)
			world.timers.after(4, strike)
		}
	}
}
