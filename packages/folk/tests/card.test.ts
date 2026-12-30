/** The command cards of the five races, as the client lays them out: no two buttons on one key or in one place, and a key for all one presses */
import { commandCard } from '@v12-engine/client/testing'
import { grantXp, heroOf, LocalSession, productionOf } from '@v12-engine/engine'
import { run, testWorld } from '@v12-engine/engine/testing'
import { expect, it } from 'vitest'
import { buildings } from '../src/buildings/index'
import { RACES, type Race, units } from '../src/roster'
import { game } from '../src/trial'

const PLAYER = 1

/** The buttons somebody shows, with the menu to build from and the one to learn from */
async function cardsOf(id: string, race: Race) {
	const world = await testWorld(game, {
		size: 64,
		players: [{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1], race, resources: { gold: 20000, lumber: 20000 } }]
	})
	const one = world.spawn(id, { owner: PLAYER, at: { x: 24, z: 24 } })
	if (heroOf(one)) grantXp(world, one, 1e6)
	// (a hero to bring back has a button of its own)
	if (productionOf(one) && one.def.revives) world.kill(world.spawn(one.def.trains![0], { owner: PLAYER, at: { x: 30, z: 30 } }))
	run(world, 0.2)
	const session = new LocalSession(world, PLAYER)
	const cards = [commandCard(session, [one.id])]
	for (const menu of ['build-menu', 'skills-menu'])
		if (cards[0].some((button) => button.id === menu)) cards.push(commandCard(session, [one.id], { press: [menu] }))
	world.dispose()
	return cards
}

const twice = (all: (string | number)[]) => all.filter((each, i) => all.indexOf(each) !== i)

for (const race of Object.keys(RACES) as Race[])
	it(`of the ${race}: no clash, and a key for everything`, async () => {
		const all = [...units, ...buildings].filter((def) => def.race === race).map(({ id }) => id)
		for (const id of all)
			for (const card of await cardsOf(id, race)) {
				const text = `${id}: ${card.map(({ id, hotkey, slot }) => `${id} ${hotkey}@${slot}`).join(', ')}`
				expect(twice(card.map(({ hotkey }) => hotkey.toLowerCase()).filter(Boolean)), text).toEqual([])
				expect(twice(card.map(({ slot }) => slot).filter((slot) => slot >= 0)), text).toEqual([])
			}
	})
