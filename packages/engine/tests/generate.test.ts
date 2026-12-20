/**
 * Maps made by a generator (world plan G1): the same seed makes the same map, a symmetry makes a fair one, the
 * engine's passes make a map that can be played, and a game's own pass sits among them
 */
import { describe, expect, it } from 'vitest'
import {
	checkMap,
	createRegistry,
	createWorldFromMap,
	defineTile,
	type Rules,
	generateMap,
	type GeneratorPass,
	MAP_NEUTRAL,
	type MapSymmetry,
	mapTerrain,
	parseMap,
	presetGenerator,
	scatterPass,
	serializeMap,
	symmetricPlaces,
	tilingNoise,
	layeredNoise,
	WATER_DEEP,
	WATER_NONE
} from '#engine/index'

const game: Rules = {
	id: 'woods',
	name: 'Woods',
	units: [
		{ id: 'scout', name: 'Scout', kind: 'unit', radius: 0.4, stats: { health: 10, moveSpeed: 5 }, sight: 8 },
		{ id: 'shrine', name: 'Shrine', kind: 'building', radius: 1, footprint: { w: 2, d: 2 }, stats: { health: 100 }, sight: 6 }
	],
	tiles: [
		defineTile({ id: 'grass', name: 'Grass' }),
		defineTile({ id: 'dirt', name: 'Dirt' }),
		defineTile({ id: 'rock', name: 'Rock' }),
		defineTile({ id: 'sand', name: 'Sand' })
	],
	victory: null
}
const registry = createRegistry(game)
const generator = presetGenerator({ trees: ['nature/tree_single_a.glb', 'nature/tree_single_b.glb'], rocks: ['nature/rock_single_a.glb'] })
const make = (seed: number, symmetry: MapSymmetry = 'none', size = 64, players = 2) =>
	generateMap(generator, { seed, width: size, depth: size, players, symmetry }, registry)

describe('a map made by a generator', () => {
	it('is the same from the same seed, and another from another', () => {
		const a = make(7)
		const b = make(7)
		const c = make(8)
		expect(a.seed).toBe(7)
		expect([...a.map.levels]).toEqual([...b.map.levels])
		expect([...a.map.ground]).toEqual([...b.map.ground])
		expect([...a.map.water]).toEqual([...b.map.water])
		expect([...a.map.tiles]).toEqual([...b.map.tiles])
		expect(a.map.doodads).toEqual(b.map.doodads)
		expect(a.map.players.map((player) => player.start)).toEqual(b.map.players.map((player) => player.start))
		expect([...c.map.levels]).not.toEqual([...a.map.levels])
	})

	it('has ground of several levels, water, ramps, paint, trees and rocks, and a start for each player', () => {
		const { map, problems } = make(3, 'none', 96, 3)
		expect(map.game).toBe('woods')
		expect(map.tileset).toEqual(['grass', 'dirt', 'rock', 'sand'])
		expect(new Set(map.levels).size).toBe(2)
		expect([...map.water].some((water) => water === WATER_DEEP)).toBe(true)
		expect([...map.ramps].some(Boolean)).toBe(true)
		expect([...map.tiles].some(Boolean)).toBe(true)
		expect(map.doodads.filter((doodad) => doodad.model.startsWith('nature/tree')).length).toBeGreaterThan(50)
		expect(map.doodads.some((doodad) => doodad.model.startsWith('nature/rock'))).toBe(true)
		expect(map.players).toHaveLength(3)
		for (const player of map.players) {
			expect(player.start).toBeDefined()
			// on dry, flat ground, with nothing standing on it
			const c = Math.floor(player.start!.z) * map.width + Math.floor(player.start!.x)
			expect(map.water[c]).toBe(WATER_NONE)
			expect(map.doodads.some((doodad) => Math.hypot(doodad.x - player.start!.x, doodad.z - player.start!.z) < 6)).toBe(false)
		}
		expect(problems.filter((problem) => problem.error)).toEqual([])
		expect(map.generated).toEqual({ seed: 3, options: { seed: 3, width: 96, depth: 96, players: 3, symmetry: 'none' } })
	})

	it('can be played: every start reaches every other, and a world is made from it', async () => {
		const { map, problems } = make(11, 'x', 96)
		expect(problems.map((problem) => problem.rule)).not.toContain('starts-apart')
		expect(problems.map((problem) => problem.rule)).not.toContain('start-blocked')
		const world = await createWorldFromMap({ map, rules: game, seed: 1 })
		for (const player of map.players) world.spawn('scout', player.id, player.start!)
		for (let i = 0; i < 10; i++) world.step()
		expect(world.units.size).toBe(2)
		world.dispose()
	})

	it('draws a choice once for a place and its mirrors (`once`)', () => {
		const drawn: number[] = []
		const picks: number[] = []
		const pass: GeneratorPass = {
			id: 'once',
			name: 'Once',
			run(ctx) {
				for (const place of ctx.symmetric(10.3, 7.6))
					picks.push(ctx.once(place.x, place.z, () => (drawn.push(ctx.rng.int(0, 1000)), drawn[drawn.length - 1])))
				for (const place of ctx.symmetric(40.2, 50.5))
					picks.push(ctx.once(place.x, place.z, () => (drawn.push(ctx.rng.int(0, 1000)), drawn[drawn.length - 1])))
			}
		}
		generateMap({ params: [], passes: [pass] }, { seed: 4, width: 64, depth: 64, players: 2, symmetry: 'both' }, registry)
		expect(drawn).toHaveLength(2)
		expect(picks).toHaveLength(8)
		expect(picks.slice(0, 4)).toEqual(Array(4).fill(drawn[0]))
		expect(picks.slice(4)).toEqual(Array(4).fill(drawn[1]))
	})

	it('is fair: mirrored as the symmetry says, the starts with it', () => {
		for (const symmetry of ['x', 'z', 'both', 'half', 'quarter'] as const) {
			const { map } = make(5, symmetry, 64)
			const { width, depth } = map
			for (let cz = 0; cz < depth; cz += 3)
				for (let cx = 0; cx < width; cx += 3) {
					const c = cz * width + cx
					for (const place of symmetricPlaces(symmetry, width, depth, cx + 0.5, cz + 0.5)) {
						const m = Math.floor(place.z) * width + Math.floor(place.x)
						expect(map.levels[m], `${symmetry} level ${cx},${cz}`).toBe(map.levels[c])
						expect(map.water[m], `${symmetry} water ${cx},${cz}`).toBe(map.water[c])
						expect(map.ramps[m], `${symmetry} ramp ${cx},${cz}`).toBe(map.ramps[c])
					}
				}
			// the starts are each other's mirrors, and the trees are
			const [a, b] = map.players.map((player) => player.start!)
			const mirrored = symmetricPlaces(symmetry, width, depth, a.x, a.z)
			expect(
				mirrored.some((place) => Math.abs(place.x - b.x) < 1e-6 && Math.abs(place.z - b.z) < 1e-6),
				symmetry
			).toBe(true)
			const trees = map.doodads.filter((doodad) => doodad.model.startsWith('nature/tree'))
			for (const tree of trees.slice(0, 20))
				for (const place of symmetricPlaces(symmetry, width, depth, tree.x, tree.z))
					expect(
						trees.some((other) => Math.abs(other.x - place.x) < 1e-6 && Math.abs(other.z - place.z) < 1e-6),
						`${symmetry} tree`
					).toBe(true)
		}
	})

	it('takes the game’s parameters: more water, no trees', () => {
		const wet = generateMap(generator, { seed: 7, width: 64, depth: 64, players: 2, params: { water: 0.4, trees: 0 } }, registry)
		const dry = make(7)
		const share = (map: { water: Uint8Array }) => [...map.water].filter((water) => water === WATER_DEEP).length / map.water.length
		expect(share(wet.map)).toBeGreaterThan(share(dry.map) + 0.1)
		expect(wet.map.doodads.filter((doodad) => doodad.model.startsWith('nature/tree'))).toEqual([])
	})

	it('refuses a symmetry there is not, and quarter turns on a map that is not square', () => {
		expect(() => generateMap(generator, { seed: 1, width: 32, depth: 32, players: 2, symmetry: 'diagonal' as never }, registry)).toThrow(
			/no symmetry/
		)
		expect(() => generateMap(generator, { seed: 1, width: 32, depth: 48, players: 2, symmetry: 'quarter' }, registry)).toThrow(/square/)
	})

	it('keeps how it was made in its file', () => {
		const { map } = make(9, 'half', 32)
		const back = parseMap(JSON.parse(JSON.stringify(serializeMap(map))))
		expect(back.generated).toEqual(map.generated)
		expect([...back.levels]).toEqual([...map.levels])
	})
})

describe('a pass of a game’s own', () => {
	it('sits among the engine’s, reads the parameters and puts things down, mirrored', () => {
		const seen: string[] = []
		const shrines: GeneratorPass = {
			id: 'shrines',
			name: 'Shrines',
			run(ctx) {
				seen.push(...ctx.placed.map((mark) => mark.kind).filter((kind, i, all) => all.indexOf(kind) === i))
				expect(ctx.param('levels', 0)).toBe(2)
				expect(ctx.param('nothing', 'x')).toBe('x')
				// one at a quarter of the way across, and its mirror
				for (const place of ctx.symmetric(ctx.map.width / 4, ctx.map.depth / 2)) ctx.addObject('shrine', MAP_NEUTRAL, place.x, place.z)
				ctx.addRegion('middle', { kind: 'circle', x: ctx.map.width / 2, z: ctx.map.depth / 2, radius: 4 })
			}
		}
		const own = { ...generator, passes: [...generator.passes, shrines] }
		const { map } = generateMap(own, { seed: 2, width: 64, depth: 64, players: 2, symmetry: 'x' }, registry)
		expect(seen).toEqual(['start', 'trees', 'rocks'])
		expect(map.objects.filter((object) => object.type === 'shrine').map((object) => object.x)).toEqual([16, 48])
		expect(map.regions.map((region) => region.name)).toEqual(['middle'])
	})

	it('scatters what it is told, where it is told, off what it avoids', () => {
		const huts = scatterPass({
			kind: 'huts',
			density: 0.05,
			spacing: 4,
			avoid: 12,
			avoidKinds: { trees: 2 },
			where: (cell) => cell.level === 0 && !cell.shore,
			what: (ctx, at) => ctx.addDoodad({ model: 'buildings/home_a.glb', x: at.x, z: at.z, blocks: 'build', radius: 1 })
		})
		const { map } = generateMap({ ...generator, passes: [...generator.passes, huts] }, { seed: 4, width: 96, depth: 96, players: 2 }, registry)
		const placed = map.doodads.filter((doodad) => doodad.model === 'buildings/home_a.glb')
		expect(placed.length).toBeGreaterThan(5)
		const terrain = mapTerrain(map)
		for (const hut of placed) {
			expect(terrain.levels[Math.floor(hut.z) * map.width + Math.floor(hut.x)]).toBe(0)
			for (const other of placed) if (other !== hut) expect(Math.hypot(other.x - hut.x, other.z - hut.z)).toBeGreaterThanOrEqual(4 - 1e-6)
			for (const player of map.players) expect(Math.hypot(player.start!.x - hut.x, player.start!.z - hut.z)).toBeGreaterThanOrEqual(12 - 1e-6)
			for (const tree of map.doodads.filter((doodad) => doodad.model.startsWith('nature/tree')))
				expect(Math.hypot(tree.x - hut.x, tree.z - hut.z)).toBeGreaterThanOrEqual(2 - 1e-6)
		}
		expect(checkMap(map, registry).filter((problem) => problem.error)).toEqual([])
	})
})

describe('the noise', () => {
	it('repeats across its lattice, stays between 0 and 1, and is the same from the same seed', () => {
		const noise = tilingNoise(8, 3)
		expect(noise(0.3, 0.7)).toBe(tilingNoise(8, 3)(0.3, 0.7))
		expect(noise(0.3, 0.7)).not.toBe(tilingNoise(8, 4)(0.3, 0.7))
		expect(noise(0, 0.5)).toBeCloseTo(noise(1, 0.5), 6)
		expect(noise(0.25, 0)).toBeCloseTo(noise(0.25, 1), 6)
		const layered = layeredNoise(5, [4, 8, 16])
		for (let i = 0; i < 100; i++) {
			const value = layered(i / 37, i / 53)
			expect(value).toBeGreaterThanOrEqual(0)
			expect(value).toBeLessThanOrEqual(1)
		}
	})
})
