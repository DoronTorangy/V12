/**
 * A game got ready to be shown (L24): from a map, a world made in code or a save, with what the game starts on it and
 * the player seated at it. What `launch` does before anything is drawn, where each scene wrote it out by hand
 */
import { describe, expect, it } from 'vitest'
import { connect, createMap, type GameMap, LocalSession, loopback, saveWorld, SessionHost, type World } from '@v12-engine/engine'
import { prepareGame } from '#client/client/prepare'
import { PLAYER, testGame, testWorld } from './helpers'

/** A small map of the fixture game whose second player is the first with a start */
function smallMap(): GameMap {
	const map = createMap({ width: 32, depth: 32, game: 'fixture' })
	map.players[1].start = { x: 20, z: 20 }
	return map
}
const SEATED = 2
/** What the test's game starts with: a soldier for the player */
const onStart = (world: World, { player }: { player: number }) => void world.spawn('soldier', player, { x: 20, z: 20 })
const soldiers = (world: World) => [...world.entities.values()].filter((entity) => entity.def.id === 'soldier').length

describe('a game got ready', () => {
	it('from a map: the world made with the game’s rules, started, and the first player with a start seated', async () => {
		const map = smallMap()
		let started = 0
		const game = await prepareGame({
			game: testGame(),
			map,
			seed: 3,
			onStart: (world, context) => {
				started++
				expect(context.player).toBe(SEATED)
				onStart(world, context)
			}
		})
		expect(started).toBe(1)
		expect(game.player).toBe(SEATED)
		expect(game.local?.world.registry.game).toBe('fixture')
		expect(soldiers(game.local!.world)).toBe(1)
		// the map handed in is not the world's to change
		expect(map).toEqual(smallMap())
		game.session.dispose()
		expect(game.local!.world.disposed).toBe(true)
	})

	it('from a save: the world as it was, not started again', async () => {
		const first = await prepareGame({ game: testGame(), map: smallMap(), onStart })
		for (let i = 0; i < 30; i++) first.local!.world.step()
		const save = saveWorld(first.local!.world)
		first.session.dispose()
		let started = 0
		const again = await prepareGame({ game: testGame(), map: smallMap(), from: save, onStart: () => void started++ })
		expect(started).toBe(0)
		expect(again.local!.world.tick).toBe(30)
		expect(again.player).toBe(SEATED)
		expect(soldiers(again.local!.world)).toBe(1)
		again.session.dispose()
	})

	it('from a world made in code, for the player said, with the debug tools when asked', async () => {
		const game = await prepareGame({ game: testGame(), world: () => testWorld(), player: PLAYER, debug: true, reveal: true })
		const { world } = game.local!
		expect(game.player).toBe(PLAYER)
		expect(world.debugPlayers.has(PLAYER)).toBe(true)
		expect(world.fog.isRevealed(world.player(PLAYER).team)).toBe(true)
		// with nobody said: the first who plays
		const first = await prepareGame({ game: testGame(), world: () => testWorld() })
		expect(first.player).toBe(PLAYER)
		game.session.dispose()
		first.session.dispose()
	})

	it('from a game run elsewhere: the seat it is handed', async () => {
		const world = await testWorld()
		world.spawn('soldier', PLAYER, { x: 12, z: 20 })
		const host = new SessionHost(world, { ownsWorld: true })
		const [client, server] = loopback()
		host.connect(PLAYER, server)
		const game = await prepareGame({ game: testGame(), session: () => connect(client, { rules: testGame().rules }) })
		expect(game.local).toBeUndefined()
		expect(game.session).not.toBeInstanceOf(LocalSession)
		expect(game.lookAt).toMatchObject({ x: 12, z: 20 })
		game.session.dispose()
		host.dispose()
	})

	it('leaves no world behind when what the game starts fails, and says what is missing', async () => {
		let made: { disposed: boolean } | undefined
		await expect(
			prepareGame({
				game: testGame(),
				world: async () => (made = await testWorld()),
				onStart: () => {
					throw new Error('the mission could not be given')
				}
			})
		).rejects.toThrow(/mission/)
		expect(made?.disposed).toBe(true)
		await expect(prepareGame({ game: testGame() })).rejects.toThrow(/needs a map, a world/)
	})

	it('from a save, from the seat it was played from, whoever the source names (design review U1)', async () => {
		const first = await prepareGame({ game: testGame(), map: smallMap(), player: PLAYER, onStart })
		const save = saveWorld(first.local!.world)
		first.session.dispose()
		// the map's first with a start is another player, and the scene says nothing of the seat: the save's is kept
		const again = await prepareGame({ game: testGame(), map: smallMap(), from: save })
		expect(again.player).toBe(PLAYER)
		again.session.dispose()
	})

	it('from the map being edited: its seat, seen whole, the view where the editor looked, its files, its Data panel’s changes', async () => {
		let world: World | undefined
		const game = await prepareGame({
			game: testGame(),
			map: createMap({ width: 16, depth: 16, game: 'fixture' }),
			startView: 'gate',
			editing: {
				map: smallMap(),
				player: PLAYER,
				reveal: true,
				lookAt: { x: 4, z: 6 },
				pack: { files: {} } as never,
				data: { units: { veteran: { copyOf: 'soldier' } } } as never
			},
			beforePlay: (made, context) => {
				world = made
				expect(context).toMatchObject({ player: PLAYER, fresh: true })
			}
		})
		expect(game.player).toBe(PLAYER)
		// the edited map, not the scene's
		expect(world!.terrain.width).toBe(32)
		expect(world!.fog.isRevealed(world!.player(PLAYER).team)).toBe(true)
		expect(world!.registry.units.all().some((def) => def.id === 'veteran')).toBe(true)
		expect([game.lookAt, game.startView, game.pack]).toEqual([{ x: 4, z: 6 }, undefined, { files: {} }])
		game.session.dispose()
	})

	it('looks where the source says, else at the seat’s start, else the middle of what the player has, else of the ground', async () => {
		const said = await prepareGame({ game: testGame(), map: smallMap(), lookAt: { x: 1, z: 2 } })
		expect(said.lookAt).toEqual({ x: 1, z: 2 })
		const seat = await prepareGame({ game: testGame(), map: smallMap() })
		expect(seat.lookAt).toEqual({ x: 20, z: 20 })
		const empty = await prepareGame({ game: testGame(), world: () => testWorld(), player: PLAYER })
		expect(empty.lookAt).toEqual({ x: empty.local!.world.terrain.width / 2, z: empty.local!.world.terrain.depth / 2 })
		for (const each of [said, seat, empty]) each.session.dispose()
	})
})
