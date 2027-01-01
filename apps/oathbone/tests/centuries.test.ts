/** The Red Centuries' rules (`src/centuries`), played without a screen */
import { assembleGame, buy, castRange, checkRules, createWorldFromMap, type Entity, hasBuff, heroOf, learn, setHeroLevel, statsOf, type World } from '@v12-engine/engine'
import { checkDeterminism, order, run } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'
import { HEROES } from '../src/centuries/heroes/index'
import { ROPE } from '../src/centuries/heroes/orsen'
import { laneMap } from '../src/centuries/maps/lane'
import { begin, heroOfPlayer } from '../src/centuries/match'
import { fallenFor, LAST_LEVEL, SIDES, xpForLevel } from '../src/centuries/numbers'
import { rules } from '../src/centuries/rules'
import { CORE, SHOP, TOWER } from '../src/centuries/units'
import { vows } from '../src/centuries/vows'

const game = rules.toRules()
const [US, THEM] = [SIDES.sworn.seats[0], SIDES.forsworn.seats[0]]

async function match(ours = 'tidesworn', theirs = 'skyquiver', level = LAST_LEVEL): Promise<{ world: World; us: Entity; them: Entity }> {
	const world = await createWorldFromMap({ map: laneMap(), rules: game, seed: 3 })
	begin(world, { [US]: { hero: ours }, [THEM]: { hero: theirs } })
	const [us, them] = [heroOfPlayer(world, US)!, heroOfPlayer(world, THEM)!]
	for (const hero of [us, them]) {
		setHeroLevel(world, hero, level)
		for (let spent = true; spent;) spent = hero.def.hero!.learns.map((id) => learn(world, hero, id)).some(Boolean)
	}
	return { world, us, them }
}
/** Face to face in the middle of the lane, so far apart, with nobody else about */
function meet(world: World, us: Entity, them: Entity, apart: number): void {
	world.place(us, { x: 56 - apart / 2, z: 22 })
	world.place(them, { x: 56 + apart / 2, z: 22 })
	world.step()
}
const cast = (world: World, caster: Entity, ability: string, target: Entity) => {
	const def = world.registry.ability(ability)
	if (def.target === 'none') order(world, [caster], { type: 'cast', ability })
	else if (def.target === 'unit') order(world, [caster], { type: 'cast', ability, target: target.id })
	else order(world, [caster], { type: 'cast', ability, point: { x: target.pos.x, z: target.pos.z } })
}

describe('The Red Centuries', () => {
	it('has rules that hold together', () => {
		expect(() => assembleGame(game)).not.toThrow()
		// (a vow is given to who picked it as the match starts)
		const said = checkRules(game).map(({ message }) => message)
		expect(said.filter((message) => !vows.some(({ id }) => message === `abilities.${id} is on no unit, hero or item`))).toEqual([])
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

	it('has every ability of every hero do something to an enemy, or for its own', async () => {
		for (const { unit } of HEROES)
			for (const ability of unit.hero!.learns) {
				const { world, us, them } = await match(unit.id, unit.id === 'tidesworn' ? 'skyquiver' : 'tidesworn')
				const def = world.registry.ability(ability)
				const level = us.abilities.find(({ id }) => id === ability)!.level
				expect(level, ability).toBe(def.maxLevel)
				meet(world, us, them, def.target === 'none' ? 2.5 : Math.min(castRange(world, us, def, level), 6) - 1)
				order(world, [them], { type: 'hold' })
				us.health = us.maxHealth / 2
				const before = { them: them.health, us: us.health, at: us.pos.x }
				cast(world, us, ability, them)
				run(world, 2)
				const changed = them.health < before.them - 30 || us.health > before.us + 40 || Math.abs(us.pos.x - before.at) > 2 || them.buffs.length > 0 || hasBuff(us, 'rc.moonlit')
				expect(changed, ability).toBe(true)
				expect(us.abilities.find(({ id }) => id === ability)!.cooldown, ability).toBeGreaterThan(0)
				world.dispose()
			}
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
		expect(statsOf(world, us).abilityPower).toBe(60)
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
		world.kill([...world.entities.values()].find(({ def, owner }) => def.id === CORE && owner === SIDES.forsworn.keeper)!, us)
		run(world, 1)
		expect(world.winner).toBe(SIDES.sworn.team)
		world.dispose()
	})

	it('plays the same twice, and from a save', async () => {
		const make = async () => (await match('stormshepherd', 'palewing', 6)).world
		expect(await checkDeterminism(make, { ticks: 1800, from: 1000, rules: game })).toEqual({ twice: null, fromSave: null })
	})
})
