/** The Red Centuries' rules (`src/centuries`), played without a screen */
import { assembleGame, buy, checkRules, hasBuff, heroOf, statsOf } from '@v12-engine/engine'
import { checkDeterminism, order, run } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'
import { cast, game, match, meet, US } from './centuriesMatch'
import { ROPE } from '../src/centuries/heroes/orsen'
import { fallenFor, LAST_LEVEL, SIDES, xpForLevel } from '../src/centuries/numbers'
import { CORE, SHOP, TOWER } from '../src/centuries/units'
import { vows } from '../src/centuries/vows'

describe('The Red Centuries', () => {
	it('has rules that hold together', () => {
		expect(() => assembleGame(game)).not.toThrow()
		// (a vow is given to who picked it as the match starts, and the beats of Ebbe's Rest are struck in code)
		const onNobody = [...vows.map(({ id }) => id), 'rc.restbeat', 'rc.restwide'].map((id) => `abilities.${id} is on no unit, hero or item`)
		const said = checkRules(game).map(({ message }) => message)
		expect(said.filter((message) => !onNobody.includes(message))).toEqual([])
		expect(xpForLevel(1)).toBe(0)
		expect([fallenFor(1), fallenFor(LAST_LEVEL)]).toEqual([6, 40])
	})

	it('sends waves that meet in the middle, and nobody wins by waiting', async () => {
		const { world } = await match('tidesworn', 'skyquiver', 1)
		run(world, 32)
		const minions = () => [...world.units.values()].filter((one) => one.alive && one.def.tags?.includes('minion'))
		expect(minions()).toHaveLength(12)
		run(world, 20)
		const xs = minions().map(({ pos }) => pos.x)
		expect(Math.min(...xs)).toBeGreaterThan(40)
		expect(Math.max(...xs)).toBeLessThan(72)
		run(world, 120)
		expect([...world.entities.values()].filter((one) => one.alive && one.def.id === TOWER)).toHaveLength(4)
		expect(world.player(US).resources.gold).toBeGreaterThan(900)
		world.dispose()
	})

	it('ties whom Orsen ropes to him', async () => {
		const { world, us, them } = await match()
		meet(world, us, them, 5)
		cast(world, us, 'hawser', them)
		run(world, 1, () => hasBuff(them, 'rc.roped'))
		expect(hasBuff(them, 'rc.roped')).toBe(true)
		order(world, [them], { type: 'move', point: { x: 80, z: 22 } })
		order(world, [us], { type: 'hold' })
		run(world, 2)
		expect(Math.abs(them.pos.x - us.pos.x)).toBeLessThan(ROPE + 0.5)
		world.dispose()
	})

	it('has the rope pass a minion for the hero behind it', async () => {
		const { world, us, them } = await match()
		meet(world, us, them, 6)
		order(world, [them], { type: 'hold' })
		const minion = world.spawn('kitelancer', SIDES.forsworn.keeper, { x: 55, z: 22 })
		cast(world, us, 'hawser', them)
		run(world, 1, () => hasBuff(them, 'rc.roped'))
		expect(hasBuff(them, 'rc.roped')).toBe(true)
		expect(hasBuff(minion, 'rc.roped')).toBe(false)
		world.dispose()
	})

	it('has Headwind stop arrows and throw back who walks into it', async () => {
		const { world, us, them } = await match('stormshepherd', 'skyquiver')
		meet(world, us, them, 7.5)
		order(world, [us], { type: 'hold' })
		order(world, [us], { type: 'cast', ability: 'headwind', point: { x: 56, z: 22 } })
		run(world, 0.5)
		const health = us.health
		cast(world, them, 'fanquill', us)
		run(world, 1)
		expect(us.health).toBeGreaterThanOrEqual(health)
		order(world, [them], { type: 'move', point: { x: 52, z: 22 } })
		const nearest = { x: 99 }
		run(world, 0.4, () => ((nearest.x = Math.min(nearest.x, them.pos.x)), false))
		expect(nearest.x).toBeGreaterThan(55)
		world.dispose()
	})

	it('keeps a name on Torrun’s arm through his own death', async () => {
		const { world, us, them } = await match('stormshepherd')
		const power = statsOf(world, us).abilityPower
		world.kill(them, us)
		run(world, 1)
		expect(statsOf(world, us).abilityPower).toBe(power + 6)
		world.kill(us)
		run(world, fallenFor(LAST_LEVEL) + 1)
		expect(us.alive).toBe(true)
		expect(statsOf(world, us).abilityPower).toBe(power + 6)
		world.dispose()
	})

	it('has Ilka’s Still Air spent on one arrow, and a second needle hold', async () => {
		const { world, us, them } = await match('skyquiver', 'palewing')
		meet(world, us, them, 6)
		order(world, [us], { type: 'hold' })
		run(world, 1.5, () => hasBuff(us, 'rc.stillair'))
		expect(hasBuff(us, 'rc.stillair')).toBe(true)
		cast(world, them, 'boneneedle', us)
		run(world, 1)
		expect(hasBuff(us, 'rc.needled')).toBe(true)
		them.abilities.find(({ id }) => id === 'boneneedle')!.cooldown = 0
		cast(world, them, 'boneneedle', us)
		run(world, 1, () => hasBuff(us, 'rc.rooted'))
		expect(hasBuff(us, 'rc.rooted')).toBe(true)
		world.dispose()
	})

	it('sells at home: two parts become a great one for the rest of its price', async () => {
		const { world, us } = await match()
		const shop = [...world.entities.values()].find(({ def, owner }) => def.id === SHOP && owner === SIDES.sworn.keeper)!
		world.place(us, { x: shop.pos.x + 2, z: shop.pos.z })
		world.step()
		world.player(US).resources.gold = 2700
		expect(buy(world, shop, 'rc.cinderrod', US, us)).toBe(true)
		expect(buy(world, shop, 'rc.blacksand', US, us)).toBe(true)
		expect(buy(world, shop, 'rc.echoskull', US, us)).toBe(true)
		expect(world.player(US).resources.gold).toBe(0)
		world.step()
		// (it gives 60, and a tank makes seven tenths of that)
		expect(statsOf(world, us).abilityPower).toBeCloseTo(42)
		world.dispose()
	})

	it('pays a kill, brings the fallen back at home and ends with a core', async () => {
		const { world, us, them } = await match('tidesworn', 'skyquiver', 1)
		meet(world, us, them, 4)
		const gold = world.player(US).resources.gold!
		world.kill(them, us)
		world.step()
		expect(world.player(US).resources.gold).toBe(gold + 300)
		expect(heroOf(us)!.xp).toBeGreaterThan(0)
		run(world, fallenFor(1) + 1)
		expect(them.alive).toBe(true)
		expect(them.pos.x).toBeGreaterThan(100)
		world.kill(
			[...world.entities.values()].find(({ def, owner }) => def.id === CORE && owner === SIDES.forsworn.keeper)!,
			us
		)
		run(world, 1)
		expect(world.winner).toBe(SIDES.sworn.team)
		world.dispose()
	})

	it('plays the same twice, and from a save', async () => {
		const make = async () => (await match('stormshepherd', 'palewing', 6)).world
		expect(await checkDeterminism(make, { ticks: 1800, from: 1000, rules: game })).toEqual({ twice: null, fromSave: null })
	})
})
