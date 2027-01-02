/** The heroes of the support place, one against one, and each with a friend */
import { disguise, applyBuff, damaged, type Entity, hasBuff, isSilenced, isStunned, type World } from '@v12-engine/engine'
import { order, run } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'
import { support } from '../src/centuries/heroes/support'
import { liesOnMinimap } from '../src/centuries/heroes/whist'
import { GRASS } from '../src/centuries/tiles'
import { SIDES } from '../src/centuries/numbers'
import { cast, everyAbilityWorks, match, meet, THEM, US } from './centuriesMatch'

const THEIRS = SIDES.forsworn.team
const gap = (a: Entity, b: Entity) => Math.sqrt((a.pos.x - b.pos.x) ** 2 + (a.pos.z - b.pos.z) ** 2)
/** One of ours against Orsen, who stands so far off and does nothing, and a friend of ours behind */
async function three(ours: string, apart: number, friendAt = { x: 50, z: 22 }) {
	const { world, us, them } = await match(ours, 'tidesworn')
	meet(world, us, them, apart)
	const friend = world.spawn('stormshepherd', US, friendAt)
	for (const one of [us, them, friend]) order(world, [one], { type: 'hold' })
	world.step()
	return { world, us, them, friend }
}
const ready = (hero: Entity, ability: string) => {
	hero.abilities.find(({ id }) => id === ability)!.cooldown = 0
	hero.mana = hero.maxMana
}
const until = (world: World, holds: () => boolean, seconds = 2) => {
	run(world, seconds, holds)
	expect(holds()).toBe(true)
}

describe('The heroes of the support place', () => {
	// (said of a friend, or of everybody: below)
	everyAbilityWorks(support, ['secondskin', 'divingbell', 'namesspoken', 'borrowedface'])
})

describe('Oma', () => {
	it('gets half of a shield back as health when nobody broke it', async () => {
		const { world, us, friend } = await three('glazemother', 30)
		friend.health = 100
		cast(world, us, 'secondskin', friend)
		until(world, () => hasBuff(friend, 'rc.reskinned'))
		const { shield } = friend.buffs.find(({ id }) => id === 'rc.reskinned')!
		const before = friend.health
		until(world, () => !hasBuff(friend, 'rc.reskinned'), 5)
		expect(friend.health - before).toBeGreaterThan(shield! * 0.49)
		expect(friend.health - before).toBeLessThan(shield! * 0.5 + 15)
		world.dispose()
	})
	it('has a shield go in splinters as it breaks, and mend nobody then', async () => {
		const { world, us, them, friend } = await three('glazemother', 8, { x: 58, z: 22 })
		cast(world, us, 'secondskin', friend)
		until(world, () => hasBuff(friend, 'rc.reskinned'))
		const before = them.health
		world.damage(friend, 20, them)
		expect(them.health).toBe(before)
		world.damage(friend, 500, them)
		expect(hasBuff(friend, 'rc.reskinned')).toBe(false)
		expect(them.health).toBeLessThan(before - 60)
		world.dispose()
	})
	it('leaves a shard that a friend sets off, and she herself does not', async () => {
		const { world, us, them, friend } = await three('glazemother', 6)
		cast(world, us, 'potsherd', them)
		until(world, () => hasBuff(them, 'rc.sherd'))
		world.damage(them, 1, us)
		expect(hasBuff(them, 'rc.sherd')).toBe(true)
		const before = them.health
		world.damage(them, 1, friend)
		expect(hasBuff(them, 'rc.sherd')).toBe(false)
		expect(hasBuff(them, 'rc.slowed')).toBe(true)
		expect(them.health).toBeLessThan(before - 90)
		world.dispose()
	})
	it('builds a wall that nobody walks through and nothing flies through, either way', async () => {
		const { world, us, them, friend } = await three('glazemother', 8, { x: 53, z: 22 })
		cast(world, us, 'firewall', { pos: { x: 56, z: 22 } } as Entity)
		const walls = () => world.find({ type: 'rc.kilnwall' })
		until(world, () => walls().length === 5)
		const before = them.health
		order(world, [friend], { type: 'attack', target: them.id })
		let shots = 0
		run(world, 1.2, () => ((shots = Math.max(shots, world.projectiles.length)), false))
		expect(shots).toBeGreaterThan(0)
		expect(them.health).toBeGreaterThanOrEqual(before)
		order(world, [them], { type: 'move', point: { x: 50, z: 22 } })
		let through = false
		run(world, 1.5, () => ((through ||= Math.abs(them.pos.x - 56) < 0.5 && Math.abs(them.pos.z - 22) < 2.4), false))
		expect(through).toBe(false)
		until(world, () => walls().length === 0, 3)
		world.dispose()
	})
})

describe('Ondrel', () => {
	it('sees and slows who hides in the grass near him, now and then', async () => {
		const { world, us, them } = await three('deepcaller', 5)
		const { width } = world.terrain
		world.setCells(
			GRASS,
			[-1, 0, 1].flatMap((dz) => [-1, 0, 1].map((dx) => (Math.floor(them.pos.z) + dz) * width + Math.floor(them.pos.x) + dx)),
			1
		)
		run(world, 2)
		const { team } = world.player(us.owner)
		expect(world.isVisibleTo(them, team)).toBe(false)
		until(world, () => hasBuff(them, 'rc.lured'), 9)
		world.step()
		expect(world.isVisibleTo(them, team)).toBe(true)
		run(world, 3)
		expect(world.isVisibleTo(them, team)).toBe(false)
		world.dispose()
	})
	it('pulls who he catches half of the way, and himself the other half', async () => {
		const { world, us, them } = await three('deepcaller', 8)
		const stood = us.pos.x
		cast(world, us, 'longline', them)
		// (or he walks up to them of his own, between the two)
		order(world, [us], { type: 'hold' }, true)
		until(world, () => hasBuff(them, 'rc.hooked'))
		run(world, 0.6)
		expect(gap(us, them)).toBeGreaterThan(3.4)
		expect(gap(us, them)).toBeLessThan(4.6)
		expect(Math.abs(us.pos.x - stood)).toBeLessThan(0.3)
		order(world, [us], { type: 'cast', ability: 'longline' })
		run(world, 0.8)
		expect(us.pos.x - stood).toBeGreaterThan(2)
		expect(gap(us, them)).toBeLessThan(1.6)
		expect(us.abilities.find(({ id }) => id === 'longline')!.cooldown).toBeGreaterThan(5)
		world.dispose()
	})
	it('puts a friend under a bell: nothing hurts them, and they do nothing', async () => {
		const { world, us, them, friend } = await three('deepcaller', 6)
		cast(world, us, 'divingbell', friend)
		until(world, () => hasBuff(friend, 'rc.belled'))
		const before = friend.health
		world.damage(friend, 300, them)
		expect(friend.health).toBe(before)
		expect(isStunned(world, friend)).toBe(true)
		run(world, 1.6)
		expect(isStunned(world, friend)).toBe(false)
		world.damage(friend, 300, them)
		expect(friend.health).toBeLessThan(before)
		world.dispose()
	})
	it('drags everybody to the middle of the whirlpool, and holds them there once', async () => {
		const { world, us, them, friend } = await three('deepcaller', 8)
		const middle = { x: them.pos.x - 3.5, z: 22 }
		cast(world, us, 'openthesluice', { pos: middle } as Entity)
		until(world, () => world.zones.length > 0)
		const away = () => Math.abs(them.pos.x - middle.x)
		expect(away()).toBeGreaterThan(3)
		// even walking away from it
		order(world, [them], { type: 'move', point: { x: them.pos.x + 10, z: 22 } })
		let holds = 0
		let held = false
		run(world, 3.9, () => {
			const now = hasBuff(them, 'rc.rooted')
			if (now && !held) holds++
			held = now
			return false
		})
		expect(holds).toBe(1)
		expect(away()).toBeLessThan(1.5)
		expect(friend.pos.x).toBeCloseTo(50, 0)
		// and where they were going, they go after
		const was = them.pos.x
		run(world, 2)
		expect(them.pos.x).toBeGreaterThan(was + 2)
		world.dispose()
	})
})

describe('Ebbe', () => {
	it('beats every fourth ability a second time, half as strong', async () => {
		const { world, us, them } = await three('drumcaller', 4)
		const hurts: number[] = []
		world.events.on(damaged, ({ target, amount, ability }) => void (target === them && ability === 'thunderskin' && hurts.push(amount)))
		for (let i = 0; i < 4; i++) {
			meet(world, us, them, 4)
			them.health = them.maxHealth
			ready(us, 'thunderskin')
			hurts.length = 0
			cast(world, us, 'thunderskin', them)
			run(world, 1.3)
			expect(hurts.length).toBe(i < 3 ? 1 : 2)
		}
		expect(hurts[1] / hurts[0]).toBeCloseTo(0.5, 1)
		expect(hasBuff(us, 'rc.foursons')).toBe(false)
		world.dispose()
	})
	it('pushes back who is ahead of him, and nobody behind', async () => {
		const { world, us, them } = await three('drumcaller', 4)
		const behind = world.spawn('palewing', THEM, { x: us.pos.x - 2, z: 22 })
		order(world, [behind], { type: 'hold' })
		world.step()
		const far = gap(us, them)
		const struck = new Set<Entity>()
		world.events.on(damaged, ({ target, ability }) => void (ability === 'thunderskin' && struck.add(target)))
		cast(world, us, 'thunderskin', them)
		run(world, 1)
		expect(gap(us, them)).toBeGreaterThan(far + 2)
		expect([...struck]).toEqual([them])
		world.dispose()
	})
	it('takes slows off whom he names, not holds, and heals them for 4 seconds', async () => {
		const { world, us, them, friend } = await three('drumcaller', 20)
		friend.health = 100
		applyBuff(world, friend, 'rc.slowed', 9, them)
		applyBuff(world, friend, 'rc.rooted', 9, them)
		cast(world, us, 'namesspoken', friend)
		until(world, () => hasBuff(friend, 'rc.named'))
		expect(hasBuff(friend, 'rc.slowed')).toBe(false)
		expect(hasBuff(friend, 'rc.rooted')).toBe(true)
		run(world, 2)
		const half = friend.health
		expect(half).toBeGreaterThan(160)
		run(world, 2.2)
		expect(friend.health).toBeGreaterThan(half + 60)
		world.dispose()
	})
	it('silences a ring, and stuns who is still in it at the second beat', async () => {
		const { world, us, them } = await three('drumcaller', 5)
		const other = world.spawn('palewing', THEM, { x: us.pos.x, z: 26 })
		order(world, [other], { type: 'hold' })
		cast(world, us, 'therest', them)
		until(world, () => isSilenced(world, them))
		expect(isSilenced(world, other)).toBe(true)
		world.place(other, { x: us.pos.x + 20, z: 22 })
		run(world, 1.8)
		expect(isStunned(world, them)).toBe(false)
		run(world, 0.4)
		expect(isStunned(world, them)).toBe(true)
		expect(isStunned(world, other)).toBe(false)
		expect(isSilenced(world, them)).toBe(false)
		world.dispose()
	})
})

describe('Whist', () => {
	it('walks the wrong way on their minimap for 3 seconds once out of their sight', async () => {
		// (the friend out of the way he goes)
		const { world, us, them } = await three('liarmouth', 10, { x: 50, z: 26 })
		run(world, 0.5)
		expect(world.isVisibleTo(us, THEIRS)).toBe(true)
		expect(liesOnMinimap(world, THEIRS)).toEqual([])
		order(world, [us], { type: 'move', point: { x: 40, z: 22 } })
		run(world, 0.5)
		world.place(them, { x: 90, z: 22 })
		until(world, () => liesOnMinimap(world, THEIRS).length > 0)
		const [first] = liesOnMinimap(world, THEIRS)
		const went = us.pos.x
		run(world, 2)
		const [later] = liesOnMinimap(world, THEIRS)
		expect(us.pos.x).toBeLessThan(went - 3)
		expect(later.x).toBeGreaterThan(first.x + 3)
		expect(liesOnMinimap(world, world.player(us.owner).team)).toEqual([])
		run(world, 1.2)
		expect(liesOnMinimap(world, THEIRS)).toEqual([])
		world.dispose()
	})
	it('hushes the first hero on the line, through a minion', async () => {
		const { world, us, them } = await three('liarmouth', 7)
		const minion = world.spawn('rendling', SIDES.forsworn.keeper, { x: 56, z: 22 })
		world.step()
		const full = minion.health
		cast(world, us, 'hush', them)
		until(world, () => isSilenced(world, them))
		expect(minion.health).toBe(full)
		world.dispose()
	})
	it('has one enemy walk to it', async () => {
		const { world, us, them } = await three('liarmouth', 6)
		const far = gap(us, them)
		cast(world, us, 'whisper', them)
		run(world, 1.9)
		expect(gap(us, them)).toBeLessThan(far - 2)
		world.dispose()
	})
	it('trades faces with a friend for 5 seconds, until one of them dies', async () => {
		const { world, us, them, friend } = await three('liarmouth', 30, { x: 20, z: 22 })
		cast(world, us, 'borrowedface', friend)
		until(world, () => us.has(disguise))
		expect(us.get(disguise)!.type).toBe('stormshepherd')
		expect(friend.get(disguise)!.type).toBe('liarmouth')
		run(world, 5.1)
		expect(us.has(disguise) || friend.has(disguise)).toBe(false)
		ready(us, 'borrowedface')
		cast(world, us, 'borrowedface', friend)
		until(world, () => us.has(disguise))
		world.kill(friend, them)
		expect(us.has(disguise)).toBe(false)
		world.dispose()
	})
	it('shows every enemy hero on the map for 5 seconds, and the next hit on each hurts more', async () => {
		const { world, us, them, friend } = await three('liarmouth', 10)
		const { team } = world.player(us.owner)
		world.place(them, { x: 104, z: 22 })
		run(world, 1)
		expect(world.isVisibleTo(them, team)).toBe(false)
		cast(world, us, 'whatyoureallyare', them)
		until(world, () => world.isVisibleTo(them, team))
		const hit = () => {
			them.health = them.maxHealth
			world.damage(them, 50, friend, { damageType: 'true' })
			return them.maxHealth - them.health
		}
		const first = hit()
		expect(first).toBeCloseTo(280, 0)
		expect(hit()).toBeCloseTo(50, 0)
		run(world, 4)
		expect(world.isVisibleTo(them, team)).toBe(true)
		run(world, 1.6)
		expect(world.isVisibleTo(them, team)).toBe(false)
		world.dispose()
	})
})
