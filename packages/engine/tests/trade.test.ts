/**
 * Trading resources between allies (rts-features F8): a player gives an ally some of what they have, less the game's
 * tax, both told; never to an enemy, nor more than they have
 */
import { messageSent } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { createWorld, LocalSession, type World } from '@v12-engine/engine'
import { fixtureGame, flatTerrain, run } from '@v12-engine/engine/testing'

const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2
const fixture = fixtureGame()

const ALLY = 3

async function world(tradeTax?: number): Promise<World> {
	const game = tradeTax === undefined ? fixture : { ...fixture, settings: { ...fixture.settings, economy: { tradeTax } } }
	return createWorld({
		terrain: flatTerrain(),
		rules: game,
		seed: 7,
		players: [
			{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1], resources: { gold: 500, lumber: 200 } },
			{ id: ALLY, name: 'Ally', team: 1, color: [0, 1, 0], resources: { gold: 0, lumber: 0 } },
			{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0], resources: { gold: 0, lumber: 0 } }
		]
	})
}

const gold = (game: World, player: number) => game.player(player).resources.gold

describe('giving resources', () => {
	it('goes to an ally, both told', async () => {
		const game = await world()
		const told: string[] = []
		game.events.on(messageSent, ({ player, message }) => told.push(`${player}:${message.key}`))
		game.issue({ type: 'give', player: PLAYER, to: ALLY, resource: 'gold', amount: 300 })
		run(game, 0.05)
		expect([gold(game, PLAYER), gold(game, ALLY)]).toEqual([200, 300])
		expect(told).toEqual([`${PLAYER}:sent`, `${ALLY}:received`])
	})

	it('never to an enemy or the neutral, nor more than one has, nor of what there is not', async () => {
		const game = await world()
		game.issue({ type: 'give', player: PLAYER, to: ENEMY, resource: 'gold', amount: 100 })
		game.issue({ type: 'give', player: PLAYER, to: NEUTRAL, resource: 'gold', amount: 100 })
		game.issue({ type: 'give', player: PLAYER, to: ALLY, resource: 'gold', amount: 600 })
		game.issue({ type: 'give', player: PLAYER, to: ALLY, resource: 'mana', amount: 10 })
		game.issue({ type: 'give', player: PLAYER, to: ALLY, resource: 'gold', amount: -50 })
		run(game, 0.05)
		expect([gold(game, PLAYER), gold(game, ALLY), gold(game, ENEMY)]).toEqual([500, 0, 0])
	})

	it('loses what the game takes on the way', async () => {
		const game = await world(0.25)
		game.issue({ type: 'give', player: PLAYER, to: ALLY, resource: 'lumber', amount: 200 })
		run(game, 0.05)
		expect([game.player(PLAYER).resources.lumber, game.player(ALLY).resources.lumber]).toEqual([0, 150])
	})
})

describe('sharing with an ally', () => {
	const FRIEND = 4
	async function sides() {
		const game = await createWorld({
			terrain: flatTerrain(),
			rules: fixture,
			seed: 7,
			players: [
				{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] },
				{ id: ALLY, name: 'Ally', team: 1, color: [0, 1, 0] },
				{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] },
				{ id: FRIEND, name: 'Friend', team: 3, color: [1, 1, 1] }
			]
		})
		// an ally of another team: sight is shared team to team
		game.sides.setRelation(PLAYER, FRIEND, 'ally')
		return game
	}
	const sharedWith = (game: World, id: number) =>
		new LocalSession(game, PLAYER).snapshot().players.find((player) => player.id === id)?.shared

	it('gives an ally control and sight, and takes them back, as the snapshot says', async () => {
		const game = await sides()
		expect(sharedWith(game, FRIEND)).toEqual({ control: false, vision: false })
		// one of the team sees with it already
		expect(sharedWith(game, ALLY)).toEqual({ control: false, vision: true })
		game.issue({ type: 'share', player: PLAYER, with: FRIEND, vision: true, control: true })
		run(game, 0.05)
		expect(game.sides.controlOf(PLAYER)).toEqual([FRIEND])
		expect(game.sides.visionOf(1)).toEqual([3])
		expect(sharedWith(game, FRIEND)).toEqual({ control: true, vision: true })
		game.issue({ type: 'share', player: PLAYER, with: FRIEND, control: false })
		run(game, 0.05)
		expect(sharedWith(game, FRIEND)).toEqual({ control: false, vision: true })
	})

	it('shares nothing with an enemy, and is not told what is shared with one', async () => {
		const game = await sides()
		game.issue({ type: 'share', player: PLAYER, with: ENEMY, vision: true, control: true })
		run(game, 0.05)
		expect(game.sides.controlOf(PLAYER)).toEqual([])
		expect(game.sides.visionOf(1)).toEqual([])
		expect(sharedWith(game, ENEMY)).toBeUndefined()
	})
})
