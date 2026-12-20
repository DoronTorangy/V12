/**
 * The players of a map set up beyond a name and a team: who plays them, what they start with, the game's own fields
 * of them; its teams named; and the map's own properties. Kept in the file, and read by the game from the world. And
 * more than eight of them (S16): as many as the game allows, a map with more refused where it meets the game, saying so
 */
import { describe, expect, it } from 'vitest'
import {
	checkMap,
	createMap,
	createRegistry,
	createWorldFromMap,
	defineMapField,
	type GameMap,
	type Rules,
	MAX_MAP_PLAYERS,
	mapText,
	parseMap,
	PLAYER_COLORS,
	playerSlot
} from '@v12-engine/engine'
import { MapEditor } from '#editor/editor/MapEditor'
import { editedGame } from './game'

/** The engine's fixture game, with ground tiles: maps of it are what this edits */
const fixture = editedGame()

const hard = defineMapField({ id: 'test.hard', name: 'Hard', kind: 'toggle', for: 'player', default: false })
const waves = defineMapField({ id: 'test.waves', name: 'Waves', kind: 'number', for: 'map', default: 10 })
// whose maps start explored, as melee's do: a map can say otherwise
const game: Rules = {
	...fixture,
	settings: { ...fixture.settings, fog: { startExplored: true } },
	id: 'test-players',
	editor: { ...fixture.editor, fields: [...(fixture.editor?.fields ?? []), hard, waves] }
}
const registry = createRegistry(game)

describe('the players and properties of a map', () => {
	it('are kept in its file', () => {
		const map = createMap({ width: 32, depth: 32 })
		map.players[0] = { ...map.players[0], controller: 'person', resources: { gold: 900 }, data: { 'test.hard': true } }
		map.forces = [{ team: 1, name: 'The North', sharedControl: true }]
		Object.assign(map, { author: 'me', meantFor: '1 v 1', explored: true, loading: 'Hold the pass', preview: 'data:image/png;base64,AAAA' })
		const read = parseMap(JSON.parse(mapText(map)))
		expect(read.players[0]).toEqual(map.players[0])
		expect(read.forces).toEqual(map.forces)
		expect(read).toMatchObject({ author: 'me', meantFor: '1 v 1', explored: true, loading: 'Hold the pass', preview: 'data:image/png;base64,AAAA' })
	})

	it('make the world: what players start with, who plays them, their fields, the teams, and a map seen from the start', async () => {
		const map = createMap({ width: 32, depth: 32 })
		map.players[0] = { ...map.players[0], controller: 'computer', resources: { gold: 1234 }, data: { 'test.hard': true } }
		map.forces = [{ team: 1, name: 'The North' }]
		map.explored = true
		const world = await createWorldFromMap({ map, rules: game, seed: 1 })
		expect(world.player(1).resources.gold).toBe(1234)
		expect(world.map.player(1)).toEqual({ id: 1, controller: 'computer', data: { 'test.hard': true } })
		// what was not set is the field's default
		expect(world.map.player(2)?.data).toEqual({ 'test.hard': false })
		expect(world.map.forces).toEqual([{ team: 1, name: 'The North' }])
		expect(world.fog.isExplored(1, 30, 30)).toBe(true)
		// a map that says no, over the game's yes (this game's maps start explored); one that says nothing has the game's
		const unexplored = await createWorldFromMap({ map: { ...createMap({ width: 32, depth: 32 }), explored: false }, rules: game, seed: 1 })
		expect(unexplored.fog.isExplored(1, 30, 30)).toBe(false)
		const games = await createWorldFromMap({ map: createMap({ width: 32, depth: 32 }), rules: game, seed: 1 })
		expect(games.fog.isExplored(1, 30, 30)).toBe(true)
	})

	it('are set in the editor as steps', () => {
		const editor = new MapEditor(createMap({ width: 32, depth: 32 }), registry)
		editor.players.setPlayerSetup(1, { controller: 'computer', resources: { gold: 50 } })
		expect(editor.map.players[0]).toMatchObject({ controller: 'computer', resources: { gold: 50 } })
		editor.players.setPlayerSetup(1, { controller: undefined, resources: {} })
		expect(editor.map.players[0]).not.toHaveProperty('controller')
		expect(editor.map.players[0]).not.toHaveProperty('resources')
		editor.info.setForce(2, { name: 'South', sharedVision: true })
		editor.info.setForce(1, { name: 'North' })
		expect(editor.map.forces?.map((force) => force.name)).toEqual(['North', 'South'])
		editor.info.setMapInfo({ author: 'me', explored: true })
		// no is said over the game's, as the game's is when nothing is said
		editor.info.setMapInfo({ explored: false })
		expect(editor.map.explored).toBe(false)
		editor.info.setMapInfo({ explored: undefined })
		expect(editor.map).not.toHaveProperty('explored')
		expect(editor.map.author).toBe('me')
		editor.undo()
		expect(editor.map.explored).toBe(false)
		editor.undo()
		expect(editor.map.explored).toBe(true)
		editor.undo()
		editor.undo()
		editor.undo()
		expect(editor.map).not.toHaveProperty('forces')
		expect(editor.map).not.toHaveProperty('author')
	})
})

/** A map of fixture with `count` players, half on a side, each with a start */
function crowded(count: number): GameMap {
	const map = createMap({ width: 96, depth: 96, game: fixture.id })
	map.name = 'Crowded'
	map.players = Array.from({ length: count }, (_, i) => ({
		...playerSlot(i + 1),
		team: i < count / 2 ? 1 : 2,
		start: { x: 10 + (i % 5) * 18, z: i < count / 2 ? 12 : 84 }
	}))
	return map
}

const fiveOnFive: Rules = { ...fixture, maxPlayers: 10 }

describe('more than eight players', () => {
	it('are all kept in a map file, as many as there are', () => {
		expect(parseMap(JSON.parse(mapText(crowded(10)))).players).toHaveLength(10)
	})

	it('are refused by a game that allows fewer, saying so, and played by one that allows them', async () => {
		await expect(createWorldFromMap({ map: crowded(10), rules: fixture })).rejects.toThrow(/has 10 players, and .* allows 8/)
		expect(checkMap(crowded(10), createRegistry(fixture)).some((problem) => problem.error && /10 players.*allows 8/.test(problem.message))).toBe(true)

		const world = await createWorldFromMap({ map: crowded(10), rules: fiveOnFive })
		expect([...world.players.values()].filter((player) => !player.neutral && !player.creeps)).toHaveLength(10)
		expect(world.areAllies(1, 5)).toBe(true)
		expect(world.areEnemies(1, 6)).toBe(true)
		expect(checkMap(crowded(10), createRegistry(fiveOnFive)).some((problem) => /players/.test(problem.message))).toBe(false)
		world.dispose()
	})

	it('are added in the editor up to what the game allows', () => {
		const eight = new MapEditor(crowded(8), createRegistry(fixture))
		expect(eight.players.addPlayer()).toBeNull()
		const ten = new MapEditor(crowded(8), createRegistry(fiveOnFive))
		expect(ten.players.addPlayer()?.id).toBe(9)
		expect(ten.players.addPlayer()?.id).toBe(10)
		expect(ten.players.addPlayer()).toBeNull()
	})

	it('get colours of their own, up to twenty-four', () => {
		const colors = Array.from({ length: 24 }, (_, i) => playerSlot(i + 1).color.join())
		expect(new Set(colors).size).toBe(24)
		expect(PLAYER_COLORS.length).toBeGreaterThanOrEqual(24)
		expect(MAX_MAP_PLAYERS).toBe(32)
	})
})
