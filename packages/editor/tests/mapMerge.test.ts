/**
 * Map files that merge (S26): what two people add on their branches is numbered apart, each row of the ground is a line
 * of its own (git merges changes to different rows), and the merge driver (`npm run map merge`) merges the rest by
 * thing and by cell, keeping ours where both changed the same and saying so
 */
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createMap, createRegistry, type GameMap, mapText, mergeMaps, parseMap } from '@v12-engine/engine'
import { MapEditor } from '#editor/editor/MapEditor'
import { mapCommand } from '#editor/cli/mapCommand'
import { editedGame } from './game'

/** The engine's fixture game, with ground tiles: maps of it are what this edits */
const fixture = editedGame()

/** The map command (`v12 map …`) of a project of the fixture game, with no maps folder of its own */
const main = (args: string[], load: (path: string) => Promise<unknown>) =>
	mapCommand(args, {
		games: {
			fixture: {
				module: fixture,
				view: {
					units: { looks: {} }
				}
			}
		},
		mapsOf: () => tmpdir(),
		load,
		name: 'v12 map',
		root: tmpdir()
	})

const registry = createRegistry(fixture)

/** A map to branch from: a mine and a tower */
function base(): GameMap {
	const editor = new MapEditor(createMap({ name: 'Fork', width: 32, depth: 32, game: 'fixture' }), registry, undefined, { ids: 'inRow' })
	editor.objects.place('mine', 0, { x: 16, z: 16 })
	editor.objects.place('tower', 1, { x: 8, z: 8 })
	return editor.map
}

/** A copy of a map, as a branch has it: through its file */
const branch = (map: GameMap) => parseMap(JSON.parse(mapText(map)))

/** The height of the ground at a corner */
const heightAt = (map: GameMap, x: number, z: number) => map.ground[z * (map.width + 1) + x]
const raise = (map: GameMap, x: number, z: number, by: number) => (map.ground[z * (map.width + 1) + x] += by)

let folders: string[] = []
afterEach(async () => {
	for (const folder of folders) await rm(folder, { recursive: true, force: true })
	folders = []
})

describe('two branches of a map', () => {
	it('number what each adds apart, every session somewhere of its own', () => {
		const from = base()
		const ours = new MapEditor(branch(from), registry, undefined, { seed: 1 })
		const theirs = new MapEditor(branch(from), registry, undefined, { seed: 2 })
		const a = ours.objects.place('soldier', 1, { x: 4, z: 4 })!
		const b = theirs.objects.place('soldier', 1, { x: 6, z: 6 })!
		expect(a.id).not.toBe(b.id)
		// past what the map has, and in order after that
		expect(a.id).toBeGreaterThan(2)
		expect(ours.objects.place('soldier', 1, { x: 5, z: 5 })!.id).toBe(a.id + 1)
	})

	it('merge by thing and by cell: what each changed is in, what both changed the same once', () => {
		const from = base()
		const ours = new MapEditor(branch(from), registry, undefined, { seed: 1 })
		const theirs = new MapEditor(branch(from), registry, undefined, { seed: 2 })
		ours.objects.place('soldier', 1, { x: 4, z: 4 })
		theirs.objects.place('worker', 1, { x: 6, z: 6 })
		raise(ours.map, 3, 3, 1)
		raise(theirs.map, 20, 20, 2)
		// the tower taken out on their side, the mine left alone by both
		theirs.map.objects = theirs.map.objects.filter((object) => object.type !== 'tower')
		const { map, conflicts } = mergeMaps(from, ours.map, theirs.map)
		expect(conflicts).toEqual([])
		expect(map.objects.map((object) => object.type).sort()).toEqual(['mine', 'soldier', 'worker'])
		expect([heightAt(map, 3, 3), heightAt(map, 20, 20)]).toEqual([heightAt(from, 3, 3) + 1, heightAt(from, 20, 20) + 2])
	})

	it('keep ours where both changed the same thing or cell otherwise, and say so', () => {
		const from = base()
		const ours = branch(from)
		const theirs = branch(from)
		ours.objects[1] = { ...ours.objects[1], x: 9 }
		theirs.objects[1] = { ...theirs.objects[1], x: 12 }
		raise(ours, 5, 5, 1)
		raise(theirs, 5, 5, 3)
		const { map, conflicts } = mergeMaps(from, ours, theirs)
		expect(map.objects[1].x).toBe(9)
		expect(heightAt(map, 5, 5)).toBe(heightAt(from, 5, 5) + 1)
		expect(conflicts).toEqual([
			expect.stringMatching(/object 2 \(tower\) was changed on both sides/),
			expect.stringMatching(/1 corners of the ground were changed on both sides/)
		])
	})
})

describe('the map files of two branches', () => {
	async function repo(): Promise<string> {
		const folder = await mkdtemp(join(tmpdir(), 'v12-merge-'))
		folders.push(folder)
		const git = (...args: string[]) => execFileSync('git', args, { cwd: folder, stdio: 'pipe' }).toString()
		git('init', '-q', '-b', 'main')
		git('config', 'user.email', 'test@example.com')
		git('config', 'user.name', 'Test')
		return folder
	}

	it('merge in git where they changed different rows of the ground, with no driver', async () => {
		const folder = await repo()
		const git = (...args: string[]) => execFileSync('git', args, { cwd: folder, stdio: 'pipe' }).toString()
		const file = join(folder, 'fork.vgmap.json')
		const from = base()
		await writeFile(file, mapText(from))
		git('add', '.')
		git('commit', '-q', '-m', 'base')
		git('checkout', '-q', '-b', 'theirs')
		const theirs = branch(from)
		raise(theirs, 20, 20, 2)
		await writeFile(file, mapText(theirs))
		git('commit', '-q', '-am', 'theirs')
		git('checkout', '-q', 'main')
		const ours = branch(from)
		raise(ours, 3, 3, 1)
		await writeFile(file, mapText(ours))
		git('commit', '-q', '-am', 'ours')
		git('merge', '-q', '--no-edit', 'theirs')
		const merged = parseMap(JSON.parse(await readFile(file, 'utf8')))
		expect([heightAt(merged, 3, 3), heightAt(merged, 20, 20)]).toEqual([heightAt(from, 3, 3) + 1, heightAt(from, 20, 20) + 2])
	})

	it('are merged by the driver where git cannot, which exits 1 where both changed the same', async () => {
		const folder = await repo()
		const from = base()
		const ours = branch(from)
		const theirs = branch(from)
		// the same row on both sides: git would stop at it
		raise(ours, 3, 3, 1)
		raise(theirs, 7, 3, 2)
		const [basePath, oursPath, theirsPath] = ['base', 'ours', 'theirs'].map((name) => join(folder, `${name}.vgmap.json`))
		await writeFile(basePath, mapText(from))
		await writeFile(oursPath, mapText(ours))
		await writeFile(theirsPath, mapText(theirs))
		expect(await main(['merge', basePath, oursPath, theirsPath], async () => ({}))).toBe(0)
		const merged = parseMap(JSON.parse(await readFile(oursPath, 'utf8')))
		expect([heightAt(merged, 3, 3), heightAt(merged, 7, 3)]).toEqual([heightAt(from, 3, 3) + 1, heightAt(from, 7, 3) + 2])

		// both on the very same corner: ours, and the exit says so
		raise(theirs, 3, 3, 5)
		await writeFile(oursPath, mapText(ours))
		await writeFile(theirsPath, mapText(theirs))
		expect(await main(['merge', basePath, oursPath, theirsPath], async () => ({}))).toBe(1)
	})
})
