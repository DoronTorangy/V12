/**
 * Where something of a game is defined, for the editor's Alt+click: found in the code of this project, by the plugin
 * of the dev server (`definitionOf`)
 */
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import * as engine from '@v12-engine/engine'
import { answer, definitionOf, type MapFiles } from '../../../packages/editor/plugin/editorFiles'

describe('where something is defined', () => {
	it('is found in the game, then in the other games', async () => {
		const root = join(import.meta.dirname, '..')
		const footman = await definitionOf(root, 'melee', 'footman')
		expect(footman?.file).toMatch(/^src\/games\/melee\//)
		expect(footman!.line).toBeGreaterThan(0)
		const text = await readFile(join(root, footman!.file), 'utf8')
		expect(text.split('\n')[footman!.line - 1]).toMatch(/id:\s*'footman'/)
		// from another game's point of view too (one with no folder of its own here): the other games are looked in after its own
		expect((await definitionOf(root, 'other', 'footman'))?.file).toBe(footman?.file)
		// the game's checks, by the property itself
		const checks = await definitionOf(root, 'melee', '', 'check')
		expect(checks?.file).toBe('src/games/melee/maps.ts')
		expect(await definitionOf(root, 'melee', 'no-such-thing-anywhere')).toBeUndefined()
		// and through the dev server, the game's own first
		const answered = await answer(engine as unknown as MapFiles, root, 'GET', 'source?game=melee&id=&key=check')
		expect(answered.body).toEqual(checks)
		// a key that is not a plain name is not searched for
		expect(await definitionOf(root, 'melee', '', 'a.b')).toBeUndefined()
	})
})
