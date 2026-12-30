/**
 * The sea behind them. It keeps a distance that can be felt: it comes on fast while they are far ahead and slowly once it is at their heels,
 * so that whoever fights is pressed and whoever dawdles gets wet feet. On easy it waits for the last of them, on hard it does not.
 *
 * It does not take the bar to the bell before there was time to go there (`holdsAt`), the bell holds it still for a while (`hush`), and over the
 * salt pans it runs (`race`)
 */
import type { Entity, Mission, World } from '@v12-engine/engine'
import { ALLY, PLAYER } from '../../../ids'
import { byDifficulty, raiseTide, setTideSpeed, tideAt, tideBehind } from '../../lib/index'
import { isIn, orsenOf, patienceOf, TIDE } from './places'

interface Sea {
	/** Over the salt pans it is as fast as they are */
	racing: boolean
	/** The tick until which it stands still */
	still: number
	/** It comes no farther than this along its path until told to: the way to the bell is kept open for a while */
	holds?: number
}

/** Cells a second along the road, by how many cells behind them it is: the first that fits */
const PACE: [over: number, speed: number][] = [
	[30, 1.6],
	[12, 0.55],
	[-Infinity, 0.25]
]
const RACE: [over: number, speed: number][] = [
	[24, 3.6],
	[9, 2.5],
	[-Infinity, 1.7]
]
/** How far along its path it is as the mission begins: out of sight behind the camp */
const FROM = 24
/** How far short of a way it holds */
const SHORT = 4
/** Wide enough for all the sea there is to see */
const WIDTH = 170

/** How far it is behind the last of them who must not drown */
export function gapOf(world: World): number {
	const gaps = [orsenOf(world), patienceOf(world)].flatMap((one) => (one?.alive ? [tideBehind(world, one.pos) ?? Infinity] : []))
	return Math.min(...gaps)
}

/** What a second in it costs, as a part of all their health, and how far behind its edge that begins */
const CHILL = { easy: 0.01, normal: 0.03, hard: 0.05 }
const WAIST_DEEP = 5

/** Whether somebody stands in what the sea has taken */
export const inTheSea = (world: World, { pos }: Entity): boolean =>
	(tideBehind(world, pos) ?? 0) < -WAIST_DEEP && world.terrain.water[Math.floor(pos.z) * world.terrain.width + Math.floor(pos.x)] > 0

export function theSea(mission: Mission) {
	const sea = mission.component<Sea>({ id: 'sea', default: () => ({ racing: false, still: 0 }) })

	function speedOf(world: World): number {
		const { racing, still, holds = Infinity } = world.state(sea)
		const gap = gapOf(world)
		// (whoever is out at the bell has one way back, and it is kept open)
		if (world.tick < still || tideAt(world)! >= holds || isIn(world, orsenOf(world), 'skerry')) return 0
		if (gap < byDifficulty(world, { easy: 8, normal: -4, hard: -Infinity })) return 0
		return (racing ? RACE : PACE).find(([over]) => gap > over)![1]
	}

	/** Those the sea has caught up with wade before it, and it takes their strength: who does not get out of it goes under. (The one who lives in it is at home) */
	function chill(world: World): void {
		const part = byDifficulty(world, CHILL)
		for (const one of [...world.find({ owner: PLAYER }), ...world.find({ owner: ALLY })])
			if (one.alive && one.def.id !== 'clawtide' && inTheSea(world, one))
				world.damage(one, one.maxHealth * part, undefined, { damageType: 'true', tags: ['drowning'] })
	}

	const breath = mission.timer({
		id: 'sea',
		run(world) {
			setTideSpeed(world, speedOf(world))
			chill(world)
		}
	})

	const change = (world: World, to: Partial<Sea>) => world.setState(sea, { ...world.state(sea), ...to })

	return {
		rise(world: World): void {
			raiseTide(world, { path: 'tide', width: WIDTH, surface: TIDE, speed: 0, from: FROM })
			world.timers.every(1, breath, {})
		},
		race: (world: World, racing: boolean) => change(world, { racing }),
		hush: (world: World, seconds: number) => change(world, { still: world.tick + seconds * world.tickRate }),
		/** Stops short of a way of the map, for as long as it is told to */
		holdsAt(world: World, way: string | undefined): void {
			const alongs = way && world.map.path(way).points.map((point) => world.map.path('tide').nearest(point).along)
			change(world, { holds: alongs ? Math.min(...alongs) - SHORT : undefined })
		}
	}
}
export type Tides = ReturnType<typeof theSea>
