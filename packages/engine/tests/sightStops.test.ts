/**
 * What stops a look (`FogSettings.sightStops`): a path through a wood lit as a path, its edges with it; a tree on its own hiding nothing;
 * who sees is seen; and nothing of it in a game that does not say so
 */
import { describe, expect, it } from 'vitest'
import {
	createMap,
	createWorldFromMap,
	defineCellLayer,
	type FogSettings,
	loadWorld,
	MAP_NEUTRAL,
	Rng,
	type Rules,
	saveWorld,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { run } from '@v12-engine/engine/testing'
import { SightStops } from '../src/sightStops'

const unit = (id: string, more: Partial<UnitTypeDef> = {}): UnitTypeDef => ({
	id,
	name: id,
	kind: 'unit',
	radius: 0.4,
	stats: { health: 100, moveSpeed: 5 },
	sight: 14,
	...more
})
const tree: UnitTypeDef = {
	id: 'tree',
	name: 'Tree',
	kind: 'resource',
	radius: 0.5,
	footprint: { w: 1, d: 1 },
	stats: { health: 50 },
	sight: 0,
	fellable: true
}

const archer = unit('archer', {
	stats: { health: 100, moveSpeed: 5, attackDamage: 5, attackSpeed: 1, attackRange: 12 },
	attacks: [{ damagePoint: 0.1, acquisitionRange: 12 }]
})

const rulesOf = (fog?: Partial<FogSettings>): Rules => ({
	id: 'wood',
	name: 'Wood',
	units: [unit('scout'), unit('crow', { flying: true }), archer, tree],
	cellLayers: [defineCellLayer({ id: 'tall', name: 'Tall', color: [0, 0, 0] })],
	...(fog && { settings: { fog } })
})

/** A path along z 20 to 23 between two woods, a tree every second cell, and a clearing behind the northern one from z 32 on */
async function woodOf(
	fog?: Partial<FogSettings>,
	more: (map: ReturnType<typeof createMap>) => void = () => {},
	rules: Partial<Rules> = {}
): Promise<World> {
	const map = createMap({ name: 'Wood', width: 64, depth: 48, players: 2, game: 'wood' })
	map.players[0].team = 1
	map.players[1].team = 2
	let id = 1
	const plant = (x: number, z: number) =>
		map.objects.push({ id: id++, type: 'tree', owner: MAP_NEUTRAL, x: x + 0.5, z: z + 0.5, facing: 0, scale: 1 })
	for (let x = 0; x < 64; x += 2) {
		for (let z = 24; z < 32; z += 2) plant(x, z)
		for (let z = 12; z < 20; z += 2) plant(x, z + 1)
	}
	more(map)
	return createWorldFromMap({ map, rules: { ...rulesOf(fog), ...rules }, seed: 1 })
}

const sees = (world: World, x: number, z: number, team = 1) => world.fog.isVisible(team, x + 0.5, z + 0.5)

describe('what stops a look', () => {
	it('is nothing in a game that does not say so', async () => {
		const world = await woodOf()
		world.spawn('scout', 1, { x: 30.5, z: 21.5 })
		run(world, 0.2)
		expect(world.fog.stops).toBeUndefined()
		expect(sees(world, 30, 33)).toBe(true)
	})

	it('is a wood: the path is lit as a path, its first trees with it, and what is behind stays dark', async () => {
		const world = await woodOf({ sightStops: 'trees' })
		world.spawn('scout', 1, { x: 30.5, z: 21.5 })
		run(world, 0.2)
		for (let x = 18; x <= 42; x++) for (let z = 20; z <= 23; z++) expect(sees(world, x, z), `${x} ${z}`).toBe(true)
		for (let x = 24; x <= 36; x += 2) expect(sees(world, x, 24), `the tree at ${x}`).toBe(true)
		for (let x = 20; x <= 40; x++) for (const z of [28, 30, 33]) expect(sees(world, x, z), `${x} ${z}`).toBe(false)
		// a tree at the edge is told as in sight, one deep in the wood is not
		const seen = [...world.sceneryInSight.get(1)!].map(({ pos }) => pos.z)
		expect(Math.max(...seen)).toBeLessThan(27)
	})

	it('is the same whether what one sees is worked out ahead of the fog’s updates or in them', async () => {
		const map = async (withoutSystems: string[]) => {
			const world = await woodOf({ sightStops: 'trees' }, undefined, { withoutSystems })
			const scouts = Array.from({ length: 12 }, (_, i) => world.spawn('scout', 1, { x: 6.5 + i, z: 20.5 + (i % 3) }))
			world.step()
			for (const [i, scout] of scouts.entries())
				world.issue({ type: 'order', player: 1, entities: [scout.id], order: { type: 'move', point: { x: 58 - i * 2, z: 20.5 + (i % 4) } } })
			return world
		}
		const [ahead, plain] = [await map([]), await map(['lookAhead'])]
		expect(ahead.systems.map(({ name }) => name)).toContain('lookAhead')
		expect(plain.systems.map(({ name }) => name)).not.toContain('lookAhead')
		for (let tick = 0; tick < 200; tick++) {
			ahead.step()
			plain.step()
			expect(ahead.fog.sightBits(1), `tick ${tick}`).toEqual(plain.fog.sightBits(1))
		}
	})

	it('is not in the way of who flies, of who stands higher, or of what is revealed', async () => {
		const world = await woodOf({ sightStops: 'trees' }, (map) => {
			for (let z = 20; z < 24; z++) for (let x = 8; x < 14; x++) map.levels[z * 64 + x] = 1
		})
		const crow = world.spawn('crow', 1, { x: 40.5, z: 21.5 })
		run(world, 0.2)
		expect(sees(world, 40, 33)).toBe(true)
		world.kill(crow)
		world.spawn('scout', 1, { x: 11, z: 22 })
		run(world, 0.3)
		expect(sees(world, 40, 33)).toBe(false)
		expect(sees(world, 11, 33)).toBe(true)
		world.reveal(1, { x: 50, z: 33 }, 4, 5)
		run(world, 0.3)
		expect(sees(world, 50, 33)).toBe(true)
	})

	it('is no tree on its own, nor two', async () => {
		const world = await woodOf({ sightStops: 'trees' })
		world.spawn('tree', MAP_NEUTRAL, { x: 30.5, z: 40.5 })
		world.spawn('tree', MAP_NEUTRAL, { x: 32.5, z: 40.5 })
		world.spawn('scout', 1, { x: 30.5, z: 37.5 })
		run(world, 0.2)
		for (let x = 28; x < 35; x++) expect(sees(world, x, 44)).toBe(true)
	})

	it('opens where the trees fall, and closes where they grow', async () => {
		const world = await woodOf({ sightStops: 'trees' })
		world.spawn('scout', 1, { x: 30.5, z: 21.5 })
		run(world, 0.2)
		expect(sees(world, 30, 32)).toBe(false)
		const gone = [...world.entities.values()].filter(({ def, pos }) => def.id === 'tree' && pos.z > 23 && Math.abs(pos.x - 30.5) < 5)
		for (const each of gone) world.kill(each)
		run(world, 0.3)
		expect(sees(world, 30, 32)).toBe(true)
		for (const { pos } of gone) world.spawn('tree', MAP_NEUTRAL, pos)
		run(world, 0.3)
		expect(sees(world, 30, 32)).toBe(false)
	})

	it('is scenery one cannot walk through with `blocked`, and the cells of a layer with `layer`', async () => {
		const wall = (map: ReturnType<typeof createMap>) => {
			for (let x = 20; x < 40; x++) (map.pathing ??= new Uint8Array(64 * 48))[40 * 64 + x] = 2
		}
		const lookNorth = async (fog: Partial<FogSettings>, set = false) => {
			const world = await woodOf(fog, wall)
			world.spawn('scout', 1, { x: 30.5, z: 37.5 })
			run(world, 0.2)
			if (set) world.setCells('tall', { kind: 'rect', x: 30, z: 42.5, width: 20, depth: 1 }, 1)
			run(world, 0.2)
			return [sees(world, 30, 40), sees(world, 30, 41), sees(world, 30, 44)]
		}
		expect(await lookNorth({ sightStops: 'trees' })).toEqual([true, true, true])
		expect(await lookNorth({ sightStops: 'blocked' })).toEqual([true, false, false])
		expect(await lookNorth({ sightStops: { layer: 'tall' } })).toEqual([true, true, true])
		expect(await lookNorth({ sightStops: { layer: 'tall' } }, true)).toEqual([true, true, false])
	})

	it('keeps an archer from what stands behind the wood, and lets them at what comes round it', async () => {
		const world = await woodOf({ sightStops: 'trees' })
		world.spawn('archer', 1, { x: 30.5, z: 23.5 })
		const enemy = world.spawn('scout', 2, { x: 30.5, z: 33.5 })
		run(world, 2)
		expect(enemy.health).toBe(100)
		world.place(enemy, { x: 36.5, z: 22 })
		run(world, 2)
		expect(enemy.health).toBeLessThan(100)
	})

	it('is the same after a load', async () => {
		const fog = { sightStops: 'trees' } as const
		const world = await woodOf(fog)
		world.spawn('scout', 1, { x: 30.5, z: 21.5 })
		for (const each of [...world.entities.values()])
			if (each.def.id === 'tree' && Math.abs(each.pos.x - 34.5) < 3 && each.pos.z > 23) world.kill(each)
		run(world, 0.3)
		const loaded = await loadWorld(saveWorld(world), { rules: rulesOf(fog) })
		run(world, 0.3)
		run(loaded, 0.3)
		expect([...loaded.fog.cells(1)!.visible]).toEqual([...world.fog.cells(1)!.visible])
	})
})

describe('the cells a look reaches', () => {
	const width = 70
	const depth = 50
	/** Woods and walls strewn about, on two levels */
	const groundOf = (seed: number) => {
		const rng = new Rng(seed)
		const tall = new Uint8Array(width * depth)
		for (let n = 0; n < 40; n++) {
			const [x, z, w, d] = [rng.int(0, width - 8), rng.int(0, depth - 8), rng.int(1, 7), rng.int(1, 7)]
			for (let cz = z; cz < z + d; cz++) for (let cx = x; cx < x + w; cx++) if (rng.next() < 0.7) tall[cz * width + cx] = 1
		}
		const levels = new Uint8Array(width * depth)
		for (let z = 0; z < depth; z++) for (let x = 45; x < width; x++) levels[z * width + x] = 1
		return { width, depth, levels, blocked: new Uint8Array(width * depth), cells: { tall } }
	}
	const reaches = (stops: SightStops, x: number, z: number, tx: number, tz: number, level = 0) => {
		const mask = stops.from(x, z, 14, level)
		return !mask || !!(mask.bits[(tz - mask.firstRow) * mask.words + (tx >> 5) - mask.firstWord] & (1 << (tx & 31)))
	}

	it('are seen from one another: who sees is seen', () => {
		for (let seed = 1; seed < 6; seed++) {
			const stops = new SightStops(groundOf(seed), { layer: 'tall' })
			stops.begin()
			const rng = new Rng(seed + 50)
			let dark = 0
			for (let n = 0; n < 6000; n++) {
				const [x, z] = [rng.int(0, 44), rng.int(0, depth - 1)]
				const [tx, tz] = [x + rng.int(-12, 12), z + rng.int(-12, 12)]
				if (
					(tx - x) ** 2 + (tz - z) ** 2 > 14 * 14 ||
					tx < 0 ||
					tz < 0 ||
					tx > 44 ||
					tz >= depth ||
					stops.stopsAt(z * width + x, 0) ||
					stops.stopsAt(tz * width + tx, 0)
				)
					continue
				const there = reaches(stops, x, z, tx, tz)
				expect(there, `${x} ${z} and ${tx} ${tz}`).toBe(reaches(stops, tx, tz, x, z))
				if (!there) dark++
			}
			expect(dark).toBeGreaterThan(100)
		}
	})

	it('are worked out about what changed as they are for the whole map', () => {
		const ground = groundOf(3)
		const stops = new SightStops(ground, { layer: 'tall' }, 4)
		stops.begin()
		const rng = new Rng(9)
		for (let round = 0; round < 30; round++) {
			for (let n = 0; n < 6; n++) stops.from(rng.int(0, width - 1), rng.int(0, depth - 1), 14, rng.int(0, 1))
			// (a cell, or a house of them)
			const [hx, hz, side] = [rng.int(0, width - 5), rng.int(0, depth - 5), rng.int(1, 5)]
			const cells = Array.from({ length: side * side }, (_, i) => (hz + Math.floor(i / side)) * width + hx + (i % side))
			for (const cell of cells) ground.cells.tall[cell] ^= 1
			stops.layerChanged('tall', cells)
			const at = { x: rng.int(0, width - 1), z: rng.int(0, depth - 1), width: 1, depth: 1 }
			ground.levels[at.z * width + at.x] ^= 1
			stops.changed(at)
			// (looks worked out ahead, before it knows of the change, are none the worse for it)
			for (let n = 0; n < 6; n++) stops.ahead(rng.int(0, width - 1), rng.int(0, depth - 1), 14, rng.int(0, 1))
			stops.begin()
			const fresh = new SightStops(ground, { layer: 'tall' }, 4)
			fresh.begin()
			for (let i = 0; i < width * depth; i++) if (stops.stopsAt(i, 0) !== fresh.stopsAt(i, 0)) throw new Error(`cell ${i} after round ${round}`)
			for (let n = 0; n < 60; n++) {
				const [x, z, level] = [rng.int(0, width - 1), rng.int(0, depth - 1), rng.int(0, 1)]
				expect(stops.from(x, z, 14, level)?.bits).toEqual(fresh.from(x, z, 14, level)?.bits)
			}
		}
	})
})
