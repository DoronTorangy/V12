/** The heroes of the jungle place: one against one, what makes each of them itself, and a camp alone at level 2 */
import {
	applyBuff,
	checkRules,
	createWorldFromMap,
	type Entity,
	hasBuff,
	learn,
	MAP_CREEPS,
	setHeroLevel,
	spawnCamp,
	statsOf,
	summonsOf,
	type World
} from '@v12-engine/engine'
import { order, run } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'
import { HEROES } from '../src/centuries/heroes'
import { jungle } from '../src/centuries/heroes/jungle'
import { YOUNG } from '../src/centuries/heroes/rend'
import { CAMPS } from '../src/centuries/jungle'
import { laneMap } from '../src/centuries/maps/lane'
import { begin, heroOfPlayer } from '../src/centuries/match'
import { SIDES } from '../src/centuries/numbers'
import { TOWER } from '../src/centuries/units'
import { cast, everyAbilityWorks, game, match, meet, THEM, US } from './centuriesMatch'

const stacks = (one: Entity, buff: string) => one.buffs.find(({ id }) => id === buff)?.stacks ?? 0
const of = (world: World, type: string) => [...world.units.values()].filter((one) => one.alive && one.def.id === type)
const ready = (one: Entity, ability: string) => (one.abilities.find(({ id }) => id === ability)!.cooldown = 0)
const walk = (world: World, one: Entity, x: number, z = 22) => order(world, [one], { type: 'move', point: { x, z } })
const hold = (world: World, one: Entity) => order(world, [one], { type: 'hold' })
/** One of the other side's waves, standing where it is put */
const minion = (world: World, x: number, z: number) => {
	const one = world.spawn('shoalguard', SIDES.forsworn.keeper, { x, z })
	hold(world, one)
	return one
}

describe('The heroes of the jungle place', () => {
	everyAbilityWorks(jungle)
})

describe('What they are made of', () => {
	it('says nothing the rules of the game do not know', () => {
		const own = new RegExp(jungle.flatMap(({ unit, abilities }) => [unit.id, ...abilities.map(({ id }) => id)]).join('|'))
		expect(checkRules(game).filter((one) => own.test(JSON.stringify(one)))).toEqual([])
	})

	it('shares no buff with another hero by mistake', () => {
		const all = HEROES.flatMap(({ unit, buffs }) => buffs.map(({ id }) => ({ id, of: unit.id })))
		const mine = new Set(jungle.map(({ unit }) => unit.id))
		for (const { id, of } of all.filter((one) => mine.has(one.of)))
			expect([id, ...all.filter((one) => one.id === id && one.of !== of).map((one) => one.of)]).toEqual([id])
	})

	it.each(jungle.map(({ unit }) => [unit.name, unit.id]))('%s plays the same twice', async (_name, id) => {
		const play = async () => {
			const { world, us, them } = await match(id, 'tidesworn')
			meet(world, us, them, 4)
			for (const ability of us.def.hero!.learns) {
				cast(world, us, ability, them)
				run(world, 1.5)
				us.mana = us.maxMana
			}
			const end = [...world.units.values()].map((one) => [one.def.id, one.pos.x, one.pos.z, one.health])
			world.dispose()
			return end
		}
		expect(await play()).toEqual(await play())
	})
})

describe('Bram', () => {
	it('is faster the longer he walks, and spends it on one blow that slows', async () => {
		const { world, us, them } = await match('herdfather')
		meet(world, us, them, 20)
		hold(world, them)
		const before = statsOf(world, us).moveSpeed
		walk(world, us, 62)
		run(world, 3.5)
		expect(stacks(us, 'rc.longroad')).toBeGreaterThan(8)
		expect(statsOf(world, us).moveSpeed).toBeGreaterThan(before * 1.2)
		order(world, [us], { type: 'attack', target: them.id })
		run(world, 2, () => hasBuff(them, 'rc.slowed'))
		expect(hasBuff(them, 'rc.slowed')).toBe(true)
		expect(stacks(us, 'rc.longroad')).toBeLessThan(2)
		world.dispose()
	})

	it('loses his run standing still', async () => {
		const { world, us, them } = await match('herdfather')
		meet(world, us, them, 30)
		walk(world, us, 50)
		run(world, 2)
		expect(stacks(us, 'rc.longroad')).toBeGreaterThan(3)
		hold(world, us)
		run(world, 1.5)
		expect(hasBuff(us, 'rc.longroad')).toBe(false)
		world.dispose()
	})

	it('heals on his moss and not beside it', async () => {
		const { world, us, them } = await match('herdfather')
		meet(world, us, them, 30)
		us.health = 500
		cast(world, us, 'gravemoss', us)
		run(world, 2)
		const on = us.health - 500
		walk(world, us, us.pos.x - 6)
		run(world, 2.2)
		us.health = 500
		run(world, 1.5)
		expect(on).toBeGreaterThan(60)
		expect(us.health - 500).toBeLessThan(on / 3)
		world.dispose()
	})

	it('sends seven rams abreast, and nobody is run down twice', async () => {
		const { world, us, them } = await match('herdfather')
		meet(world, us, them, 8)
		hold(world, them)
		// between two rams, and out by the last of them
		world.place(them, { x: them.pos.x, z: 22.7 })
		const aside = minion(world, 60, 26)
		const before = them.health
		cast(world, us, 'stampede', { pos: { x: 60, z: 22 } } as Entity)
		run(world, 2, () => world.missiles.length > 0)
		expect(world.missiles).toHaveLength(7)
		run(world, 2)
		const once = (360 + statsOf(world, us).attackDamage * 0.4) / (1 + statsOf(world, them).armor / 100)
		expect(before - them.health).toBeGreaterThan(once * 0.8)
		expect(before - them.health).toBeLessThan(once * 1.2)
		expect(aside.health).toBeLessThan(aside.maxHealth)
		world.dispose()
	})
})

describe('Ashka', () => {
	it('stores heat out of fights, and her first blows spend it', async () => {
		const { world, us, them } = await match('cinderhart', 'tidesworn')
		meet(world, us, them, 30)
		run(world, 12)
		expect(stacks(us, 'rc.coals')).toBe(4)
		meet(world, us, them, 2)
		hold(world, them)
		applyBuff(world, them, 'rc.stunned', 5)
		us.health = 800
		order(world, [us], { type: 'attack', target: them.id })
		run(world, 2, () => stacks(us, 'rc.coals') < 4)
		expect(stacks(us, 'rc.coals')).toBe(3)
		expect(hasBuff(them, 'rc.alight')).toBe(true)
		expect(us.health).toBeGreaterThan(800)
		world.dispose()
	})

	it('slows with her quills only whoever burns already', async () => {
		const { world, us, them } = await match('cinderhart', 'tidesworn')
		meet(world, us, them, 5)
		hold(world, them)
		cast(world, us, 'burntquills', them)
		run(world, 1, () => hasBuff(them, 'rc.alight'))
		expect([hasBuff(them, 'rc.alight'), hasBuff(them, 'rc.scorched')]).toEqual([true, false])
		ready(us, 'burntquills')
		cast(world, us, 'burntquills', them)
		run(world, 1, () => hasBuff(them, 'rc.scorched'))
		expect(hasBuff(them, 'rc.scorched')).toBe(true)
		world.dispose()
	})

	it('gets up once from falling in her fire, with a third of her health', async () => {
		const { world, us, them } = await match('cinderhart', 'tidesworn')
		meet(world, us, them, 10)
		cast(world, us, 'phoenixfire', us)
		run(world, 1, () => hasBuff(us, 'rc.aflame'))
		world.damage(us, 99999, them, { damageType: 'true' })
		expect(us.alive).toBe(true)
		expect(us.health / us.maxHealth).toBeCloseTo(1 / 3, 1)
		run(world, 1)
		world.damage(us, 99999, them, { damageType: 'true' })
		expect(us.alive).toBe(false)
		world.dispose()
	})
})

describe('Vesh', () => {
	it('sees whoever is badly hurt through the dark, and nobody else', async () => {
		const { world, us, them } = await match('silkreaver')
		meet(world, us, them, 15.5)
		run(world, 1)
		const { team } = world.player(US)
		// (out of her own sight, and of every tower's)
		world.place(us, { x: 50, z: 22 })
		world.place(them, { x: 65.5, z: 22 })
		hold(world, them)
		hold(world, us)
		run(world, 1)
		expect(world.isVisibleTo(them, team)).toBe(false)
		them.health = them.maxHealth * 0.3
		run(world, 0.5)
		expect(world.isVisibleTo(them, team)).toBe(true)
		them.health = them.maxHealth
		run(world, 1)
		expect(world.isVisibleTo(them, team)).toBe(false)
		world.dispose()
	})

	it('cuts deeper whoever stands alone', async () => {
		const lost = async (company: boolean) => {
			const { world, us, them } = await match('silkreaver')
			meet(world, us, them, 2.5)
			hold(world, them)
			hold(world, us)
			if (company) minion(world, them.pos.x + 2.5, 24)
			const before = them.health
			cast(world, us, 'drawnblades', them)
			run(world, 0.7)
			world.dispose()
			return before - them.health
		}
		const [alone, among] = [await lost(true), await lost(false)]
		expect(among).toBeGreaterThan(alone * 1.4)
	})

	it('cannot be touched in her Red Thread, and goes for the hero and not the wave', async () => {
		const { world, us, them } = await match('silkreaver')
		meet(world, us, them, 4)
		hold(world, them)
		const wave = [minion(world, 56, 24), minion(world, 57, 20)]
		const before = them.health
		cast(world, us, 'redthread', us)
		run(world, 1, () => hasBuff(us, 'rc.threading'))
		const own = us.health
		cast(world, them, 'breaker', us)
		run(world, 1.9)
		expect(us.health).toBeGreaterThanOrEqual(own)
		expect(before - them.health).toBeGreaterThan(200)
		expect(wave.every((one) => one.health === one.maxHealth)).toBe(true)
		world.dispose()
	})
})

describe('Ghesh', () => {
	it('bleeds whoever it cuts, up to four times', async () => {
		const { world, us, them } = await match('thornmantle', 'tidesworn')
		meet(world, us, them, 2)
		hold(world, them)
		order(world, [us], { type: 'attack', target: them.id })
		run(world, 7)
		expect(stacks(them, 'rc.venom')).toBe(4)
		world.dispose()
	})

	it('leaps through a wave and stops at the first hero', async () => {
		const { world, us, them } = await match('thornmantle', 'tidesworn')
		meet(world, us, them, 3.4)
		hold(world, them)
		const wave = minion(world, 56, 22)
		const at = them.pos.x
		cast(world, us, 'scythesnap', { pos: { x: us.pos.x + 5, z: 22 } } as Entity)
		run(world, 1, () => hasBuff(them, 'rc.rooted'))
		expect(hasBuff(them, 'rc.rooted')).toBe(true)
		run(world, 0.3)
		expect(us.pos.x).toBeLessThan(at)
		expect(wave.health).toBeLessThan(wave.maxHealth)
		world.dispose()
	})

	it('is a dead tree until it moves, and its first strike holds', async () => {
		const { world, us, them } = await match('thornmantle', 'tidesworn')
		meet(world, us, them, 6)
		hold(world, them)
		const { team } = world.player(THEM)
		cast(world, us, 'deadbranch', us)
		run(world, 1.5)
		expect(world.isVisibleTo(us, team)).toBe(false)
		expect(of(world, 'rc.deadtree')).toHaveLength(1)
		expect(world.isVisibleTo(of(world, 'rc.deadtree')[0], team)).toBe(true)
		// who walks by is let walk by
		world.place(them, { x: us.pos.x + 2.5, z: 22 })
		run(world, 2)
		expect([hasBuff(us, 'rc.deadbranch'), them.health]).toEqual([true, them.maxHealth])
		order(world, [us], { type: 'attack', target: them.id })
		run(world, 2, () => hasBuff(them, 'rc.rooted'))
		expect([hasBuff(them, 'rc.rooted'), hasBuff(us, 'rc.ambush')]).toEqual([true, false])
		run(world, 0.2)
		expect(hasBuff(us, 'rc.deadbranch')).toBe(false)
		expect(of(world, 'rc.deadtree')).toHaveLength(0)
		world.dispose()
	})

	it('is found out by walking, by being hurt, and when its tree is cut down', async () => {
		const { world, us, them } = await match('thornmantle', 'tidesworn')
		meet(world, us, them, 30)
		for (const ends of [
			() => walk(world, us, us.pos.x - 3),
			() => world.damage(us, 20, them),
			() => world.damage(of(world, 'rc.deadtree')[0], 20, them)
		]) {
			ready(us, 'deadbranch')
			us.mana = us.maxMana
			cast(world, us, 'deadbranch', us)
			run(world, 1)
			expect(hasBuff(us, 'rc.deadbranch')).toBe(true)
			ends()
			run(world, 0.5)
			expect(hasBuff(us, 'rc.deadbranch')).toBe(false)
			run(world, 3)
			expect([hasBuff(us, 'rc.ambush'), of(world, 'rc.deadtree').length]).toEqual([false, 0])
		}
		world.dispose()
	})

	it('leaves a husk that looks as it does, and runs unseen', async () => {
		const { world, us, them } = await match('thornmantle', 'tidesworn')
		meet(world, us, them, 5)
		hold(world, them)
		us.health = 700
		cast(world, us, 'shedhusk', us)
		world.step()
		walk(world, us, 40)
		run(world, 0.5)
		const [husk] = of(world, 'rc.ghesh.skin')
		expect(husk.likeness).toEqual({ type: 'thornmantle', owner: US })
		expect(husk.maxHealth).toBe(us.maxHealth)
		expect(husk.health).toBeCloseTo(700, -1)
		const { team } = world.player(THEM)
		expect([world.isVisibleTo(us, team), world.isVisibleTo(husk, team)]).toEqual([false, true])
		run(world, 4)
		expect(of(world, 'rc.ghesh.skin')).toHaveLength(0)
		world.dispose()
	})

	it('hurts at the thorns, in and out, and not between them', async () => {
		const { world, us, them } = await match('thornmantle', 'tidesworn')
		meet(world, us, them, 6)
		hold(world, them)
		them.health = them.maxHealth
		cast(world, us, 'thicket', them)
		run(world, 1.2)
		expect(them.health).toBe(them.maxHealth)
		walk(world, them, them.pos.x + 7)
		run(world, 1.7)
		const out = them.maxHealth - them.health
		expect(out).toBeGreaterThan(100)
		expect(hasBuff(them, 'rc.thorned')).toBe(true)
		world.place(them, { x: 59, z: 22 })
		run(world, 0.2)
		expect(them.maxHealth - them.health).toBeGreaterThan(out * 1.7)
		world.dispose()
	})
})

describe('Mother Rend', () => {
	it('has young of what she kills, three at most, as strong as she is', async () => {
		const { world, us, them } = await match('motherrend', 'tidesworn')
		meet(world, us, them, 40)
		for (let i = 0; i < 30; i++) {
			world.kill(minion(world, 45, 22), us)
			world.step()
		}
		const young = summonsOf(world, us)
		expect(young).toHaveLength(3)
		expect(young[0].def.id).toBe(YOUNG)
		expect(young[0].health).toBeGreaterThan(400)
		walk(world, us, 30)
		run(world, 5)
		for (const one of summonsOf(world, us)) expect(Math.abs(one.pos.x - us.pos.x)).toBeLessThan(5)
		world.dispose()
	})

	it('takes her young along on her ribs', async () => {
		const { world, us, them } = await match('motherrend', 'tidesworn')
		meet(world, us, them, 30)
		cast(world, us, 'thelitter', us)
		run(world, 0.8)
		expect(of(world, YOUNG)).toHaveLength(6)
		expect(of(world, YOUNG).every((one) => hasBuff(one, 'rc.mothered'))).toBe(true)
		const was = us.pos.x
		cast(world, us, 'ribstride', them)
		run(world, 0.65)
		expect(us.pos.x - was).toBeGreaterThan(4)
		for (const one of of(world, YOUNG)) expect(Math.abs(one.pos.x - us.pos.x)).toBeLessThan(3.5)
		world.dispose()
	})

	it('has a child find its way out of who carries one, dead or alive', async () => {
		const { world, us, them } = await match('motherrend', 'tidesworn')
		meet(world, us, them, 5)
		hold(world, them)
		hold(world, us)
		cast(world, us, 'withchild', them)
		run(world, 3)
		expect([hasBuff(them, 'rc.carrying'), of(world, YOUNG).length]).toEqual([true, 0])
		run(world, 2)
		expect(of(world, YOUNG)).toHaveLength(1)
		ready(us, 'withchild')
		cast(world, us, 'withchild', them)
		run(world, 1)
		world.kill(them, us)
		run(world, 0.2)
		expect(of(world, YOUNG)).toHaveLength(2)
		world.dispose()
	})

	it('has whoever heard her scream hurt more by everything', async () => {
		const { world, us, them } = await match('motherrend', 'tidesworn')
		meet(world, us, them, 4)
		hold(world, them)
		const before = statsOf(world, them).incomingDamage
		cast(world, us, 'heartscream', them)
		run(world, 1, () => hasBuff(them, 'rc.rent'))
		expect(statsOf(world, them).incomingDamage).toBeCloseTo(before + 0.19)
		world.dispose()
	})
})

/** What each learns first, and uses whenever it is ready; who leaps does so only at who is there already */
const FIRST: Record<string, [string, string]> = {
	herdfather: ['gravemoss', 'antlertoss'],
	cinderhart: ['heartfire', 'burntquills'],
	silkreaver: ['drawnblades', 'webline'],
	thornmantle: ['scythesnap', 'deadbranch'],
	motherrend: ['withchild', 'heartscream']
}

describe('A camp alone at level 2', () => {
	it.each(jungle.flatMap(({ unit }) => (['hangingWood', 'digger'] as const).map((camp) => [unit.name, unit.id, camp] as const)))(
		'%s (%s) clears %s',
		async (_name, id, kind) => {
			const map = laneMap()
			// (no tower of theirs to do the work)
			map.objects = map.objects.filter(({ type }) => type !== TOWER)
			const world = await createWorldFromMap({ map, rules: game, seed: 3, creeps: true })
			begin(world, { [US]: { hero: id }, [THEM]: { hero: 'tidesworn' } })
			const us = heroOfPlayer(world, US)!
			setHeroLevel(world, us, 2)
			for (const ability of FIRST[id]) learn(world, us, ability)
			world.place(us, { x: 50, z: 22 })
			us.health = us.maxHealth
			us.mana = us.maxMana
			// as they come to a camp: with coals, or as a tree that was there already
			run(world, 11)
			if (id === 'thornmantle') cast(world, us, 'deadbranch', us)
			run(world, 1)
			us.mana = us.maxMana
			const camp = spawnCamp(world, MAP_CREEPS, { x: 54, z: 22 }, [...CAMPS[kind]])
			const beasts = camp.members.map((member) => world.get(member)!)
			run(world, 90, () => {
				const next = beasts.find((one) => one.alive)
				if (!next || !us.alive) return true
				if (world.tick % 10 === 0) {
					const state = us.abilities.find((one) => FIRST[id].includes(one.id) && one.id !== 'deadbranch' && one.level > 0 && one.cooldown <= 0)
					const near = Math.abs(next.pos.x - us.pos.x) + Math.abs(next.pos.z - us.pos.z) < 3
					if (state && near && us.mana > 70) cast(world, us, state.id, next)
					else if (us.orders.length === 0) order(world, [us], { type: 'attack', target: next.id })
				}
				return false
			})
			expect(us.alive).toBe(true)
			expect(beasts.some((one) => one.alive)).toBe(false)
			world.dispose()
		}
	)
})
