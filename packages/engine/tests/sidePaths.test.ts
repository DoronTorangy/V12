/**
 * Paths that know only what a side has seen (determinism plan F2, `Rules.paths: 'seen'`): a unit sent across the
 * dark past an enemy building plans its route through where the building is, until its side sees it, and then around
 * it; it never walks through it; what the side knows is kept in a save and the game goes on from one the same
 */
import { describe, expect, it } from 'vitest'
import { type Entity, type Rules, loadWorld, saveWorld, sideKnowledge, type UnitTypeDef, type Vec2, type World, moving } from '@v12-engine/engine'
import { checkDeterminism, order, run, testWorld } from '@v12-engine/engine/testing'

const scout: UnitTypeDef = { id: 'scout', name: 'Scout', kind: 'unit', radius: 0.4, stats: { health: 100, moveSpeed: 5 }, sight: 8 }
const wall: UnitTypeDef = {
	id: 'wall',
	name: 'Wall',
	kind: 'building',
	radius: 2,
	footprint: { w: 4, d: 12 },
	stats: { health: 1000 },
	sight: 1
}
const seen: Rules = { id: 'seen', name: 'Seen', units: [scout, wall], paths: 'seen' }
const all: Rules = { ...seen, id: 'all', paths: undefined }

/** An order, and the tick it is taken at: an order is applied as the next tick begins */
function send(world: World, unit: Entity, point: Vec2): void {
	order(world, [unit], { type: 'move', point })
	world.step()
}

const FROM = { x: 6, z: 24 }
const TO = { x: 42, z: 24 }

/** A scout of the player's in the west, an enemy wall across the middle, out of its sight */
async function across(game: Rules): Promise<{ world: World; scout: Entity; wall: Entity }> {
	const world = await testWorld(game)
	const placed = world.spawn('wall', 2, { x: 24, z: 24 })
	const walker = world.spawn('scout', 1, FROM)
	// a tick for the fog and what each side knows of its own
	world.step()
	send(world, walker, TO)
	return { world, scout: walker, wall: placed }
}

/** Whether a segment crosses a rectangle (sampled finely: a route's legs are short) */
function crosses(a: Vec2, b: Vec2, rect: { x: number; z: number; hw: number; hd: number }): boolean {
	for (let t = 0; t <= 1; t += 0.01) {
		const x = a.x + (b.x - a.x) * t
		const z = a.z + (b.z - a.z) * t
		if (Math.abs(x - rect.x) < rect.hw && Math.abs(z - rect.z) < rect.hd) return true
	}
	return false
}
const routeCrosses = (route: Vec2[] | undefined, rect: { x: number; z: number; hw: number; hd: number }) =>
	!!route && route.some((corner, i) => i > 0 && crosses(route[i - 1], corner, rect))

describe('paths that know only what a side has seen', () => {
	it('plan through a building the side has not seen, around it once it has, and never walk through it', async () => {
		const { world, scout: walker, wall: placed } = await across(seen)
		const team = world.player(1).team
		expect(world.sidePaths!.knows(team, placed.id)).toBe(false)
		// planned in the dark: straight through where the wall is
		expect(routeCrosses(walker.get(moving)!.route, placed.rect)).toBe(true)
		let inside = false
		run(world, 20, () => {
			if (Math.abs(walker.pos.x - placed.rect.x) < placed.rect.hw - 0.1 && Math.abs(walker.pos.z - placed.rect.z) < placed.rect.hd - 0.1)
				inside = true
			return walker.get(moving)!.status !== 'moving'
		})
		expect(inside).toBe(false)
		expect(world.sidePaths!.knows(team, placed.id)).toBe(true)
		expect(walker.get(moving)!.status).toBe('arrived')
		// what it knows now, it plans around
		send(world, walker, FROM)
		expect(routeCrosses(walker.get(moving)!.route, placed.rect)).toBe(false)
		world.dispose()
	})

	it('knows its own buildings at once, and plans around them', async () => {
		const world = await testWorld(seen)
		const own = world.spawn('wall', 1, { x: 24, z: 24 })
		const walker = world.spawn('scout', 1, FROM)
		world.step()
		expect(world.sidePaths!.knows(1, own.id)).toBe(true)
		expect(world.sidePaths!.knows(2, own.id)).toBe(false)
		send(world, walker, TO)
		expect(routeCrosses(walker.get(moving)!.route, own.rect)).toBe(false)
		world.dispose()
	})

	it('forgets a building that fell out of sight only once its place is seen again', async () => {
		const { world, scout: walker, wall: placed } = await across(seen)
		run(world, 20, () => walker.get(moving)!.status !== 'moving')
		expect(world.sidePaths!.knows(1, placed.id)).toBe(true)
		// back west, out of sight of the wall; it falls there, unseen
		send(world, walker, FROM)
		run(world, 20, () => walker.get(moving)!.status !== 'moving')
		world.kill(placed)
		run(world, 2)
		expect(world.sidePaths!.knows(1, placed.id)).toBe(true)
		// and is forgotten once the scout sees where it stood
		send(world, walker, { x: 18, z: 24 })
		run(world, 20, () => !world.sidePaths!.knows(1, placed.id))
		expect(world.sidePaths!.knows(1, placed.id)).toBe(false)
		world.dispose()
	})

	it('keeps what each side knows in a save, and goes on from one the same', async () => {
		const { world, scout: walker, wall: placed } = await across(seen)
		run(world, 20, () => world.sidePaths!.knows(1, placed.id))
		const loaded = await loadWorld(saveWorld(world), { rules: seen })
		expect(loaded.state(sideKnowledge)[1].map(([id]) => id)).toContain(placed.id)
		expect(loaded.sidePaths!.knows(1, placed.id)).toBe(true)
		expect(loaded.sidePaths!.knows(2, placed.id)).toBe(true)
		loaded.dispose()
		world.dispose()
		void walker
		const report = await checkDeterminism(async () => (await across(seen)).world, { ticks: 600, every: 10, from: 120, rules: seen })
		expect(report).toEqual({ twice: null, fromSave: null })
	})

	it('is not there where the game does not ask for it: routes know everything, as the ground does', async () => {
		const { world, scout: walker } = await across(all)
		expect(world.sidePaths).toBeUndefined()
		expect(walker.get(moving)!.route).toBeUndefined()
		world.dispose()
	})
})
