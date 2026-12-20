/**
 * A map's own definitions (campaign plan RC8): a data.json of the map, laid over the game's as a world is made of it;
 * kept with the world, so a save loads with them; loaded on a map of other definitions it is the game's mismatch,
 * refused where the game says so; written in the map's file and read back
 */
import { createMap, createWorldFromMap, type GameMap, loadWorld, mapText, parseMap, saveWorld } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'

const game = { ...fixtureGame(), editable: 'all' as const }
const strict = { ...game, saves: { onMismatch: 'refuse' as const } }

/** A map of the game with a soldier of the first player's, and the definitions given */
function mapWith(definitions?: GameMap['definitions']): GameMap {
	const map = createMap({ width: 48, depth: 48, players: 2, game: game.id })
	map.objects.push({ id: 1, type: 'soldier', owner: map.players[0].id, x: 10, z: 10 } as never)
	if (definitions) map.definitions = definitions
	return map
}
const soldierOf = (world: Awaited<ReturnType<typeof createWorldFromMap>>) => [...world.entities.values()].find((entity) => entity.def.id === 'soldier')!

describe('a map’s own definitions', () => {
	it('are laid over the game’s as a world is made of the map, on that map alone', async () => {
		const strong = await createWorldFromMap({ map: mapWith({ units: { soldier: { stats: { health: 250 } } } }), rules: game, seed: 1 })
		expect(soldierOf(strong).maxHealth).toBe(250)
		const plain = await createWorldFromMap({ map: mapWith(), rules: game, seed: 1 })
		expect(soldierOf(plain).maxHealth).toBe(game.units.find((unit) => unit.id === 'soldier')!.stats.health)
		expect(strong.registry.hash).not.toBe(plain.registry.hash)
		strong.dispose()
		plain.dispose()
	})

	it('go with a save of it, and a save loaded on a map of others is refused where the game refuses other rules', async () => {
		const map = mapWith({ units: { soldier: { stats: { health: 250 } } } })
		const world = await createWorldFromMap({ map, rules: strict, seed: 1 })
		const save = saveWorld(world)
		const loaded = await loadWorld(save, { rules: strict })
		expect(soldierOf(loaded).maxHealth).toBe(250)
		// the same map again: the same game
		const again = await loadWorld(save, { rules: strict, map })
		expect(again.registry.hash).toBe(world.registry.hash)
		await expect(loadWorld(save, { rules: strict, map: mapWith({ units: { soldier: { stats: { health: 300 } } } }) })).rejects.toThrow(/other rules|another version/)
		for (const each of [world, loaded, again]) each.dispose()
	})

	it('are written in the map’s file and read back', () => {
		const map = mapWith({ units: { soldier: { name: 'Champion', stats: { health: 250 } } } })
		expect(parseMap(JSON.parse(mapText(map))).definitions).toEqual({ units: { soldier: { name: 'Champion', stats: { health: 250 } } } })
		expect(parseMap(JSON.parse(mapText(mapWith()))).definitions).toBeUndefined()
	})
})
