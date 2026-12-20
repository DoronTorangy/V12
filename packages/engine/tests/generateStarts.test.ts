import { describe, expect, it } from 'vitest'
import { createRegistry, defineTile, type Rules, generateMap, presetGenerator } from '#engine/index'

const game: Rules = {
	id: 'woods',
	name: 'Woods',
	units: [{ id: 'scout', name: 'Scout', kind: 'unit', radius: 0.4, stats: { health: 10, moveSpeed: 5 }, sight: 8 }],
	tiles: [defineTile({ id: 'grass', name: 'Grass' }), defineTile({ id: 'dirt', name: 'Dirt' })],
	victory: null
}
const registry = createRegistry(game)
const generator = presetGenerator({ trees: ['nature/tree_single_a.glb'], rocks: ['nature/rock_single_a.glb'] })

describe('the starts of a generated map', () => {
	// a start on a mirror axis is its own mirror, so a set can give fewer places than the first one measured:
	// mirrored on x or z with 4 or 8 players it crashed (`dryGround` of an undefined place)
	it('gives each player a start, for every symmetry and number of players', () => {
		const bad: string[] = []
		for (const symmetry of ['none', 'x', 'z', 'both', 'half', 'quarter'] as const)
			for (let players = 1; players <= 8; players++)
				for (const seed of [1, 7, 203265])
					try {
						const { map } = generateMap(generator, { seed, width: 128, depth: 128, players, symmetry }, registry)
						if (map.players.filter((player) => player.start).length !== players) bad.push(`${symmetry} ${players} ${seed}: a start missing`)
					} catch (error) {
						bad.push(`${symmetry} ${players} ${seed}: ${(error as Error).message}`)
					}
		expect(bad).toEqual([])
		// 144 maps generated: two seconds alone, more beside the rest of the suite
	}, 30_000)
})
