/** The rules, tested with no page: a world steps here as it does in a page */
import { checkRules, createRegistry, createWorldFromMap, generateMap, type World } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { DEFAULT_MAP, mapNamed, maps } from '../src/maps'
import { game as melee } from '../src/game'
import { checkMeleeMap, HALLS } from '../src/melee/maps'

const rules = melee.toRules()

/** A game on a map, started as the page starts it (`game.onStart`): you are the first player, the computer the others */
async function game(name = DEFAULT_MAP): Promise<World> {
	const map = await mapNamed(name)
	const world = await createWorldFromMap({ map, rules, seed: 1 })
	await melee.toStart()?.(world, { map, player: map.players[0].id })
	return world
}

describe('the rules', () => {
	it('fit together: every id they name is theirs, every effect has a handler (checkRules)', () => {
		expect(checkRules(rules).filter((problem) => problem.level === 'error')).toEqual([])
	})

	it('give every player with a start a hall and workers, and seat the computer at all but you', async () => {
		const world = await game()
		const starts = (await mapNamed()).players.filter((player) => player.start)
		for (const player of starts) {
			const own = [...world.index.ownedBy(player.id)]
			expect(
				own.some((entity) => HALLS.has(entity.def.id)),
				`player ${player.id}`
			).toBe(true)
			expect(own.filter((entity) => entity.def.kind === 'unit').length).toBeGreaterThanOrEqual(5)
		}
		expect(world.computers.list()).toEqual(starts.slice(1).map((player) => player.id))
		world.dispose()
	}, 30_000)

	it('have the computer gather and build as the game goes', async () => {
		const world = await game()
		const enemy = world.computers.list()[0]
		const gold = world.player(enemy).resources.gold
		for (let i = 0; i < 60 * world.tickRate; i++) world.step()
		expect(world.player(enemy).resources.gold).not.toBe(gold)
		world.dispose()
	}, 30_000)

	it('read every map, each one melee can be played on', async () => {
		for (const [name, map] of Object.entries(maps))
			expect(
				checkMeleeMap(await map()).filter((problem) => problem.error),
				name
			).toEqual([])
	})

	it('make random maps with their generator, each one melee can be played on', () => {
		const { map, problems } = generateMap(rules.generator!, { seed: 3, width: 128, depth: 128, players: 2, symmetry: 'half' }, createRegistry(rules))
		expect(problems.filter((problem) => problem.error)).toEqual([])
		expect(checkMeleeMap(map).filter((problem) => problem.error)).toEqual([])
	})
})
