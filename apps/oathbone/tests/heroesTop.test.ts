/** The heroes of the top place, one against one */
import {
	type AbilityAiView,
	applyBuff,
	checkRules,
	type Entity,
	type EntityState,
	hasBuff,
	missileHit,
	statsOf,
	summonsOf,
	type World
} from '@v12-engine/engine'
import { order, run } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'
import { GUARD } from '../src/centuries/heroes/aldrec'
import { SHARD } from '../src/centuries/heroes/corm'
import { CORAL, gap } from '../src/centuries/heroes/maren'
import { ANCHOR, anchorOf } from '../src/centuries/heroes/orsen'
import { top } from '../src/centuries/heroes/top'
import { SIDES } from '../src/centuries/numbers'
import { cast, everyAbilityWorks, game, match, meet, THEM, US } from './centuriesMatch'

const apart = (a: Entity, b: Entity) => Math.sqrt((a.pos.x - b.pos.x) ** 2 + (a.pos.z - b.pos.z) ** 2)
const still = (world: World, ...heroes: Entity[]) => heroes.forEach((hero) => order(world, [hero], { type: 'hold' }))
const cooldown = (hero: Entity, ability: string) => hero.abilities.find(({ id }) => id === ability)!.cooldown
/** So much health is missing of one after this was done to them */
function costs(one: Entity, what: () => void): number {
	one.health = one.maxHealth
	what()
	return one.maxHealth - one.health
}
/** Somebody of theirs who stands there and does nothing */
function post(world: World, x: number, z: number, type = 'clawtide', owner: number = SIDES.forsworn.keeper): Entity {
	const one = world.spawn(type, owner, { x, z })
	applyBuff(world, one, 'rc.stunned', 1000)
	world.step()
	return one
}

describe('The heroes of the top place', () => {
	// (both are ready again at once: seen to below)
	everyAbilityWorks(top, ['longthrust', 'through'])

	it('are written without anything odd in them', () => {
		const ours = top.flatMap(({ unit, abilities, buffs, units = [] }) => [unit, ...abilities, ...buffs, ...units].map(({ id }) => id))
		const said = checkRules(game).map(({ message }) => message)
		expect(said.filter((message) => ours.some((id) => message.includes(id)))).toEqual([])
	})
})

describe('The computer', () => {
	it.each(top.slice(1).map(({ unit }) => [unit.name, unit]))('knows when to use what %s has', async (_name, unit) => {
		const { world, us, them } = await match(unit.id, 'tidesworn')
		const view = (far: number) => {
			meet(world, us, them, far)
			const seen = ({ id, pos, def }: Entity) => ({ id, type: def.id, x: pos.x, z: pos.z }) as EntityState
			return unit.hero!.learns.map((id) => {
				const { ai, target } = world.registry.ability(id)
				const use = ai?.({ registry: world.registry, enemies: [seen(them)] } as unknown as AbilityAiView, seen(us), 1)
				// what is cast on the spot is cast where they stand
				if (use && target === 'none') expect(use.point.x).toBe(us.pos.x)
				if (use && target !== 'none') expect(use.target).toBe(them.id)
				return use
			})
		}
		// (King's Word is left to what the engine makes of it)
		for (const use of view(2)) if (use !== undefined) expect(use).toBeTruthy()
		for (const use of view(12)) expect(use ?? null).toBeNull()
		world.dispose()
	})
})

describe('Orsen', () => {
	it('drops the anchor ahead, and not round himself', async () => {
		const { world, us, them } = await match('tidesworn', 'skyquiver')
		meet(world, us, them, 4)
		still(world, us, them)
		const beside = post(world, us.pos.x - 1.5, 22)
		const was = beside.health
		// (pointed far beyond: it comes down no farther)
		order(world, [us], { type: 'cast', ability: 'breaker', point: { x: us.pos.x + 20, z: 22 } })
		const hurt = costs(them, () => run(world, 0.6))
		expect(hurt).toBeGreaterThan(80)
		expect(hasBuff(them, 'rc.stunned')).toBe(true)
		expect(beside.health).toBeGreaterThanOrEqual(was)
		expect(anchorOf(world, us)!.pos.x - us.pos.x).toBeCloseTo(ANCHOR.ahead, 1)
		run(world, 2.8)
		expect(anchorOf(world, us)).toBeUndefined()
		world.dispose()
	})

	it('hauls it back to where he is by then, over who is in between, and holds nobody by it', async () => {
		const { world, us, them } = await match('tidesworn', 'skyquiver')
		meet(world, us, them, 12)
		still(world, us, them)
		cast(world, us, 'breaker', them)
		run(world, 0.6)
		const anchor = anchorOf(world, us)!
		// he has walked away from it, and somebody stands in the middle
		world.place(us, { x: anchor.pos.x - 7, z: 22 })
		world.place(them, { x: anchor.pos.x - 1.5, z: 22 })
		world.step()
		const from = them.pos.x
		const hurt = costs(them, () => {
			order(world, [us], { type: 'cast', ability: 'breaker' })
			run(world, 0.7)
		})
		expect(hurt).toBeGreaterThan(50)
		expect(from - them.pos.x).toBeGreaterThan(2.5)
		expect(from - them.pos.x).toBeLessThan(4)
		expect(hasBuff(them, 'rc.stunned')).toBe(false)
		expect(anchorOf(world, us)).toBeUndefined()
		world.dispose()
	})

	it('sends a wave that comes back: who stepped aside is met by the ebb, and drawn in', async () => {
		const { world, us, them } = await match('tidesworn', 'skyquiver')
		meet(world, us, them, 7)
		still(world, us, them)
		cast(world, us, 'highwater', them)
		world.place(them, { x: them.pos.x, z: 28 })
		const flood = costs(them, () => run(world, 1.8))
		expect(flood).toBe(0)
		world.place(them, { x: us.pos.x + 7, z: 22 })
		world.step()
		const from = them.pos.x
		const ebb = costs(them, () => run(world, 2))
		expect(ebb).toBeGreaterThan(80)
		expect(from - them.pos.x).toBeGreaterThan(1.5)
		world.dispose()
	})
})

describe('Aldrec', () => {
	it('strikes harder and wider the less health he has', async () => {
		const { world, us, them } = await match('aldrec', 'tidesworn')
		meet(world, us, them, 2)
		const beside = post(world, them.pos.x + 0.4, 24.9, 'shoalguard')
		const blow = (share: number): [number, number] => {
			us.health = us.maxHealth * share
			them.health = them.maxHealth
			beside.health = beside.maxHealth
			still(world, them)
			order(world, [us], { type: 'attack', target: them.id })
			run(world, 4, () => them.health < them.maxHealth - 20)
			return [them.maxHealth - them.health, beside.maxHealth - beside.health]
		}
		const [whole, wide] = [blow(1), blow(0.1)]
		expect(wide[0]).toBeGreaterThan(whole[0] * 1.25)
		expect(whole[1]).toBe(0)
		expect(wide[1]).toBeGreaterThan(10)
		world.dispose()
	})

	it('hurts more with the outer edge of Keelcut, and is healed by it', async () => {
		const sweep = async (far: number) => {
			const { world, us, them } = await match('aldrec', 'tidesworn')
			meet(world, us, them, far)
			still(world, them)
			us.health = us.maxHealth / 2
			cast(world, us, 'keelcut', them)
			run(world, 0.9)
			const done = { hurt: them.maxHealth - them.health, healed: us.health - us.maxHealth / 2 }
			world.dispose()
			return done
		}
		const [near, edge] = [await sweep(1.8), await sweep(3.8)]
		expect(near.hurt).toBeGreaterThan(50)
		expect(edge.hurt).toBeGreaterThan(near.hurt * 1.3)
		expect(edge.healed).toBeGreaterThan(near.healed + 80)
	})

	it('calls two guards who fight, and all three are faster', async () => {
		const { world, us, them } = await match('aldrec', 'tidesworn')
		meet(world, us, them, 6)
		still(world, them)
		const was = statsOf(world, us).moveSpeed
		cast(world, us, 'kingsword', us)
		run(world, 1)
		const guards = summonsOf(world, us)
		expect(guards.map(({ def }) => def.id)).toEqual([GUARD, GUARD])
		expect(statsOf(world, us).moveSpeed).toBeCloseTo(was * 1.25, 1)
		for (const guard of guards) {
			expect(statsOf(world, guard).moveSpeed).toBeGreaterThan(5)
			expect(guard.health).toBeGreaterThan(700)
		}
		run(world, 10.5)
		expect(summonsOf(world, us)).toEqual([])
		world.dispose()
	})

	it('has whoever raises a hand in the hall kneel once, and lets who keeps still be', async () => {
		const { world, us, them } = await match('aldrec', 'tidesworn')
		// (pointed short: it stands as far ahead of him as ever)
		meet(world, us, them, 7)
		still(world, us, them)
		order(world, [us], { type: 'cast', ability: 'knee', point: { x: us.pos.x + 2, z: 22 } })
		const stillness = costs(them, () => run(world, 1.3))
		expect(stillness).toBe(0)
		expect(hasBuff(them, 'rc.kneeling')).toBe(false)
		expect(hasBuff(them, 'rc.inhall')).toBe(true)
		const raised = costs(them, () => {
			order(world, [them], { type: 'cast', ability: 'standfast' })
			run(world, 0.2)
		})
		expect(raised).toBeGreaterThan(200)
		expect(hasBuff(them, 'rc.kneeling')).toBe(true)
		// on their feet again, and the hall still stands: not twice
		run(world, 1.25)
		const again = costs(them, () => {
			order(world, [them], { type: 'cast', ability: 'breaker', point: us.pos })
			run(world, 0.3)
		})
		expect(again).toBe(0)
		expect(hasBuff(them, 'rc.kneeling')).toBe(false)
		world.dispose()
	})

	it('has who strikes a blow in the hall kneel, and nobody beside it', async () => {
		const { world, us, them } = await match('aldrec', 'tidesworn')
		meet(world, us, them, 2)
		still(world, us, them)
		cast(world, us, 'knee', them)
		run(world, 0.8)
		order(world, [them], { type: 'attack', target: us.id })
		run(world, 1.6, () => hasBuff(them, 'rc.kneeling'))
		expect(hasBuff(them, 'rc.kneeling')).toBe(true)
		world.dispose()

		const aside = await match('aldrec', 'tidesworn')
		meet(aside.world, aside.us, aside.them, 2)
		still(aside.world, aside.us, aside.them)
		cast(aside.world, aside.us, 'knee', aside.them)
		aside.world.place(aside.them, { x: aside.us.pos.x + 1, z: 26 })
		run(aside.world, 0.8)
		order(aside.world, [aside.them], { type: 'cast', ability: 'standfast' })
		run(aside.world, 0.4)
		expect(hasBuff(aside.them, 'rc.kneeling')).toBe(false)
		aside.world.dispose()
	})
})

describe('Maren', () => {
	it('hurts most with the point of the pike, and least up close', async () => {
		const { world, us, them } = await match('reefpiker', 'tidesworn')
		const blow = (edge: number): { hurt: number; slowed: boolean } => {
			meet(world, us, them, edge + us.def.radius + them.def.radius)
			still(world, them)
			for (const { id } of [...them.buffs]) if (id === 'rc.pricked') run(world, 1.2)
			const hurt = costs(them, () => {
				order(world, [us], { type: 'attack', target: them.id })
				run(world, 3, () => them.health < them.maxHealth - 15)
			})
			still(world, us)
			return { hurt, slowed: hasBuff(them, 'rc.pricked') }
		}
		const [point, close] = [blow(1.9), blow(0.3)]
		expect(point.slowed).toBe(true)
		expect(close.slowed).toBe(false)
		expect(point.hurt / close.hurt).toBeCloseTo(1.3 / 0.8, 1)
		world.dispose()
	})

	it('holds two Long Thrusts, each through everybody', async () => {
		const { world, us, them } = await match('reefpiker', 'tidesworn')
		// (out of reach of a plain attack)
		meet(world, us, them, 4)
		still(world, them)
		const behind = post(world, us.pos.x + 5.5, 22)
		const thrust = () => {
			const was = [them.health, behind.health]
			cast(world, us, 'longthrust', them)
			run(world, 0.4)
			// (or she walks up to them and strikes)
			still(world, us)
			run(world, 0.8)
			return [was[0] - them.health > 50, was[1] - behind.health > 50]
		}
		expect(thrust()).toEqual([true, true])
		expect(thrust()).toEqual([true, true])
		expect(us.abilities.find(({ id }) => id === 'longthrust')!.charges).toBe(0)
		world.dispose()
	})

	it('goes in splinters when the reef is broken, not when its time is up', async () => {
		const { world, us, them } = await match('reefpiker', 'tidesworn')
		meet(world, us, them, 3.6)
		still(world, us, them)
		cast(world, us, 'deadreef', us)
		run(world, 0.2)
		still(world, us)
		run(world, 0.1)
		expect(costs(them, () => world.damage(us, 50, undefined, { damageType: 'true' }))).toBe(0)
		expect(us.health).toBe(us.maxHealth)
		expect(costs(them, () => world.damage(us, 600, undefined, { damageType: 'true' }))).toBeGreaterThan(80)
		expect(hasBuff(us, 'rc.deadreef')).toBe(false)
		us.abilities.find(({ id }) => id === 'deadreef')!.cooldown = 0
		cast(world, us, 'deadreef', us)
		run(world, 0.2)
		still(world, us)
		const was = them.health
		expect(hasBuff(us, 'rc.deadreef')).toBe(true)
		run(world, 4)
		expect(hasBuff(us, 'rc.deadreef')).toBe(false)
		expect(them.health).toBeGreaterThanOrEqual(was)
		world.dispose()
	})

	it('grows a wall behind her that nobody walks through, for as long as the reef is on her', async () => {
		const { world, us, them } = await match('reefpiker', 'tidesworn')
		const pieces = () => [...world.entities.values()].filter((one) => one.alive && one.def.id === CORAL.unit)
		const chase = (seconds: number) => {
			const from = them.pos.x
			order(world, [them], { type: 'move', point: { x: us.pos.x + 2, z: 22 } })
			run(world, seconds)
			return them.pos.x - from
		}
		// they come at her from behind, and she looks the other way
		meet(world, us, them, 6)
		still(world, us, them)
		us.facing = Math.PI / 2
		world.place(them, { x: us.pos.x - 6, z: 22 })
		world.step()
		cast(world, us, 'deadreef', us)
		run(world, 0.2)
		still(world, us)
		expect(pieces()).toHaveLength(CORAL.pieces)
		for (const piece of pieces()) expect(Math.abs(us.pos.x - CORAL.back - piece.pos.x)).toBeLessThanOrEqual(0.5)
		order(world, [them], { type: 'move', point: { x: us.pos.x - 1, z: 22 } })
		run(world, 1.2)
		expect(them.pos.x).toBeLessThan(us.pos.x - CORAL.back)
		// broken: it falls, and the way is open
		world.damage(us, 900, undefined, { damageType: 'true' })
		run(world, 0.1)
		expect(pieces()).toEqual([])
		expect(chase(1)).toBeGreaterThan(1)
		world.dispose()
	})

	it('vaults over whoever is in the way', async () => {
		const { world, us, them } = await match('reefpiker', 'tidesworn')
		meet(world, us, them, 2)
		still(world, them)
		order(world, [us], { type: 'cast', ability: 'vault', point: { x: us.pos.x + 8, z: 22 } })
		const from = us.pos.x
		run(world, 0.8)
		expect(us.pos.x - from).toBeGreaterThan(4)
		expect(Math.abs(them.pos.z - 22)).toBeLessThan(0.3)
		world.dispose()
	})

	/** Her line two cells before her, and the other one three behind it */
	async function line() {
		const made = await match('reefpiker', 'tidesworn')
		const { world, us, them } = made
		meet(world, us, them, 5)
		still(world, us, them)
		order(world, [us], { type: 'cast', ability: 'saltmarsh', point: { x: us.pos.x + 2, z: 22 } })
		run(world, 1, () => us.has(gap))
		run(world, 0.1)
		return { ...made, at: us.get(gap)!.x }
	}

	it('throws back who walks over her line, each time, until it is gone', async () => {
		const { world, us, them, at } = await line()
		us.health = us.maxHealth
		order(world, [them], { type: 'move', point: { x: at - 8, z: 22 } })
		const hurt = costs(them, () => {
			let least = Infinity
			run(world, 3, () => ((least = Math.min(least, them.pos.x)), false))
			expect(least).toBeGreaterThan(at - 0.5)
		})
		expect(hurt).toBeGreaterThan(300)
		run(world, 4)
		expect(us.has(gap)).toBe(false)
		expect(them.pos.x).toBeLessThan(at - 2)
		world.dispose()
	})

	it('throws back who blinks over it, and lets walk round its end', async () => {
		const { world, them, at } = await line()
		world.place(them, { x: at - 1.5, z: 22 })
		run(world, 0.6)
		expect(them.pos.x).toBeGreaterThan(at + 1.5)
		const health = them.health
		for (const [x, z] of [
			[at + 1, 28.5],
			[at - 1, 28.5]
		]) {
			world.place(them, { x, z })
			run(world, 0.1)
		}
		expect(them.health).toBeGreaterThanOrEqual(health)
		expect(them.pos.x).toBeLessThan(at)
		world.dispose()
	})

	it('covers her own behind the line', async () => {
		const { world, us } = await line()
		expect(hasBuff(us, 'rc.behindthegap')).toBe(true)
		world.place(us, { x: us.pos.x + 4, z: 22 })
		run(world, 0.6)
		expect(hasBuff(us, 'rc.behindthegap')).toBe(false)
		world.dispose()
	})
})

describe('Corm', () => {
	it('loses a shard to a hard hit, and is healed by walking over it', async () => {
		const { world, us, them } = await match('glazewarden', 'tidesworn')
		meet(world, us, them, 14)
		still(world, us, them)
		const shards = () => world.find({ type: SHARD })
		world.damage(us, us.maxHealth * 0.02, them, { damageType: 'true' })
		expect(shards()).toHaveLength(0)
		world.damage(us, us.maxHealth * 0.5, them, { damageType: 'true' })
		world.damage(us, us.maxHealth * 0.1, them, { damageType: 'true' })
		expect(shards()).toHaveLength(1)
		run(world, 0.3)
		expect(shards()).toHaveLength(1)
		const was = us.health
		world.place(us, shards()[0].pos)
		run(world, 0.3)
		expect(shards()).toHaveLength(0)
		expect(us.health - was).toBeGreaterThan(us.maxHealth * 0.045)
		world.dispose()
	})

	it('has his shard kicked away by an enemy', async () => {
		const { world, us, them } = await match('glazewarden', 'tidesworn')
		meet(world, us, them, 14)
		still(world, us, them)
		world.damage(us, us.maxHealth * 0.5, them, { damageType: 'true' })
		const [piece] = world.find({ type: SHARD })
		run(world, 0.2)
		const was = us.health
		world.place(them, piece.pos)
		run(world, 0.2)
		expect(world.find({ type: SHARD })).toHaveLength(0)
		expect(us.health - was).toBeLessThan(us.maxHealth * 0.02)
		world.dispose()
	})

	it('brings the lid down just ahead, however far it is pointed, and the ground slows', async () => {
		const { world, us, them } = await match('glazewarden', 'tidesworn')
		meet(world, us, them, 3)
		still(world, them)
		order(world, [us], { type: 'cast', ability: 'lid', point: { x: us.pos.x + 15, z: 22 } })
		expect(costs(them, () => run(world, 0.6))).toBeGreaterThan(100)
		run(world, 1.2)
		expect(hasBuff(them, 'rc.slowed')).toBe(true)
		world.dispose()
	})

	it('rolls faster and faster, and takes the first hero along', async () => {
		const { world, us, them } = await match('glazewarden', 'tidesworn')
		meet(world, us, them, 5)
		still(world, them)
		const from = { us: us.pos.x, them: them.pos.x }
		cast(world, us, 'roll', them)
		const steps: number[] = []
		let last = us.pos.x
		run(world, 2.5, () => {
			if (us.pos.x - last > 0.05) steps.push(us.pos.x - last)
			last = us.pos.x
			return false
		})
		expect(steps[Math.floor(steps.length * 0.8)]).toBeGreaterThan(steps[0] * 2)
		expect(us.pos.x - from.us).toBeGreaterThan(8.5)
		expect(them.pos.x - from.them).toBeGreaterThan(4)
		expect(hasBuff(them, 'rc.stunned')).toBe(false)
		expect(hasBuff(them, 'rc.takenalong')).toBe(false)
		world.dispose()
	})

	it('stuns whom he rolls against a wall', async () => {
		const { world, us, them } = await match('glazewarden', 'tidesworn')
		world.place(us, { x: 56, z: 24 })
		world.place(them, { x: 56, z: 27 })
		world.step()
		still(world, them)
		cast(world, us, 'roll', them)
		let stunned = 0
		run(world, 2.5, () => ((stunned = Math.max(stunned, them.buffs.find(({ id }) => id === 'rc.stunned')?.remaining ?? 0)), false))
		// the whole second: being taken along is no hold of its own
		expect(stunned).toBeGreaterThan(0.9)
		expect(them.pos.z).toBeLessThan(31.5)
		expect(us.pos.z).toBeLessThan(them.pos.z)
		world.dispose()
	})

	it('carries an enemy where he walks', async () => {
		const { world, us, them } = await match('glazewarden', 'tidesworn')
		meet(world, us, them, 2)
		still(world, them)
		cast(world, us, 'takenin', them)
		run(world, 1, () => hasBuff(them, 'rc.takenin'))
		const from = them.pos.x
		order(world, [us], { type: 'move', point: { x: us.pos.x - 12, z: 22 } })
		run(world, 2.2)
		expect(from - them.pos.x).toBeGreaterThan(6)
		expect(apart(us, them)).toBeLessThan(0.5)
		run(world, 0.6)
		expect(hasBuff(them, 'rc.takenin')).toBe(false)
		world.dispose()
	})

	it('keeps an ally safe', async () => {
		const { world, us, them } = await match('glazewarden', 'tidesworn')
		meet(world, us, them, 8)
		const friend = world.spawn('skyquiver', US, { x: us.pos.x - 1.5, z: 22 })
		world.step()
		cast(world, us, 'takenin', friend)
		run(world, 1, () => hasBuff(friend, 'rc.sheltered'))
		expect(hasBuff(friend, 'rc.sheltered')).toBe(true)
		const was = friend.health
		world.damage(friend, 300, them)
		expect(friend.health).toBe(was)
		run(world, 2.7)
		expect(hasBuff(friend, 'rc.sheltered')).toBe(false)
		world.damage(friend, 300, them)
		expect(friend.health).toBeLessThan(was)
		world.dispose()
	})
})

describe('Liss', () => {
	it('goes through armor with every third attack, and slips aside', async () => {
		const { world, us, them } = await match('veildancer', 'tidesworn')
		meet(world, us, them, 2)
		still(world, them)
		const blows: number[] = []
		const places: number[] = []
		order(world, [us], { type: 'attack', target: them.id })
		them.health = them.maxHealth
		let was = them.health
		run(world, 8, () => {
			if (was - them.health > 20) {
				blows.push(was - them.health)
				places.push(us.pos.z)
			}
			was = them.health
			return blows.length === 4
		})
		expect(blows).toHaveLength(4)
		expect(blows[1]).toBeCloseTo(blows[0], 0)
		expect(blows[2]).toBeGreaterThan(blows[0] * 1.5)
		expect(blows[3]).toBeCloseTo(blows[0], 0)
		expect(Math.abs(places[1] - places[0])).toBeLessThan(0.2)
		expect(Math.abs(places[3] - places[2])).toBeGreaterThan(0.7)
		world.dispose()
	})

	it('dashes through, and is ready again only for one she has not cut', async () => {
		const { world, us, them } = await match('veildancer', 'tidesworn')
		meet(world, us, them, 3)
		still(world, them)
		const through = () => {
			const side = us.pos.x < them.pos.x
			const hurt = costs(them, () => {
				cast(world, us, 'through', them)
				run(world, 0.5)
			})
			still(world, us)
			expect(hurt).toBeGreaterThan(50)
			expect(us.pos.x < them.pos.x).toBe(!side)
		}
		through()
		expect(cooldown(us, 'through')).toBe(0)
		through()
		expect(cooldown(us, 'through')).toBeGreaterThan(4)
		world.dispose()
	})

	it('is touched by no attack behind the veil, and is healed by the first ability alone', async () => {
		const { world, us, them } = await match('veildancer', 'tidesworn')
		meet(world, us, them, 2.5)
		still(world, us, them)
		us.health = us.maxHealth / 2
		cast(world, us, 'drawnveil', us)
		run(world, 0.1)
		const was = us.health
		world.damage(us, 500, them, { attack: true })
		expect(us.health).toBe(was)
		// both the blow of it and the stun
		cast(world, them, 'breaker', us)
		run(world, 0.6)
		expect(us.health - was).toBeGreaterThan(180)
		expect(hasBuff(us, 'rc.stunned')).toBe(false)
		// the next one gets through
		expect(hasBuff(us, 'rc.drawnveil')).toBe(true)
		cast(world, them, 'standfast', us)
		run(world, 0.4)
		expect(hasBuff(us, 'rc.dared')).toBe(true)
		world.dispose()
	})

	it('sends two crescents out to her sides that come back to where she is by then', async () => {
		const { world, us, them } = await match('veildancer', 'tidesworn')
		const met: number[] = []
		world.events.on(missileHit, ({ target }) => void met.push(target.id))
		const sends = (walks: number) => {
			run(world, 9)
			meet(world, us, them, 12)
			still(world, us, them)
			// (somebody aside of her, somebody behind her)
			const aside = post(world, us.pos.x + 0.4, 22 + 2.4)
			const behind = post(world, us.pos.x - 2.5, 22)
			met.length = 0
			order(world, [us], { type: 'cast', ability: 'moontails', point: { x: us.pos.x + 4, z: 22 } })
			run(world, 0.4)
			expect(world.missiles.filter(({ ability }) => ability === 'moontails')).toHaveLength(2)
			if (walks) world.place(us, { x: us.pos.x - walks, z: 22 })
			// (and she stays there, rather than go for who is near)
			still(world, us)
			run(world, 2)
			expect(world.missiles.filter(({ ability }) => ability === 'moontails')).toHaveLength(0)
			for (const one of [aside, behind]) world.kill(one, undefined, false, 'removed')
			return [aside, behind].map(({ id }) => met.filter((one) => one === id).length)
		}
		expect(sends(0)).toEqual([1, 0])
		// gone back in the meantime, she brings both over who was behind her
		expect(sends(5)[1]).toBe(2)
		world.dispose()
	})

	it('cuts one who stands before her no oftener than twice with each crescent', async () => {
		const { world, us, them } = await match('veildancer', 'tidesworn')
		meet(world, us, them, 2)
		still(world, us, them)
		const cuts: number[] = []
		const off = world.events.on(missileHit, ({ missile }) => void cuts.push(missile.id))
		cast(world, us, 'moontails', them)
		run(world, 2)
		off?.()
		expect(cuts.length).toBeGreaterThanOrEqual(2)
		for (const id of new Set(cuts)) expect(cuts.filter((one) => one === id).length).toBeLessThanOrEqual(2)
		world.dispose()
	})

	it('dances with one alone: the others hurt the two much less', async () => {
		const { world, us, them } = await match('veildancer', 'tidesworn')
		meet(world, us, them, 2)
		still(world, us, them)
		const other = post(world, 60, 26, 'skyquiver', THEM)
		const hits = (target: Entity, source: Entity) => costs(target, () => world.damage(target, 100, source, { damageType: 'true' }))
		cast(world, us, 'onlydance', them)
		run(world, 1, () => hasBuff(us, 'rc.dancing'))
		expect(hasBuff(them, 'rc.danced')).toBe(true)
		expect(hits(them, us)).toBeCloseTo(120)
		expect(hits(us, them)).toBeCloseTo(120)
		expect(hits(us, other)).toBeCloseTo(35)
		// it is over for both as one of them falls
		world.kill(them, us)
		expect(hasBuff(us, 'rc.dancing')).toBe(false)
		expect(hits(us, other)).toBeCloseTo(100)
		world.dispose()
	})
})
