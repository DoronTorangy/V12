/**
 * Large units get a navmesh of their own by default (GF4, `GameNavigationOptions.radii`): a game that names no sizes
 * has its ground units' radii in groups (up to 0.5, up to 0.75, over) and a navigation for each group it has a unit
 * type in, cut for the group's largest radius; `false` is the one navigation cut for 0.5, a list stays a list
 */
import { describe, expect, it } from 'vitest'
import { createWorld, type Rules, type Navigation, type UnitTypeDef, type World } from '@v12-engine/engine'
import { autoNavigationSizes } from '../src/game'
import { SizedNavigation } from '../src/navigation/sized'
import { fixtureGame, flatTerrain, order, TEST_PLAYERS } from '@v12-engine/engine/testing'

const NEUTRAL = 0
const PLAYER = 1

/** The fixture with a footman (0.45), a knight (0.6) and an ogre (0.75), and a gryphon that flies at 1.2 */
function meleeLike(navigation?: Rules['navigation']): Rules {
	const fixture = fixtureGame()
	const soldier = fixture.units.find((def) => def.id === 'soldier')!
	const unit = (id: string, radius: number, more: Partial<UnitTypeDef> = {}): UnitTypeDef => ({ ...soldier, id, radius, ...more })
	return {
		...fixture,
		units: [
			...fixture.units.filter((def) => def.id !== 'soldier'),
			unit('footman', 0.45),
			unit('knight', 0.6),
			unit('ogre', 0.75),
			unit('gryphon', 1.2, { flying: true })
		],
		navigation
	}
}

const worldOf = (navigation?: Rules['navigation']): Promise<World> =>
	createWorld({ terrain: flatTerrain(80), rules: meleeLike(navigation), seed: 7, players: TEST_PLAYERS.map((player) => ({ ...player })) })

const sizesOf = (world: World): { radius: number; upTo?: number }[] | undefined =>
	ground(world) instanceof SizedNavigation ? (ground(world) as SizedNavigation).sizes.map(({ radius, upTo }) => ({ radius, upTo })) : undefined

/** The ground's navigation: the one the world's is, or the ground part of a stack with the air's on it */
const ground = (world: World): Navigation => (world.nav as unknown as { ground: Navigation }).ground

describe('radii: auto', () => {
	it('puts melee-like radii (0.45, 0.6, 0.75) in two groups, cut for 0.5 and 0.75, and leaves what flies out', async () => {
		const world = await worldOf()
		expect(sizesOf(world)).toEqual([
			{ radius: 0.5, upTo: 0.5 },
			{ radius: 0.75, upTo: 0.75 }
		])
		const nav = ground(world) as SizedNavigation
		expect([0.3, 0.45, 0.5, 0.6, 0.75].map((radius) => nav.sizeFor(radius))).toEqual([0, 0, 0, 1, 1])
		world.dispose()
	})

	it('makes a group only where a unit type falls in it, and one navigation where all are of one', async () => {
		const world = await worldOf()
		const sizes = autoNavigationSizes(world.registry)
		expect(sizes.map((size) => size.radius)).toEqual([0.5, 0.75])
		world.dispose()
		const big = meleeLike()
		const grown = { ...big, units: [...big.units, { ...big.units.find((def) => def.id === 'ogre')!, id: 'titan', radius: 1.4 }] }
		const three = await createWorld({ terrain: flatTerrain(80), rules: grown, seed: 7, players: TEST_PLAYERS.map((player) => ({ ...player })) })
		expect(sizesOf(three)?.map((size) => size.radius)).toEqual([0.5, 0.75, 1.4])
		three.dispose()
		const none = await worldOf({ radii: 'auto' })
		expect(ground(none)).toBeInstanceOf(SizedNavigation)
		none.dispose()
	})

	it('is the one navigation of 0.5 for false, and a list stays a list', async () => {
		const off = await worldOf({ radii: false })
		expect(ground(off)).not.toBeInstanceOf(SizedNavigation)
		off.dispose()
		const listed = await worldOf({ radii: [0.5, 0.7, 1] })
		expect(sizesOf(listed)).toEqual([{ radius: 0.5 }, { radius: 0.7 }, { radius: 1 }].map((size) => ({ ...size, upTo: undefined })))
		listed.dispose()
	})
})

/** A line of trees at x 40 from z 10 to 70, but for a gap of two cells from z 40 to 42 */
function treeLine(world: World): { x: number; z: number }[] {
	const trees: { x: number; z: number }[] = []
	for (let z = 10; z < 70; z++)
		if (z < 40 || z >= 42) {
			world.spawn('tree', NEUTRAL, { x: 40.5, z: z + 0.5 })
			trees.push({ x: 40.5, z: z + 0.5 })
		}
	return trees
}

/** An ogre through the gap, coming slantwise: how far its centre went into a tree's cell, and the least room between it and a tree's edge */
async function ogreThrough(navigation: Rules['navigation']): Promise<{ inside: number; room: number; arrived: boolean }> {
	const world = await worldOf(navigation)
	const trees = treeLine(world)
	const ogre = world.spawn('ogre', PLAYER, { x: 30, z: 30 })
	world.step()
	order(world, [ogre], { type: 'move', point: { x: 52, z: 52 } })
	let inside = -Infinity
	let room = Infinity
	for (let tick = 0; tick < 25 * world.tickRate; tick++) {
		world.step()
		const { x, z } = ogre.pos
		for (const each of trees) {
			if (Math.abs(each.x - x) > 3 || Math.abs(each.z - z) > 3) continue
			const dx = Math.max(Math.abs(x - each.x) - 0.5, 0)
			const dz = Math.max(Math.abs(z - each.z) - 0.5, 0)
			room = Math.min(room, Math.hypot(dx, dz))
			inside = Math.max(inside, Math.min(x - (each.x - 0.5), each.x + 0.5 - x, z - (each.z - 0.5), each.z + 0.5 - z))
		}
	}
	const arrived = Math.hypot(ogre.pos.x - 52, ogre.pos.z - 52) < 3
	world.dispose()
	return { inside: Math.max(inside, 0), room, arrived }
}

describe('an ogre between two trees', () => {
	it('goes down the middle of the gap on its own navigation, where on the single one it grazed the trees', async () => {
		const own = await ogreThrough(undefined)
		const single = await ogreThrough({ radii: false })
		process.stdout.write(`ogre through a two-cell gap: own mesh room ${own.room.toFixed(3)}, single mesh room ${single.room.toFixed(3)}\n`)
		expect(own.arrived).toBe(true)
		expect(own.inside).toBe(0)
		// the middle of the gap, a whole radius (0.75) and more from both sides
		expect(own.room).toBeGreaterThan(0.9)
		expect(single.arrived).toBe(true)
		expect(single.inside).toBe(0)
		// on the single one it hugs a corner with its edge on it (0.75 and a hair), where it was cut for 0.5
		expect(single.room).toBeLessThan(0.8)
	})
})
