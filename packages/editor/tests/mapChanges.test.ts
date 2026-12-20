/**
 * `v12 map diff --text` says what changed between two versions of a map for a review, and `map picture --all`
 * draws every map of a folder
 */
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMap, type GameMap, mapText, parseMap, resizeMap } from '@v12-engine/engine'
import { mapCommand } from '#editor/cli/mapCommand'
import { mapChanges } from '#editor/editor/mapChanges'
import { editedGame } from './game'

const fixture = editedGame()
let folders: string[] = []
afterEach(async () => {
	vi.restoreAllMocks()
	for (const folder of folders) await rm(folder, { recursive: true, force: true })
	folders = []
})

/** A map with a mine, a tower and a region, as a branch has it: through its file */
function base(): GameMap {
	const map = createMap({ name: 'Fork', width: 32, depth: 32, game: 'fixture' })
	map.objects.push(
		{ id: 1, type: 'mine', owner: 0, x: 16, z: 16, facing: 0, scale: 1 },
		{ id: 2, type: 'tower', owner: 1, x: 8, z: 8, facing: 0, scale: 1 }
	)
	map.regions.push({ id: 1, name: 'camp', shape: { kind: 'rect', x: 4, z: 4, width: 6, depth: 6 } })
	return parseMap(JSON.parse(mapText(map)))
}
const copy = (map: GameMap) => parseMap(JSON.parse(mapText(map)))

describe('what changed between two maps, in words', () => {
	it('says nothing for the same map', () => {
		expect(mapChanges(base(), base())).toEqual([])
	})

	it('says what was added, taken out, moved and resized, and how many cells were repainted', () => {
		const before = base()
		const after = copy(before)
		after.objects.push({ id: 3, type: 'soldier', owner: 1, x: 4, z: 4, facing: 0, scale: 1 })
		after.objects = after.objects.filter((object) => object.type !== 'mine')
		after.objects.find((object) => object.type === 'tower')!.x = 10.5
		after.regions[0].shape = { kind: 'rect', x: 4, z: 4, width: 8, depth: 6 }
		for (const x of [3, 4, 5]) after.tiles[2 * after.width + x] = 1
		after.name = 'Fork 2'
		expect(mapChanges(before, after)).toEqual([
			'name: "Fork" -> "Fork 2"',
			'moved object 2 (tower) from (8, 8) to (10.5, 8)',
			'added object 3 (soldier) at (4, 4)',
			'removed object 1 (mine)',
			'resized region 1 "camp" from 6 x 6 to 8 x 6',
			'3 cells of the paint repainted (x 3..5, z 2..2)'
		])
	})

	it('says how the size changed, and no more of the ground', () => {
		const before = base()
		const after = resizeMap(before, { left: 0, right: 8, top: 0, bottom: 0 })
		expect(mapChanges(before, after)).toEqual(['resized the map from 32 x 32 to 40 x 32'])
	})
})

describe('the map command', () => {
	const main = (args: string[], folder: string) =>
		mapCommand(args, {
			games: {
				fixture: {
					module: fixture,
					view: {
						units: { looks: {} }
					}
				}
			},
			mapsOf: () => folder,
			load: async () => ({}),
			name: 'v12 map'
		})
	async function project(): Promise<string> {
		const folder = await mkdtemp(join(tmpdir(), 'v12-changes-'))
		folders.push(folder)
		return folder
	}

	it('prints the changes of `diff --text`, without a picture unless one is asked for', async () => {
		const folder = await project()
		const before = base()
		const after = copy(before)
		after.objects[1].z = 12
		const [a, b] = [join(folder, 'a.vgmap.json'), join(folder, 'b.vgmap.json')]
		await writeFile(a, mapText(before))
		await writeFile(b, mapText(after))
		const said = vi.spyOn(console, 'log').mockImplementation(() => {})
		expect(await main(['diff', a, b, '--text'], folder)).toBe(0)
		expect(said.mock.calls.map((call) => call[0])).toEqual(['moved object 2 (tower) from (8, 8) to (8, 12)'])
		expect((await readdir(folder)).filter((file) => file.endsWith('.png'))).toEqual([])
		said.mockClear()
		expect(await main(['diff', a, a, '--text'], folder)).toBe(0)
		expect(said.mock.calls.map((call) => call[0])).toEqual(['no change'])
		// the picture too, with a file named
		await main(['diff', a, b, '--text', join(folder, 'd.png')], folder)
		expect((await readdir(folder)).filter((file) => file.endsWith('.png'))).toEqual(['d.png'])
	})

	it('draws every map of a folder with `picture <folder> --all`', async () => {
		const folder = await project()
		await writeFile(join(folder, 'one.vgmap.json'), mapText(base()))
		await writeFile(join(folder, 'two.vgmap.json'), mapText(base()))
		vi.spyOn(console, 'log').mockImplementation(() => {})
		expect(await main(['picture', folder, '--all'], folder)).toBe(0)
		expect((await readdir(folder)).sort()).toEqual(['one.png', 'one.vgmap.json', 'two.png', 'two.vgmap.json'])
		// (and with no folder: the games' folders)
		await rm(join(folder, 'one.png'))
		expect(await main(['picture', '--all'], folder)).toBe(0)
		expect(await readdir(folder)).toContain('one.png')
	})
})
