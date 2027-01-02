/** The heroes of the jungle place: one against one, what makes each of them itself, and a camp alone at level 2 */
import {
	applyBuff,
	checkRules,
	createWorldFromMap,
	type Entity,
	hasBuff,
	learn,
	notReady,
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
import { sticks } from '../src/centuries/heroes/vesh'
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
		const once = (330 + statsOf(world, us).attackDamage * 0.35) / (1 + statsOf(world, them).armor / 100)
		expect(before - them.health).toBeGreaterThan(once * 0.8)
		expect(before - them.health).toBeLessThan(once * 1.2)
		expect(aside.health).toBeLessThan(aside.maxHealth)
		world.dispose()
	})

	it('calls his herd back while it runs, half as hard, over whoever it has passed', async () => {
		const { world, us, them } = await match('herdfather')
		meet(world, us, them, 6)
		hold(world, them)
		const before = them.health
		cast(world, us, 'stampede', them)
		run(world, 2, () => world.missiles.length > 0)
		hold(world, us)
		run(world, 0.8)
		const first = before - them.health
		expect(first).toBeGreaterThan(0)
		cast(world, us, 'stampede', them)
		world.step()
		world.step()
		expect(world.missiles.every(({ dx }) => dx < 0)).toBe(true)
		run(world, 0.9)
		const second = before - first - them.health
		expect(second).toBeGreaterThan(first * 0.35)
		expect(second).toBeLessThan(first * 0.7)
		// (and home, where they are gone: no third time)
		run(world, 0.5)
		expect(world.missiles).toHaveLength(0)
		world.dispose()
	})

	it('sends a bellwether ahead: behind it nothing slows his own, and it butts the first hero', async () => {
		const { world, us, them } = await match('herdfather')
		meet(world, us, them, 12)
		hold(world, them)
		const wave = minion(world, 56, 22)
		const before = statsOf(world, us).moveSpeed
		applyBuff(world, us, 'rc.slowed', 5, them)
		cast(world, us, 'gatherhorn', them)
		run(world, 1, () => hasBuff(us, 'rc.mustered'))
		hold(world, us)
		expect(hasBuff(us, 'rc.slowed')).toBe(false)
		expect(statsOf(world, us).moveSpeed).toBeGreaterThan(before * 1.2)
		applyBuff(world, us, 'rc.slowed', 5, them)
		expect(hasBuff(us, 'rc.slowed')).toBe(false)
		const [at, health] = [them.pos.x, them.health]
		run(world, 3, () => them.health < health)
		expect(them.health).toBeLessThan(health)
		run(world, 0.4)
		expect(them.pos.x).toBeGreaterThan(at + 1)
		expect(wave.health).toBe(wave.maxHealth)
		expect(world.missiles).toHaveLength(0)
		run(world, 0.7)
		expect(hasBuff(us, 'rc.mustered')).toBe(false)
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

	it('pours fire where she points, as she walks, and turns it after them', async () => {
		const { world, us, them } = await match('cinderhart', 'tidesworn')
		meet(world, us, them, 3.5)
		hold(world, them)
		const behind = minion(world, 51.5, 22)
		cast(world, us, 'heartfire', them)
		run(world, 1, () => world.zones.length > 0)
		const [full, at] = [them.health, us.pos.z]
		walk(world, us, us.pos.x, 20)
		run(world, 0.6)
		expect(them.health).toBeLessThan(full)
		expect(hasBuff(them, 'rc.alight')).toBe(true)
		expect(hasBuff(behind, 'rc.alight')).toBe(false)
		expect(us.pos.z).toBeLessThan(at - 0.5)
		// (turned about: now it is the one behind her that burns)
		const turned = { type: 'aim', player: US, ability: 'heartfire', point: { ...behind.pos } }
		world.issue(turned as Parameters<World['issue']>[0])
		run(world, 0.5)
		expect(hasBuff(behind, 'rc.alight')).toBe(true)
		run(world, 1)
		expect([world.zones.length, hasBuff(us, 'rc.pouring')]).toEqual([0, false])
		world.dispose()
	})

	it('has her fire stopped by whoever stuns her', async () => {
		const { world, us, them } = await match('cinderhart', 'tidesworn')
		meet(world, us, them, 3.5)
		hold(world, them)
		cast(world, us, 'heartfire', them)
		run(world, 1, () => world.zones.length > 0)
		applyBuff(world, us, 'rc.stunned', 1, them)
		run(world, 0.1)
		expect(world.zones).toHaveLength(0)
		world.dispose()
	})

	it('leaves burning ground where she walks as a fire, and is at home on it', async () => {
		const { world, us, them } = await match('cinderhart', 'tidesworn')
		meet(world, us, them, 24)
		cast(world, us, 'phoenixfire', us)
		run(world, 1, () => hasBuff(us, 'rc.aflame'))
		us.health = 500
		walk(world, us, us.pos.x + 7)
		run(world, 1.4)
		const patches = world.zones.length
		expect(patches).toBeGreaterThan(3)
		// one of them where she set out: the other side's who steps on it burns
		world.place(them, { x: 44.2, z: 22 })
		hold(world, them)
		run(world, 0.4)
		expect(hasBuff(them, 'rc.alight')).toBe(true)
		const before = us.health
		walk(world, us, us.pos.x - 4)
		run(world, 1)
		expect(hasBuff(us, 'rc.ownfire')).toBe(true)
		expect(us.health).toBeGreaterThan(before + 20)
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

	/** Her, and two of theirs so far apart: one she cuts first, and one beside */
	const three = async (apart: number) => {
		const { world, us, them } = await match('silkreaver')
		meet(world, us, them, 4)
		const other = world.spawn('tidesworn', THEM, { x: them.pos.x, z: 22 - apart })
		for (const one of [them, other]) hold(world, one)
		world.step()
		return { world, us, them, other }
	}

	it('goes through whom she picks with her Red Thread, out of reach only as she cuts', async () => {
		const { world, us, them, other } = await three(4)
		const from = us.pos.x
		cast(world, us, 'redthread', them)
		run(world, 1, () => hasBuff(us, 'rc.threading'))
		const own = us.health
		world.damage(us, 100, them, { damageType: 'physical' })
		expect(hasBuff(us, 'rc.threading')).toBe(true)
		run(world, 0.35)
		// (through them, and out on the other side)
		expect(us.pos.x - from).toBeGreaterThan(4)
		expect([hasBuff(them, 'rc.onthread'), hasBuff(other, 'rc.onthread')]).toEqual([true, false])
		run(world, 0.3)
		expect(hasBuff(us, 'rc.threading')).toBe(false)
		cast(world, us, 'redthread', other)
		run(world, 0.5)
		expect([hasBuff(other, 'rc.onthread'), hasBuff(other, 'rc.threadline')]).toEqual([true, true])
		expect(own).toBeGreaterThan(0)
		world.dispose()
	})

	it('pulls the thread tight at the end, harder the farther apart they are, and not at all once she is dead', async () => {
		const pulled = async (apart: number, falls = false) => {
			const { world, us, them, other } = await three(4)
			for (const one of [them, other, them]) {
				cast(world, us, 'redthread', one)
				run(world, 0.55)
			}
			hold(world, us)
			world.place(us, { x: 50, z: 22 })
			world.place(them, { x: 58, z: 22 + apart / 2 })
			world.place(other, { x: 58, z: 22 - apart / 2 })
			const before = other.health
			if (falls) world.kill(us)
			run(world, 1.5)
			expect(hasBuff(other, 'rc.onthread')).toBe(false)
			const lost = before - other.health
			world.dispose()
			return lost
		}
		const [near, apart, none] = [await pulled(2), await pulled(8), await pulled(8, true)]
		expect(apart).toBeGreaterThan(near * 1.5)
		expect(none).toBeLessThanOrEqual(0)
	})

	it('sticks her line to an enemy, or to a wall, and to nothing else', async () => {
		const { world, us, them } = await match('silkreaver')
		meet(world, us, them, 5)
		for (const one of [us, them]) hold(world, one)
		const slings = (x: number, z: number) => {
			ready(us, 'webline')
			us.mana = us.maxMana
			world.place(us, { x: 50, z: 22 })
			world.step()
			cast(world, us, 'webline', { pos: { x, z } } as Entity)
			run(world, 0.9)
			return Math.sqrt((us.pos.x - 50) ** 2 + (us.pos.z - 22) ** 2)
		}
		world.place(them, { x: 70, z: 22 })
		expect(slings(54, 22)).toBeLessThan(0.1)
		let wall = 0
		for (let z = 22; z < world.terrain.depth && !wall; z += 0.5) if (sticks(world, { x: 50, z })) wall = z
		expect(wall).toBeGreaterThan(22)
		world.place(us, { x: 50, z: wall - 5 })
		world.step()
		ready(us, 'webline')
		cast(world, us, 'webline', { pos: { x: 50, z: wall } } as Entity)
		run(world, 0.9)
		expect(us.pos.z).toBeGreaterThan(wall - 2)
		// (beside them is near enough)
		world.place(them, { x: 54.5, z: 22 })
		const before = them.health
		slings(54, 23)
		expect(them.health).toBeLessThan(before - 50)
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

	it('steps into its thorns and out where it points, unseen, and only from beside them', async () => {
		const { world, us, them } = await match('thornmantle', 'tidesworn')
		meet(world, us, them, 7)
		for (const one of [us, them]) hold(world, one)
		const { team } = world.player(THEM)
		const ring = { x: us.pos.x + 3, z: 22 }
		cast(world, us, 'thicket', { pos: ring } as Entity)
		run(world, 1, () => world.zones.length > 0)
		const again = (x: number, z: number) => {
			world.issue({ type: 'cast', player: US, entities: [us.id], ability: 'thicket', point: { x, z } })
			run(world, 0.15)
		}
		// from the one side to the other, and out beyond the thorns
		again(ring.x + 6, 22)
		expect(us.pos.x).toBeGreaterThan(ring.x + 4)
		expect([world.isVisibleTo(us, team), hasBuff(us, 'rc.inhedge')]).toEqual([false, true])
		// and back in, on the inner side
		again(ring.x, 24)
		expect(Math.sqrt((us.pos.x - ring.x) ** 2 + (us.pos.z - 22) ** 2)).toBeLessThan(3.3)
		expect(us.pos.z).toBeGreaterThan(24)
		// in the middle it is too far from them
		world.place(us, ring)
		world.step()
		again(ring.x + 6, 22)
		expect(Math.abs(us.pos.x - ring.x)).toBeLessThan(0.5)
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

	it('runs on through the first she meets, and her ribs strike to both sides of it', async () => {
		const strides = async (somebody: boolean) => {
			const { world, us, them } = await match('motherrend', 'tidesworn')
			meet(world, us, them, 3)
			const beside = [2, -2].map((z) => world.spawn('tidesworn', THEM, { x: them.pos.x, z: 22 + z }))
			for (const one of [us, them, ...beside]) hold(world, one)
			if (!somebody) world.place(them, { x: 70, z: 22 })
			world.step()
			const was = us.pos.x
			const before = beside.map(({ health }) => health)
			cast(world, us, 'ribstride', { pos: { x: us.pos.x + 5, z: 22 } } as Entity)
			run(world, 0.8)
			const lost = beside.map(({ health }, i) => before[i] - health)
			const went = us.pos.x - was
			world.dispose()
			return { lost, went }
		}
		const [through, past] = [await strides(true), await strides(false)]
		expect(through.went).toBeGreaterThan(past.went + 1.5)
		for (const lost of through.lost) expect(lost).toBeGreaterThan(50)
		for (const lost of past.lost) expect(lost).toBeLessThanOrEqual(0)
	})

	it('sends all her young at the one she points at', async () => {
		const { world, us, them } = await match('motherrend', 'tidesworn')
		meet(world, us, them, 7)
		for (const one of [us, them]) hold(world, one)
		cast(world, us, 'thelitter', us)
		run(world, 0.9)
		expect(of(world, YOUNG)).toHaveLength(6)
		const before = them.health
		world.issue({ type: 'cast', player: US, entities: [us.id], ability: 'thelitter', target: them.id })
		run(world, 0.8)
		for (const one of of(world, YOUNG)) expect(Math.sqrt((one.pos.x - them.pos.x) ** 2 + (one.pos.z - them.pos.z) ** 2)).toBeLessThan(2.5)
		expect(before - them.health).toBeGreaterThan(50)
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
		expect(statsOf(world, them).incomingDamage).toBeCloseTo(before + 0.16)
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
					if (state && near && !notReady(world, us, world.registry.ability(state.id))) cast(world, us, state.id, next)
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
