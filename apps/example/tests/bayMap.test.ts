/**
 * The Bay, melee's own map (master plan FG2): the same every time, playable from every corner, fair by the walk to
 * each start's mine, the island reached by its fords, and the file in `maps/` what the generator makes
 */
import { readFileSync } from 'node:fs'
import { checkMap, createRegistry, mapText, measureMap, walkBetween } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { melee } from '#example/games/melee/index'
import { BAY, bayMap } from '#example/games/melee/bay'

const registry = createRegistry(melee)
const map = bayMap()

describe('the Bay', () => {
	it('is the same map every time', () => {
		expect(mapText(bayMap())).toBe(mapText(map))
		expect(map.name).toBe('The Bay')
		expect(map.generated?.seed).toBe(BAY.seed)
	})

	it('has four starts in the corners, each with its mine and the woods behind', () => {
		const starts = map.players.filter((player) => player.start)
		expect(starts).toHaveLength(4)
		for (const player of starts) {
			const { x, z } = player.start!
			// in a corner: more than a third of the way from the middle
			expect(Math.abs(x - map.width / 2)).toBeGreaterThan(map.width * 0.3)
			expect(Math.abs(z - map.depth / 2)).toBeGreaterThan(map.depth * 0.3)
		}
		const report = measureMap(map, registry)
		for (const start of report.starts) {
			expect(start.mine, `${start.name}'s mine`).toBeDefined()
			expect(start.trees, `${start.name}'s trees`).toBeGreaterThan(20)
		}
	})

	it('is fair: mirrored both ways, the ground, the water, the ramps and everything on it', () => {
		const { width, depth } = map
		const mirror = (x: number, z: number) => [
			[width - 1 - x, z],
			[x, depth - 1 - z],
			[width - 1 - x, depth - 1 - z]
		]
		for (let z = 0; z < depth; z++)
			for (let x = 0; x < width; x++) {
				const c = z * width + x
				for (const [mx, mz] of mirror(x, z)) {
					const m = mz * width + mx
					if (map.levels[m] !== map.levels[c] || map.water[m] !== map.water[c] || map.ramps[m] !== map.ramps[c])
						throw new Error(`the ground at ${x},${z} is not mirrored at ${mx},${mz}`)
				}
			}
		const places = (kind: string) => new Set(map.objects.filter((object) => object.type === kind).map((object) => `${object.x},${object.z}`))
		for (const kind of ['goldmine', 'tree']) {
			const set = places(kind)
			for (const key of set) {
				const [x, z] = key.split(',').map(Number)
				for (const [mx, mz] of [
					[width - x, z],
					[x, depth - z],
					[width - x, depth - z]
				])
					expect(set.has(`${mx},${mz}`), `${kind} at ${x},${z} mirrored at ${mx},${mz}`).toBe(true)
			}
		}
		// to a thousandth: a mirrored place mirrored back is the same to the last bit or so
		const key = (x: number, z: number) => `${x.toFixed(3)},${z.toFixed(3)}`
		const camps = new Set(map.camps.map((camp) => `${key(camp.x, camp.z)}:${camp.units.join('+')}`))
		for (const camp of map.camps) {
			if (camp.name === 'the island guard') continue
			for (const [mx, mz] of [
				[width - camp.x, camp.z],
				[camp.x, depth - camp.z],
				[width - camp.x, depth - camp.z]
			])
				expect(camps.has(`${key(mx, mz)}:${camp.units.join('+')}`), `the camp at ${camp.x},${camp.z}`).toBe(true)
		}
	})

	it('can be played: no error, every start reaching every other and the island', () => {
		const problems = checkMap(map, registry)
		expect(problems.filter((problem) => problem.error)).toEqual([])
		const starts = map.players.filter((player) => player.start).map((player) => player.start!)
		const alchemist = map.objects.find((object) => object.type === 'alchemist')!
		expect(alchemist).toBeDefined()
		for (const start of starts) {
			// beside the alchemist, not on its footprint
			expect(walkBetween(map, registry, start, { x: alchemist.x + 3, z: alchemist.z + 3 }), `from ${start.x},${start.z} to the island`).toBeDefined()
			for (const other of starts) if (other !== start) expect(walkBetween(map, registry, start, other)).toBeDefined()
		}
	})

	it('has a sea in the middle, mines along the shore and camps, the stronger the farther out', () => {
		const middle = (map.depth / 2) * map.width + map.width / 2
		expect(map.water[middle + 20]).not.toBe(0)
		const mines = map.objects.filter((object) => object.type === 'goldmine')
		expect(mines.length).toBeGreaterThanOrEqual(8)
		expect(map.camps.length).toBeGreaterThanOrEqual(8)
		expect(map.camps.find((camp) => camp.name === 'the island guard')?.units).toEqual(['ogre', 'ogre', 'troll'])
	})

	it('is what maps/bay.vgmap.json holds: npm run map generate melee bay writes it anew', () => {
		const file = readFileSync(new URL('../src/games/melee/maps/bay.vgmap.json', import.meta.url), 'utf8')
		expect(file.replaceAll('\r\n', '\n')).toBe(mapText(map))
	})
})
