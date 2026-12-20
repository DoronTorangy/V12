/**
 * A fountain and a marketplace (campaign plan GP4): `presetFountain` is a building that keeps the game's aura on who is
 * around it, whoever's; `presetMarket` is a marketplace's abilities, each trading one resource of the caster's owner for
 * another at a rate through `exchange`, refused with less than it sells
 */
import { describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	type BuffDef,
	checkRules,
	effectFields,
	exchange,
	exchanged,
	type Rules,
	messageSent,
	presetFountain,
	presetMarket,
	resourcesSpent,
	type UnitTypeDef
} from '@v12-engine/engine'
import { order, run, testWorld } from '@v12-engine/engine/testing'

const footman: UnitTypeDef = { id: 'footman', name: 'Footman', kind: 'unit', radius: 0.5, sight: 10, stats: { health: 400, moveSpeed: 5 } }
const healing: BuffDef = { id: 'healingWaters', name: 'Healing Waters', stats: { healthRegen: 10 } }
const waters: AbilityDef = {
	id: 'waters',
	name: 'Healing Waters',
	target: 'passive',
	effects: [{ type: 'aura', buff: 'healingWaters', radius: 6, affects: 'all' }]
}
const market = presetMarket({
	rates: [
		{ sell: 'lumber', buy: 'gold', rate: 0.5 },
		{ sell: 'gold', buy: 'lumber', rate: 0.29, amount: 100, id: 'buyLumber', name: 'Buy Lumber', hotkey: 'L' }
	]
})
const marketplace: UnitTypeDef = {
	id: 'marketplace',
	name: 'Marketplace',
	kind: 'building',
	radius: 1.5,
	footprint: { w: 3, d: 3 },
	stats: { health: 800 },
	sight: 6,
	abilities: market.map((ability) => ability.id)
}
const game: Rules = {
	id: 'places',
	name: 'Places',
	units: [footman, presetFountain('waters'), marketplace],
	abilities: [waters, ...market],
	buffs: [healing],
	resources: [
		{ id: 'gold', name: 'Gold', start: 150 },
		{ id: 'lumber', name: 'Lumber', start: 250 }
	],
	victory: null
}

const purse = (world: Awaited<ReturnType<typeof testWorld>>) => ({ ...world.player(1).resources })

describe('presetMarket', () => {
	it('makes an ability of each trade, its id, name and description said or worked out', () => {
		expect(market.map(({ id, name, description, hotkey }) => ({ id, name, description, hotkey }))).toEqual([
			{ id: 'sell-lumber-for-gold', name: 'Sell lumber for gold', description: 'Trades 100 lumber for 50 gold', hotkey: undefined },
			{ id: 'buyLumber', name: 'Buy Lumber', description: 'Trades 100 gold for 29 lumber', hotkey: 'L' }
		])
		expect(market[0]).toMatchObject({ target: 'none', effects: [{ type: 'exchange', sell: 'lumber', buy: 'gold', rate: 0.5, amount: 100 }] })
		expect(market[0]!.cooldown).toBeUndefined()
		expect(presetMarket({ rates: [{ sell: 'gold', buy: 'lumber', rate: 2 }], cooldown: 5 })[0]!.cooldown).toBe(5)
	})

	it('trades the caster’s owner’s resources at the rate when cast, the player told', async () => {
		const world = await testWorld(game)
		const building = world.spawn('marketplace', 1, { x: 20, z: 20 })
		const told: string[] = []
		const trades: unknown[] = []
		const spent: unknown[] = []
		world.events.on(messageSent, ({ player, message }) => told.push(`${player}:${message.key}`))
		world.events.on(exchanged, (trade) => trades.push(trade))
		world.events.on(resourcesSpent, ({ cost, on }) => spent.push({ cost, on }))
		order(world, [building], { type: 'cast', ability: 'sell-lumber-for-gold' })
		run(world, 0.5)
		expect(purse(world)).toMatchObject({ gold: 200, lumber: 150 })
		order(world, [building], { type: 'cast', ability: 'buyLumber' })
		run(world, 0.5)
		// 100 at 0.29 is 29, not the 28 the float makes of it
		expect(purse(world)).toMatchObject({ gold: 100, lumber: 179 })
		expect(trades).toEqual([
			{ player: 1, sold: 'lumber', sent: 100, bought: 'gold', received: 50 },
			{ player: 1, sold: 'gold', sent: 100, bought: 'lumber', received: 29 }
		])
		expect(spent).toEqual([
			{ cost: { lumber: 100 }, on: 'trade' },
			{ cost: { gold: 100 }, on: 'trade' }
		])
		expect(told).toEqual(['1:exchanged', '1:exchanged'])
		world.dispose()
	})

	it('trades nothing with less than it sells, and says so', async () => {
		const world = await testWorld(game)
		const building = world.spawn('marketplace', 1, { x: 20, z: 20 })
		world.player(1).resources.lumber = 99
		const told: unknown[] = []
		world.events.on(messageSent, ({ player, message }) => told.push({ player, ...message }))
		order(world, [building], { type: 'cast', ability: 'sell-lumber-for-gold' })
		run(world, 0.5)
		expect(purse(world)).toMatchObject({ gold: 150, lumber: 99 })
		expect(told).toEqual([{ player: 1, key: 'notEnough', params: { resource: 'lumber' } }])
		world.dispose()
	})

	it('has the Data panel offer its fields, and the rules check name its resources', () => {
		expect(
			effectFields(game, 'exchange')
				.slice(0, 4)
				.map((field) => field.path)
		).toEqual(['sell', 'buy', 'amount', 'rate'])
		const wrong = { ...game, abilities: [...game.abilities!, ...presetMarket({ rates: [{ sell: 'lumbr', buy: 'gold', rate: 1 }] })] }
		expect(checkRules(wrong).filter((problem) => problem.level === 'error')).toEqual([
			expect.objectContaining({ where: 'abilities.sell-lumbr-for-gold.effects[0].sell', id: 'lumbr' })
		])
		expect(checkRules(game).filter((problem) => problem.level === 'error')).toEqual([])
	})
})

describe('exchange', () => {
	it('trades in code, and nothing of what there is not, of a resource for itself, or of nothing', async () => {
		const world = await testWorld(game)
		expect(exchange(world, 1, 'gold', 'lumber', 100.7, 2)).toBe(200)
		expect(purse(world)).toMatchObject({ gold: 50, lumber: 450 })
		expect(exchange(world, 1, 'gold', 'mana', 10, 1)).toBe(0)
		expect(exchange(world, 1, 'gold', 'gold', 10, 1)).toBe(0)
		expect(exchange(world, 1, 'gold', 'lumber', -10, 1)).toBe(0)
		expect(exchange(world, 1, 'gold', 'lumber', 10, 0)).toBe(0)
		expect(exchange(world, 9, 'gold', 'lumber', 10, 1)).toBe(0)
		expect(purse(world)).toMatchObject({ gold: 50, lumber: 450 })
		world.dispose()
	})
})

describe('presetFountain', () => {
	it('is a building of the aura, past hurting, what is given going over its own', () => {
		expect(presetFountain('waters')).toMatchObject({ id: 'fountain', kind: 'building', invulnerable: true, abilities: ['waters'] })
		expect(presetFountain('waters', { id: 'fountainOfHealth', sight: 9 })).toMatchObject({ id: 'fountainOfHealth', sight: 9, abilities: ['waters'] })
	})

	it('keeps the aura on whoever is around it, the neutral player’s fountain on another’s units', async () => {
		const world = await testWorld(game)
		world.spawn('fountain', 0, { x: 20, z: 20 })
		const near = world.spawn('footman', 1, { x: 23, z: 20 })
		const enemy = world.spawn('footman', 2, { x: 20, z: 23 })
		const far = world.spawn('footman', 1, { x: 35, z: 35 })
		run(world, 1)
		const has = (unit: typeof near) => unit.buffs.some((buff) => buff.id === 'healingWaters')
		expect([has(near), has(enemy), has(far)]).toEqual([true, true, false])
		world.dispose()
	})
})
