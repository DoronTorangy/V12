/**
 * A file of a game's own data (design review B15): each world's registry holds what it plays, so the editor's panel
 * changes the waves of the game it plays and no other, where a campaign's waves were once one array for the page
 */
import { describe, expect, it } from 'vitest'
import { defineGameFile } from '@v12-engine/engine'
import { fixtureGame, testWorld } from '@v12-engine/engine/testing'

const waves = defineGameFile({ id: 'waves.json', data: [{ count: 3 }, { count: -1 }, { count: 5 }], read: (data) =>
	(data as { count: number }[]).filter((wave) => wave.count > 0) })
const game = { ...fixtureGame(), files: [waves] }

describe('a file of the game’s own data', () => {
	it('is read once a world, as the game says, and each world plays its own', async () => {
		const [one, two] = await Promise.all([testWorld(game), testWorld(game)])
		expect(one.registry.file(waves)).toEqual([{ count: 3 }, { count: 5 }])
		one.registry.setFile(waves, [{ count: 9 }])
		expect(one.registry.file(waves)).toEqual([{ count: 9 }])
		expect(two.registry.file(waves)).toEqual([{ count: 3 }, { count: 5 }])
		one.dispose()
		two.dispose()
	})

	it('is the game’s to list', async () => {
		const world = await testWorld(fixtureGame())
		expect(() => world.registry.file(waves)).toThrow('The file "waves.json" is not the game\'s')
		world.dispose()
	})
})
