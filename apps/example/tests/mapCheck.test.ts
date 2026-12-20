/**
 * Every map of the example's games gone over with the checks of a map (`checkMap`): nothing wrong with any that keeps
 * it from being played. The checks themselves are the engine's tests (`packages/engine/tests/mapCheck.test.ts`)
 */
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { checkMap, createRegistry, type Rules, parseMap } from '@v12-engine/engine'
import { melee } from '#example/games/melee/index'

describe('every map of the repository', () => {
	it('has nothing wrong with it that keeps it from being played', async () => {
		const games: Record<string, Rules> = { melee }
		const root = join(import.meta.dirname, '../src/games')
		let checked = 0
		for (const game of await readdir(root)) {
			const folder = join(root, game, 'maps')
			const files = await readdir(folder).catch(() => [] as string[])
			for (const file of files.filter((name) => name.endsWith('.vgmap.json'))) {
				const map = parseMap(JSON.parse(await readFile(join(folder, file), 'utf8')))
				const module = games[map.game ?? game]
				expect(module, `${file} is a map of a game the test knows`).toBeDefined()
				const errors = checkMap(map, createRegistry(module)).filter((problem) => problem.error)
				expect(errors, `${game}/${file}`).toEqual([])
				checked++
			}
		}
		expect(checked).toBeGreaterThan(0)
	})
})
