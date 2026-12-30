import type { Terrain } from '@v12-engine/engine'
import { expect, it } from 'vitest'
import { behindBank, openWay, wayStops } from '../../src/game/lib/openWay'
import { PLAYER } from '../../src/ids'
import { play, worldOf } from './world'

const known = (world: Awaited<ReturnType<typeof worldOf>>, x: number, z: number) => world.fog.isExplored(world.player(PLAYER).team, x + 0.5, z + 0.5)

it('opens the first stretch of a path, and nothing beside it nor beyond: known, and out of sight soon after', async () => {
	const world = await worldOf()
	openWay(world, 'road', 6, { long: 20 })
	expect(world.reveals.every(({ quiet }) => quiet)).toBe(true)
	play(world, 0.5)
	for (let x = 4; x < 24; x++) for (let z = 30; z < 34; z++) expect(known(world, x, z), `${x} ${z}`).toBe(true)
	for (let x = 4; x < 24; x++) for (const z of [27, 36]) expect(known(world, x, z), `${x} ${z}`).toBe(false)
	expect(known(world, 30, 32)).toBe(false)
	expect(world.fog.isVisible(world.player(PLAYER).team, 10, 32)).toBe(false)
	expect(world.reveals).toHaveLength(0)
})

it('starts at the end nearer to a place, a name or a point of the map, and stays in sight as long as asked', async () => {
	const world = await worldOf()
	openWay(world, 'road', 6, { from: 'refuge', long: 20, seconds: 3 })
	play(world, 0.5)
	expect(known(world, 50, 32)).toBe(true)
	expect(known(world, 20, 32)).toBe(false)
	expect(world.fog.isVisible(world.player(PLAYER).team, 50, 32)).toBe(true)
	play(world, 3)
	expect(world.fog.isVisible(world.player(PLAYER).team, 50, 32)).toBe(false)
})

it('goes on from the middle of a way to its farther end, round its bends', () => {
	const bent = [
		{ x: 0, z: 0 },
		{ x: 10, z: 0 },
		{ x: 10, z: 30 }
	]
	const stops = wayStops(bent, { from: { x: 11, z: 1 } })
	expect(stops[0]).toEqual({ x: 10, z: 0 })
	expect(stops.at(-1)).toEqual({ x: 10, z: 30 })
	for (let i = 1; i < stops.length; i++) expect(Math.hypot(stops[i].x - stops[i - 1].x, stops[i].z - stops[i - 1].z)).toBeLessThanOrEqual(1.5)
	expect(wayStops(bent, { long: 12 }).every(({ z }) => z <= 2)).toBe(true)
	expect(wayStops([])).toEqual([])
})

it('opens a raised road as far as its bank hides the land behind it, and a level one no farther', () => {
	// a road 4 high, its middle at z 60 and its upper edge at 66, where the land falls to 1
	const land = (high: number, foot: number) => ({ depth: 100, heightAt: (_: number, z: number) => (z < 67 ? high : foot) }) as Terrain
	expect(behindBank(land(4, 1), { x: 10, z: 60 }, 6)).toBe(4)
	expect(behindBank(land(4, 4), { x: 10, z: 60 }, 6)).toBe(0)
	// and a cliff's foot is not laid open
	expect(behindBank(land(30, 0), { x: 10, z: 60 }, 6)).toBe(5)
})
