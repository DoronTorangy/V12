/** The heroes of the bottom place, one against one */
import { applyBuff, type Entity, hasBuff, launchMissile, removeBuff, type World } from '@v12-engine/engine'
import { order, run } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'
import { bottom } from '../src/centuries/heroes/bottom'
import { barrelsOf } from '../src/centuries/heroes/cobb'
import { bigger } from '../src/centuries/heroes/harrow'
import { breath, CLOSE, TRAP } from '../src/centuries/heroes/josk'
import { cast, everyAbilityWorks, match, meet, THEM, US } from './centuriesMatch'

/** A match of one of them against Orsen, who stands still so far away */
async function against(ours: string, apart: number, level?: number) {
	const made = await match(ours, 'tidesworn', level)
	meet(made.world, made.us, made.them, apart)
	order(made.world, [made.them], { type: 'hold' })
	return made
}
const stacks = (one: Entity, buff: string) => one.buffs.find(({ id }) => id === buff)?.stacks ?? 0
const cooldownOf = (one: Entity, ability: string) => one.abilities.find(({ id }) => id === ability)!.cooldown
const attack = (world: World, one: Entity, target: Entity) => order(world, [one], { type: 'attack', target: target.id })
/** What something takes off somebody made whole before it */
function hurt(world: World, one: Entity, seconds: number, doing: () => void): number {
	one.health = one.maxHealth
	doing()
	let least = one.health
	run(world, seconds, () => ((least = Math.min(least, one.health)), false))
	return one.maxHealth - least
}
/** Another enemy hero, put down for the test */
const another = (world: World, x: number, z: number) => world.spawn('palewing', THEM, { x, z })

describe('The heroes of the bottom place', () => {
	// without a tooth in anybody Grin's last does nothing
	everyAbilityWorks(bottom, ['everylasttooth'])
})

describe('Harrow', () => {
	it('hits harder the more health an enemy can have', async () => {
		const { world, us, them } = await against('whalebane', 4)
		const small = another(world, 56, 30)
		const dealt = (one: Entity) => {
			one.health = one.maxHealth
			// true damage by an iron: nothing but the passive changes it
			world.damage(one, 100, us, { attack: true, damageType: 'true' })
			return one.maxHealth - one.health
		}
		expect(dealt(them)).toBeCloseTo(100 * (1 + bigger(them.maxHealth)), 3)
		expect(dealt(them)).toBeGreaterThan(dealt(small))
		expect(bigger(400)).toBe(0)
		expect(bigger(10000)).toBe(0.3)
		world.dispose()
	})

	it('throws the next iron at once after a roll, and it bleeds once', async () => {
		const { world, us, them } = await against('whalebane', 4)
		attack(world, us, them)
		run(world, 3, () => world.projectiles.length > 0)
		cast(world, us, 'sealegs', them)
		world.step()
		attack(world, us, them)
		// far less than the time between two of his irons
		expect(run(world, 1.2, () => hasBuff(them, 'rc.bleeding'))).toBeLessThan(1.1)
		expect(hasBuff(them, 'rc.bleeding')).toBe(true)
		expect(hasBuff(us, 'rc.sealegs')).toBe(false)
		world.dispose()
	})

	it('drags the first hero to his feet', async () => {
		const { world, us, them } = await against('whalebane', 7)
		cast(world, us, 'reelin', them)
		run(world, 1.6)
		expect(them.pos.x - us.pos.x).toBeLessThan(2)
		world.dispose()
	})

	it('has the last iron hurt more the less health is left', async () => {
		const { world, us, them } = await against('whalebane', 8)
		const shoot = (health: number) => {
			us.abilities.find(({ id }) => id === 'lastiron')!.cooldown = 0
			us.mana = us.maxMana
			them.health = health
			cast(world, us, 'lastiron', them)
			order(world, [us], { type: 'hold' }, true)
			run(world, 2, () => them.health < health - 50)
			return health - them.health
		}
		const whole = shoot(them.maxHealth)
		expect(whole).toBeGreaterThan(100)
		expect(shoot(them.maxHealth * 0.5)).toBeGreaterThan(whole * 1.3)
		world.dispose()
	})
})

describe('Cobb', () => {
	it('shoots twice, loads, and shoots again', async () => {
		const { world, us, them } = await against('slagbarrel', 3)
		const shots: number[] = []
		attack(world, us, them)
		let flying = 0
		run(world, 6, () => {
			if (world.projectiles.length > flying) shots.push(world.time)
			flying = world.projectiles.length
			return shots.length === 3
		})
		expect(shots).toHaveLength(3)
		expect(shots[2] - shots[1]).toBeGreaterThan((shots[1] - shots[0]) * 1.3)
		world.dispose()
	})

	it('hits with more of the spray up close', async () => {
		const shot = async (apart: number) => {
			const { world, us, them } = await against('slagbarrel', apart)
			const dealt = hurt(world, them, 3, () => {
				attack(world, us, them)
				run(world, 2, () => world.projectiles.length > 0)
				order(world, [us], { type: 'hold' })

				applyBuff(world, us, 'rc.stunned', 3)
			})
			world.dispose()
			return dealt
		}
		const [near, far] = [await shot(1.4), await shot(5.4)]
		expect(far).toBeGreaterThan(20)
		expect(near).toBeGreaterThan(far * 2)
	})

	it('pushes them and himself apart, and loads after it', async () => {
		const { world, us, them } = await against('slagbarrel', 2.5)
		const [mine, theirs] = [us.pos.x, them.pos.x]
		cast(world, us, 'bothatonce', them)
		// (he walks after them again once he is down)
		let [back, loads] = [0, false]
		run(world, 0.7, () => ((back = Math.max(back, mine - us.pos.x)), (loads ||= hasBuff(us, 'rc.loading')), false))
		expect(back).toBeGreaterThan(1.8)
		expect(them.pos.x).toBeGreaterThan(theirs + 1.8)
		expect(loads).toBe(true)
		world.dispose()
	})

	it('has both full again after his dash', async () => {
		const { world, us, them } = await against('slagbarrel', 4)
		run(world, 0.4)
		cast(world, us, 'bothatonce', them)
		run(world, 0.5)
		expect(barrelsOf(us)).toBe(0)
		cast(world, us, 'loadontherun', them)
		run(world, 0.3)
		expect(barrelsOf(us)).toBe(2)
		expect(hasBuff(us, 'rc.loading')).toBe(false)
		world.dispose()
	})

	it('never loads with the keg, and shoots through to who stands behind', async () => {
		const { world, us, them } = await against('slagbarrel', 2)
		const behind = another(world, them.pos.x + 2, them.pos.z)
		order(world, [behind], { type: 'hold' })
		const before = behind.health
		attack(world, us, them)
		run(world, 1)
		expect(behind.health).toBeGreaterThanOrEqual(before)
		cast(world, us, 'wholekeg', us)
		run(world, 0.5)
		attack(world, us, them)
		let loaded = false
		run(world, 4, () => ((loaded ||= hasBuff(us, 'rc.loading')), false))
		expect(loaded).toBe(false)
		expect(behind.health).toBeLessThan(before - 50)
		world.dispose()
	})
})

describe('Josk', () => {
	it('hits twice as hard with every fourth shot', async () => {
		const { world, us, them } = await against('hawkflint', 7)
		const shots: number[] = []
		let flying = 0
		attack(world, us, them)
		run(world, 16, () => {
			them.health = them.maxHealth
			if (world.projectiles.length > flying) shots.push(world.projectiles[0].damage)
			flying = world.projectiles.length
			return shots.length === 5
		})
		expect(shots.map((shot) => Math.round((shot / shots[0]) * 10) / 10)).toEqual([1, 1, 1, 2, 1])
		world.dispose()
	})

	it('has a bullet hurt more the farther it flew', async () => {
		const shot = async (apart: number) => {
			const { world, us, them } = await against('hawkflint', apart)
			cast(world, us, 'longshot', them)
			run(world, 2, () => them.health < them.maxHealth)
			const dealt = them.maxHealth - them.health
			world.dispose()
			return dealt
		}
		expect(await shot(12)).toBeGreaterThan((await shot(2)) * 1.3)
	})

	it('is unseen under the blanket until somebody comes close, and until he moves', async () => {
		const { world, us, them } = await against('hawkflint', 7)
		const team = world.player(THEM).team
		run(world, 0.5)
		expect(world.isVisibleTo(us, team)).toBe(true)
		cast(world, us, 'blanket', us)
		run(world, 2)
		expect(hasBuff(us, 'rc.blanket')).toBe(true)
		// nor does he shoot at who stands in his reach
		expect(world.projectiles).toHaveLength(0)
		expect(world.isVisibleTo(us, team)).toBe(false)
		world.place(them, { x: us.pos.x + CLOSE, z: us.pos.z })
		run(world, 0.3)
		expect(world.isVisibleTo(us, team)).toBe(true)
		world.place(them, { x: us.pos.x + 7, z: us.pos.z })
		run(world, 0.6)
		expect(world.isVisibleTo(us, team)).toBe(false)
		order(world, [us], { type: 'move', point: { x: us.pos.x - 3, z: us.pos.z } })
		run(world, 0.6)
		expect(hasBuff(us, 'rc.blanket')).toBe(false)
		world.dispose()
	})

	it('has the blanket off as he shoots', async () => {
		const { world, us, them } = await against('hawkflint', 6)
		cast(world, us, 'blanket', us)
		run(world, 1)
		attack(world, us, them)
		run(world, 3, () => world.projectiles.length > 0)
		expect(hasBuff(us, 'rc.blanket')).toBe(false)
		world.dispose()
	})

	it('sets a trap that is unseen, stops nothing that flies, and holds and shows who steps in it', async () => {
		const { world, us, them } = await against('hawkflint', 12)
		const theirs = world.player(THEM).team
		order(world, [us], { type: 'cast', ability: 'burrtrap', point: { x: us.pos.x + 4, z: us.pos.z } })
		run(world, 1.5)
		const trap = [...world.units.values()].find(({ def }) => def.id === TRAP)!
		expect(world.isVisibleTo(trap, theirs)).toBe(false)
		// a minion walks over it
		const minion = world.spawn('gustcleaver', THEM, { ...trap.pos })
		run(world, 0.3)
		expect(trap.alive).toBe(true)
		world.kill(minion)
		const [missile] = launchMissile(
			{ world, caster: them, ability: world.registry.ability('hawser'), level: 1, point: { ...trap.pos } },
			{ type: 'missile', speed: 20, distance: 9, pierce: false, effects: [{ type: 'damage', amount: 1 }] }
		)
		run(world, 0.44)
		expect(missile.hit.has(trap.id)).toBe(false)
		order(world, [us], { type: 'hold' })
		world.place(them, { ...trap.pos })
		run(world, 0.3)
		expect(hasBuff(them, 'rc.rooted')).toBe(true)
		expect(trap.alive).toBe(false)
		// out of everybody's sight he is seen all the same
		world.place(them, { x: 100, z: 22 })
		run(world, 0.5)
		expect(world.isVisibleTo(them, world.player(US).team)).toBe(true)
		world.dispose()
	})

	it('aims for a second and a half in sight of everybody, and hits whom it was meant for', async () => {
		const { world, us, them } = await against('hawkflint', 15)
		world.reveal(world.player(US).team, them.pos, 3, 10)
		run(world, 0.5)
		const dealt = hurt(world, them, 1.3, () => cast(world, us, 'onebreath', them))
		expect(dealt).toBe(0)
		expect(us.get(breath)?.target).toBe(them.id)
		expect(world.isVisibleTo(us, world.player(THEM).team)).toBe(true)
		run(world, 0.8)
		expect(them.health).toBeLessThan(them.maxHealth - 150)
		expect(us.has(breath)).toBe(false)
		world.dispose()
	})

	it('has whoever steps into the line take the bullet', async () => {
		const { world, us, them } = await against('hawkflint', 15)
		world.reveal(world.player(US).team, them.pos, 3, 10)
		run(world, 0.5)
		const friend = another(world, 56, 27)
		cast(world, us, 'onebreath', them)
		run(world, 1)
		world.place(friend, { x: 56, z: 22.4 })
		order(world, [friend], { type: 'hold' })
		them.health = them.maxHealth
		friend.health = friend.maxHealth
		run(world, 1.1)
		expect(friend.health).toBeLessThan(friend.maxHealth - 150)
		expect(them.health).toBe(them.maxHealth)
		world.dispose()
	})

	it('does not shoot when he is stunned as he aims', async () => {
		const { world, us, them } = await against('hawkflint', 15)
		world.reveal(world.player(US).team, them.pos, 3, 10)
		run(world, 0.5)
		cast(world, us, 'onebreath', them)
		run(world, 1)
		applyBuff(world, us, 'rc.stunned', 1.2, them)
		run(world, 1.1)
		expect(us.has(breath)).toBe(false)
		expect(them.health).toBe(them.maxHealth)
		world.dispose()
	})
})

describe('Grin', () => {
	it('leaves up to six teeth in, and each has them hurt more by everybody', async () => {
		const { world, us, them } = await against('spitejaw', 4)
		const dealt = () => {
			them.health = them.maxHealth
			world.damage(them, 100, undefined, { damageType: 'true' })
			return them.maxHealth - them.health
		}
		expect(dealt()).toBeCloseTo(100, 3)
		attack(world, us, them)
		run(world, 12, () => ((them.health = them.maxHealth), false))
		expect(stacks(them, 'rc.tooth')).toBe(6)
		expect(dealt()).toBeCloseTo(118, 3)
		world.dispose()
	})

	it('burns with its attacks while it is on, for a little of its own health', async () => {
		const { world, us, them } = await against('spitejaw', 4)
		const shot = () => {
			for (const { id } of [...them.buffs]) removeBuff(world, them, id)
			them.health = them.maxHealth
			us.health = us.maxHealth
			attack(world, us, them)
			run(world, 3, () => them.health < them.maxHealth - 10)
			const at = { dealt: them.maxHealth - them.health, cost: us.maxHealth - us.health }
			order(world, [us], { type: 'stop' })
			return at
		}
		const plain = shot()
		cast(world, us, 'burningteeth', us)
		run(world, 0.2)
		const burning = shot()
		expect(plain.cost).toBe(0)
		expect(burning.dealt).toBeGreaterThan(plain.dealt + 15)
		expect(burning.cost).toBeGreaterThan(5)
		run(world, 3.2)
		cast(world, us, 'burningteeth', us)
		run(world, 0.2)
		expect(hasBuff(us, 'rc.burningteeth')).toBe(false)
		world.dispose()
	})

	it('leaves bile on the line that slows who walks into it later', async () => {
		const { world, us, them } = await against('spitejaw', 6)
		world.place(them, { x: them.pos.x, z: 27 })
		cast(world, us, 'bile', { pos: { x: 58, z: 22 } } as Entity)
		run(world, 2)
		expect(hasBuff(them, 'rc.biled')).toBe(false)
		world.place(them, { x: 56, z: 22 })
		run(world, 0.4)
		expect(hasBuff(them, 'rc.biled')).toBe(true)
		run(world, 3)
		expect(hasBuff(them, 'rc.biled')).toBe(false)
		world.dispose()
	})

	it('runs much faster for a second and a half', async () => {
		const { world, us, them } = await against('spitejaw', 4)
		cast(world, us, 'onallfours', them)
		world.step()
		const from = us.pos.x
		order(world, [us], { type: 'move', point: { x: from - 14, z: 22 } })
		run(world, 1.4)
		expect(from - us.pos.x).toBeGreaterThan(8)
		run(world, 0.3)
		expect(hasBuff(us, 'rc.allfours')).toBe(false)
		world.dispose()
	})

	it('sets off every tooth, harder the more there are, and has half the cooldown back when a hero dies of it', async () => {
		const goesOff = async (teeth: number, health?: number) => {
			const { world, us, them } = await against('spitejaw', 7)
			if (teeth) {
				applyBuff(world, them, 'rc.tooth', undefined, us)
				them.buffs.find(({ id }) => id === 'rc.tooth')!.stacks = teeth
			}
			if (health) them.health = health
			const before = them.health
			cast(world, us, 'everylasttooth', us)
			run(world, 0.6, () => cooldownOf(us, 'everylasttooth') > 0)
			const done = { dealt: before - them.health, left: cooldownOf(us, 'everylasttooth'), teeth: stacks(them, 'rc.tooth') }
			world.dispose()
			return done
		}
		const [none, two, six, dead] = [await goesOff(0), await goesOff(2), await goesOff(6), await goesOff(2, 50)]
		expect(none.dealt).toBeLessThanOrEqual(0)
		expect(two.dealt).toBeGreaterThan(100)
		expect(six.dealt).toBeGreaterThan(two.dealt * 1.5)
		expect(six.teeth).toBe(0)
		expect(dead.left).toBeCloseTo(six.left / 2, 0)
	})
})
