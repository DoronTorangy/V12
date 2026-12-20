/**
 * What the world keeps besides its entities and players, that decides what happens next or what is told of it: a
 * world loaded from a save goes on as the world it was saved of does (design review X3). How often a player has
 * pinged, the ids of the effects the rules played, where each hidden unit stood the tick before (what a rustle is told
 * from): each is the same in the game that went on and the game loaded from its save
 */
import { fxStarted, pinged, rustled } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import {
	createWorld,
	decodeSave,
	defineCellLayer,
	encodeSave,
	type Rules,
	loadWorld,
	ping,
	playFx,
	saveWorld,
	concealmentPack,
	type World,
	type EventKey
} from '@v12-engine/engine'
import { fixtureGame, flatTerrain, order, TEST_PLAYERS } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

/** The world loaded from a save of this one, as a file keeps it */
const reloaded = async (world: World, game: Rules) => loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: game })

/** What one event is told in each world, from now on, while `act` runs on both alike */
async function both<T>(world: World, game: Rules, event: EventKey<T>, act: (world: World) => void): Promise<[T[], T[]]> {
	const loaded = await reloaded(world, game)
	const told: [T[], T[]] = [[], []]
	;[world, loaded].forEach((each, i) => {
		each.events.on(event, (value) => void told[i].push(JSON.parse(JSON.stringify(value, (_key, v) => (v?.def ? v.id : v)))))
		act(each)
	})
	loaded.dispose()
	return told
}

describe('what a save keeps besides the entities', () => {
	it('how often each player has pinged: one who used up the limit is still refused after a load', async () => {
		const game = fixtureGame()
		const world = await createWorld({ terrain: flatTerrain(), rules: game, seed: 1, players: TEST_PLAYERS.map((player) => ({ ...player })) })
		for (let i = 0; i < world.settings.talk.pings.most; i++) ping(world, PLAYER, { x: 10, z: 10 })
		world.step()
		const [went, loaded] = await both(world, game, pinged, (each) => {
			ping(each, PLAYER, { x: 12, z: 12 })
			each.step()
		})
		expect(went).toEqual([])
		expect(loaded).toEqual(went)
		world.dispose()
	})

	it('the ids of the effects the rules played: the next one is the same in both', async () => {
		const game = fixtureGame()
		const world = await createWorld({ terrain: flatTerrain(), rules: game, seed: 1, players: TEST_PLAYERS.map((player) => ({ ...player })) })
		for (let i = 0; i < 3; i++) playFx(world, 'spark', { at: { x: 5, z: 5 } })
		world.step()
		const [went, loaded] = await both(world, game, fxStarted, (each) => void playFx(each, 'spark', { at: { x: 6, z: 6 } }))
		expect(went.map((cue) => cue.id)).toEqual([4])
		expect(loaded).toEqual(went)
		world.dispose()
	})

	it('where each hidden unit stood: a unit walking in a bush rustles the same after a load', async () => {
		const fixture = fixtureGame()
		const game = {
			...fixture,
			cellLayers: [defineCellLayer({ id: 'bush', name: 'Bushes' })],
			packs: [...fixture.packs!, concealmentPack({ layer: 'bush', rustle: true })]
		}
		const world = await createWorld({ terrain: flatTerrain(64), rules: game, seed: 1, players: TEST_PLAYERS.map((player) => ({ ...player })) })
		world.setCells('bush', { kind: 'rect', x: 26, z: 23, width: 12, depth: 6 }, 1)
		const hidden = world.spawn('soldier', ENEMY, { x: 17, z: 23 })
		order(world, [hidden], { type: 'move', point: { x: 31, z: 23 } })
		// saved the tick before it steps into the bush: what it steps in from is what the save has to know
		while (hidden.pos.x + hidden.def.stats.moveSpeed! * world.dt < 20) world.step()
		const [went, loaded] = await both(world, game, rustled, (each) => {
			for (let i = 0; i < 30; i++) each.step()
		})
		expect(went[0]).toMatchObject({ entered: true })
		expect(loaded).toEqual(went)
		world.dispose()
	})
})
