/**
 * What the shop window is told of a shop (items-and-spells plan, phase 6, `ShopController.describe`): each ware's
 * tags and the callings it suits as the game names them, how well it suits the hero, whether the player can afford it
 * with the parts carried taken off, why it cannot be bought before it is tried (a group's limit, no room, too poor, out
 * of stock), the filters among the game's tags, the hero's callings, and the latest purchase to undo with its seconds
 */
import { describe, expect, it } from 'vitest'
import { createWorld, defaultItemSet, LocalSession, type Rules, type UnitTypeDef, useDefaults } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { heroesViewPack } from '#client/client/hands/heroesHud'
import { GameState } from '#client/client/GameState'
import { Hands } from '#client/client/hands/hands'
import { createUi } from '#client/client/ui'
import { flatTerrain, run } from './helpers'

const PLAYER = 1

/** The fixture with the default items, a shop selling all of them but the relics, and a hero of the ranger's calling */
const game: Rules = (() => {
	const fixture = fixtureGame()
	const hero = fixture.units.find((def) => def.id === 'hero')!
	const ranger: UnitTypeDef = { ...hero, id: 'ranger', name: 'Ranger', hero: { ...hero.hero!, callings: { ranger: 3, roamer: 1 } } }
	const base: Rules = {
		...fixture,
		units: [
			...fixture.units,
			ranger,
			{ id: 'shop', name: 'Shop', kind: 'building', radius: 1.5, footprint: { w: 3, d: 3 }, stats: { health: 1000 }, sight: 9, sells: [] }
		]
	}
	const withSet = useDefaults(base, [defaultItemSet])
	const sells = withSet.items!.filter((item) => item.tier !== 'relic').map((item) => item.id)
	return { ...withSet, units: withSet.units.map((unit) => (unit.id === 'shop' ? { ...unit, sells } : unit)) }
})()

async function setup(gold = 1000) {
	const world = await createWorld({
		terrain: flatTerrain(),
		rules: game,
		players: [
			{ id: 0, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] }
		]
	})
	const shop = world.spawn('shop', PLAYER, { x: 24, z: 24 })
	const hero = world.spawn('ranger', PLAYER, { x: 24, z: 28 })
	world.issue({ type: 'stop', player: PLAYER, entities: [hero.id] })
	world.player(PLAYER).resources.gold = gold
	run(world, 0.2)
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, 1)
	const ui = createUi()
	const hands = new Hands(session, state, ui, { units: { looks: {} }, packs: [heroesViewPack()] })
	const catchUp = () => {
		for (const snapshot of session.update(world.dt)) state.apply(snapshot)
		hands.sync()
	}
	catchUp()
	hands.select([hero.id])
	catchUp()
	expect(hands.toggleShop()).toBe(true)
	catchUp()
	const info = () => ui.slot('shop')!
	const step = (seconds: number) => {
		run(world, seconds)
		catchUp()
	}
	return { world, shop, hero, hands, ui, info, step }
}

describe('what the shop window is told', () => {
	it('names each ware’s tags and the callings it suits as the game does, and how well it suits the hero', async () => {
		const { info, world } = await setup()
		const { items, callings, filters, allCallings, heroName } = info()
		expect(heroName).toBe('Ranger')
		expect(callings.map((calling) => [calling.id, calling.strength])).toEqual([
			['ranger', 3],
			['roamer', 1]
		])
		const kingsedge = items.find((item) => item.id === 'kingsedge')!
		expect(kingsedge.tags.map((tag) => tag.name)).toContain('Critical strike')
		expect(kingsedge.tags.find((tag) => tag.id === 'crit')).toMatchObject({ name: 'Critical strike', color: '#e04f4f' })
		expect(kingsedge.suits.map((calling) => calling.name)).toEqual(['Ranger'])
		expect(kingsedge.suited).toBe(3)
		// one for the ranger and the roamer suits it by both strengths; one for others not at all
		const galeshot = items.find((item) => item.id === 'galeshot')!
		expect(galeshot.suited).toBeGreaterThanOrEqual(3)
		const stoneheart = items.find((item) => item.id === 'stoneheart')!
		expect(stoneheart.suited).toBe(0)
		expect(stoneheart.suits.map((calling) => calling.id)).toEqual(['vanguard'])
		// the filters are the game's tags marked as such, of those the wares have, in the game's order
		expect(filters.map((tag) => tag.id)).toEqual(
			world.registry.tags
				.all()
				.filter((tag) => tag.filter)
				.map((tag) => tag.id)
		)
		expect(filters.map((tag) => tag.id)).not.toContain('early')
		expect(allCallings.map((calling) => calling.id)).toContain('vanguard')
	})

	it('says what the player can afford, with the parts carried taken off, and why a ware cannot be bought before it is tried', async () => {
		const { info, hands, step } = await setup(1000)
		const sword = () => info().items.find((item) => item.id === 'ironSword')!
		const knife = () => info().items.find((item) => item.id === 'huntersKnife')!
		expect(sword().affordable).toBe(true)
		expect(sword().blocked).toBeUndefined()
		expect(knife()).toMatchObject({ affordable: true, price: 1000, total: 1000, carried: [] })
		hands.buy('ironSword')
		step(0.1)
		// 650 left: the knife is 1000 less the sword carried
		expect(info().money.amount).toBe(650)
		expect(knife()).toMatchObject({ affordable: true, price: 650, carried: ['ironSword'] })
		expect(sword()).toMatchObject({ owned: 1 })
		// too poor for a second knife's worth
		const serrated = () => info().items.find((item) => item.id === 'serratedEdge')!
		expect(serrated()).toMatchObject({ affordable: false, price: 750, blocked: 'Not enough gold' })
	})

	it('says a group’s limit, no room and out of stock', async () => {
		const { info, hands, step } = await setup(50000)
		hands.buy('boots')
		step(0.1)
		const boots = () => info().items.find((item) => item.id === 'boots')!
		expect(boots().blocked).toBe('You can carry only one of the boots')
		// the greaves are boots too, but the pair carried goes into them: not refused
		const greaves = () => info().items.find((item) => item.id === 'greavesOfHaste')!
		expect(greaves().blocked).toBeUndefined()
		expect(greaves().carried).toEqual(['boots'])
		// a shop with two elixirs: the third is out of stock
		hands.buy('elixirOfMight')
		step(0.1)
		hands.buy('elixirOfMight')
		step(0.1)
		expect(info().items.find((item) => item.id === 'elixirOfMight')).toMatchObject({ stock: 0, blocked: 'Out of stock' })
		// every slot taken: no room, unless the ware is built from what is carried
		for (let i = 0; i < 3; i++) {
			hands.buy('paddedCoat')
			step(0.1)
		}
		expect(info().carried.every((slot) => slot)).toBe(true)
		expect(info().items.find((item) => item.id === 'rubyShard')!.blocked).toBe('No room to carry it')
		expect(info().items.find((item) => item.id === 'chainVest')!.blocked).toBeUndefined()
	})

	it('tells of the latest purchase to undo, with its seconds, and undoes it on the command', async () => {
		const { info, hands, step } = await setup(1000)
		expect(info().undo).toBeUndefined()
		hands.buy('ironSword')
		step(0.1)
		expect(info().undo).toMatchObject({ item: 'ironSword', name: 'Iron Sword', seconds: 10 })
		step(3)
		expect(info().undo!.seconds).toBe(7)
		hands.undoBuy(info().undo!.id)
		step(0.1)
		expect(info().undo).toBeUndefined()
		expect(info().money.amount).toBe(1000)
		expect(info().carried.every((slot) => !slot)).toBe(true)
		// and runs out
		hands.buy('ironSword')
		step(10.5)
		expect(info().undo).toBeUndefined()
	})
})
