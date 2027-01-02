/** The heroes of the support place, one against one, and each with a friend */
import {
	disguise,
	applyBuff,
	damaged,
	type Entity,
	hasBuff,
	healed,
	isSilenced,
	isStunned,
	missileHit,
	statsOf,
	type World
} from '@v12-engine/engine'
import { order, run } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'
import type { Mind } from '../src/centuries/brain/mind'
import { SKILL } from '../src/centuries/brain/skill'
import { useSomething } from '../src/centuries/brain/spells'
import { support } from '../src/centuries/heroes/support'
import { liesOnMinimap, shadowOf } from '../src/centuries/heroes/whist'
import { GRASS } from '../src/centuries/tiles'
import { SIDES } from '../src/centuries/numbers'
import { cast, draw, everyAbilityWorks, match, meet, THEM, US } from './centuriesMatch'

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
	everyAbilityWorks(support, ['secondskin', 'secondfiring', 'divingbell', 'namesspoken', 'borrowedface'])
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

describe('Oma’s Second Firing', () => {
	it('fires the harm of the last 4 seconds back onto hers, anywhere on the map, and it cracks away', async () => {
		const { world, us, them, friend } = await three('glazemother', 20, { x: 26, z: 22 })
		const idle = world.spawn('palewing', US, { x: 32, z: 22 })
		order(world, [idle], { type: 'hold' })
		world.damage(us, 300, them, { damageType: 'true' })
		run(world, 4.2)
		const before = friend.health
		world.damage(friend, 400, them, { damageType: 'true' })
		run(world, 1)
		const lost = before - friend.health
		expect(lost).toBeGreaterThan(300)
		cast(world, us, 'secondfiring', them)
		until(world, () => hasBuff(friend, 'rc.refired'))
		const glaze = () => friend.buffs.find(({ id }) => id === 'rc.refired')?.shield ?? 0
		expect(glaze()).toBeGreaterThan(330)
		// (hers was too long ago, and nobody touched the other)
		expect(hasBuff(us, 'rc.refired') || hasBuff(idle, 'rc.refired')).toBe(false)
		const whole = glaze()
		run(world, 2.05)
		expect(glaze() / whole).toBeCloseTo(0.5, 1)
		const late = friend.health
		until(world, () => !hasBuff(friend, 'rc.refired'), 3)
		// nobody is mended by what is left of it, for nothing is
		expect(friend.health - late).toBeLessThan(whole * 0.2)
		world.dispose()
	})
})

describe('Sylie', () => {
	it('sends moths that go from hero to hero, and mend hers and hurt theirs', async () => {
		const { world, us, them, friend } = await three('palewing', 6, { x: 57, z: 23 })
		us.health = friend.health = 200
		const came: Entity[] = []
		world.events.on(missileHit, ({ missile, target }) => void (missile.ability === 'moonfall' && came.push(target)))
		let mended = 0
		world.events.on(healed, ({ target, source, amount }) => void (target === friend && source === us && (mended += amount)))
		const before = them.health
		cast(world, us, 'moonfall', them)
		run(world, 4)
		// at him first, and five times more, each time to whoever is nearest
		expect(came.length).toBe(6)
		expect(came[0]).toBe(them)
		expect(came[1]).toBe(friend)
		for (let i = 1; i < came.length; i++) expect(came[i]).not.toBe(came[i - 1])
		expect(them.health).toBeLessThan(before - 150)
		// (he hits her friend meanwhile)
		expect(mended).toBeGreaterThan(110)
		world.dispose()
	})
	it('has the moths gone after one, where nobody else is near', async () => {
		const { world, us } = await three('palewing', 30)
		us.health = 200
		let came = 0
		world.events.on(missileHit, ({ missile }) => void (missile.ability === 'moonfall' && came++))
		cast(world, us, 'moonfall', us)
		run(world, 2)
		expect(came).toBe(1)
		world.dispose()
	})
	it('lays a road on which nobody of hers dies, and beside which they do', async () => {
		const { world, us, them, friend } = await three('palewing', 8, { x: 58, z: 22 })
		const slow = statsOf(world, friend).moveSpeed
		cast(world, us, 'moonrise', them)
		until(world, () => hasBuff(friend, 'rc.moonlit'))
		expect(hasBuff(us, 'rc.moonlit')).toBe(true)
		expect(hasBuff(them, 'rc.moonlit')).toBe(false)
		expect(statsOf(world, friend).moveSpeed).toBeGreaterThan(slow * 1.2)
		world.damage(friend, 9000, them)
		expect(friend.alive).toBe(true)
		// off it, they are as anybody
		world.place(friend, { x: 58, z: 25 })
		run(world, 0.5)
		expect(hasBuff(friend, 'rc.moonlit')).toBe(false)
		world.damage(friend, 9000, them)
		expect(friend.alive).toBe(false)
		run(world, 3.6)
		expect(hasBuff(us, 'rc.moonlit')).toBe(false)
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
	it('draws a strip that carries whoever is in it the way it was drawn, friend or not, and nobody beside it', async () => {
		const { world, us, them, friend } = await three('deepcaller', 8, { x: 58, z: 23 })
		const aside = world.spawn('palewing', THEM, { x: 59, z: 25 })
		order(world, [aside], { type: 'hold' })
		world.step()
		const before = them.health
		// from behind them, to him
		draw(world, us, 'undertow', { x: 61, z: 22 }, { x: 52, z: 22 })
		until(world, () => world.zones.length > 0)
		// even walking against it
		order(world, [them], { type: 'move', point: { x: 75, z: 22 } })
		const [x, near] = [them.pos.x, friend.pos.x]
		run(world, 0.8)
		expect(before - them.health).toBeGreaterThan(80)
		expect(x - them.pos.x).toBeLessThan(1.6)
		expect(near - friend.pos.x).toBeGreaterThan(2)
		expect(Math.abs(aside.pos.x - 59)).toBeLessThan(0.3)
		order(world, [them], { type: 'hold' })
		run(world, 2.1)
		expect(x - them.pos.x).toBeGreaterThan(4.5)
		// its end lets go of them
		const end = friend.pos.x
		expect(end).toBeGreaterThan(52.2)
		until(world, () => world.zones.length === 0)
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
	it('beats three times: nobody in the ring can cast, and whoever is in it at the third is stunned', async () => {
		const { world, us, them } = await three('drumcaller', 5)
		const other = world.spawn('palewing', THEM, { x: us.pos.x, z: 26 })
		order(world, [other], { type: 'hold' })
		cast(world, us, 'therest', them)
		until(world, () => isSilenced(world, them))
		expect(isSilenced(world, other)).toBe(true)
		world.place(other, { x: us.pos.x + 20, z: 22 })
		run(world, 1.6)
		// (the second has kept the one quiet, and the other was not there for it)
		expect(isSilenced(world, them)).toBe(true)
		expect(isSilenced(world, other)).toBe(false)
		expect(isStunned(world, them)).toBe(false)
		run(world, 0.8)
		expect(isStunned(world, them)).toBe(true)
		expect(isSilenced(world, them)).toBe(false)
		expect(isStunned(world, other)).toBe(false)
		world.dispose()
	})
	it('reaches wider with a beat he presses on, and not with one he presses beside', async () => {
		// so long after the first beat he presses, and whether who stands outside of the ring is silenced by the second
		for (const [press, reached] of [
			[0.4, false],
			[0.95, true],
			[1.17, true]
		] as const) {
			const { world, us, them } = await three('drumcaller', 8.6)
			cast(world, us, 'therest', them)
			until(world, () => world.zones.length > 0)
			expect(isSilenced(world, them)).toBe(false)
			run(world, press)
			cast(world, us, 'therest', them)
			run(world, 1.4 - press)
			expect(isSilenced(world, them)).toBe(reached)
			run(world, 1)
			// (the third was not pressed for)
			expect(isStunned(world, them)).toBe(false)
			world.dispose()
		}
	})
	it('has two presses and no more, and they are no abilities of their own', async () => {
		const { world, us, them } = await three('drumcaller', 8.6)
		cast(world, us, 'therest', them)
		until(world, () => world.zones.length > 0)
		for (let i = 0; i < 6; i++) {
			cast(world, us, 'therest', them)
			run(world, 0.1)
		}
		expect(us.abilities.find(({ id }) => id === 'therest')!.recast).toBeUndefined()
		expect(us.buffs.find(({ id }) => id === 'rc.foursons')!.stacks).toBe(1)
		run(world, 2)
		expect(isSilenced(world, them) || isStunned(world, them)).toBe(false)
		world.dispose()
	})
	it('makes his own faster in three pulses, all at once, and not between them', async () => {
		const { world, us, them, friend } = await three('drumcaller', 30, { x: 44, z: 22 })
		cast(world, us, 'quickbeat', them)
		until(world, () => hasBuff(friend, 'rc.pulse'))
		let [pulses, was] = [1, true]
		run(world, 5, () => {
			const now = hasBuff(friend, 'rc.pulse')
			expect(hasBuff(us, 'rc.pulse')).toBe(now)
			if (now && !was) pulses++
			was = now
			return false
		})
		expect(pulses).toBe(3)
		expect(was).toBe(false)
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
	it('whispers from its shadow beside one of them, wherever they are, for 2 seconds', async () => {
		const { world, us, them } = await three('liarmouth', 10)
		world.place(them, { x: 104, z: 22 })
		order(world, [them], { type: 'hold' })
		cast(world, us, 'whatyoureallyare', them)
		until(world, () => hasBuff(them, 'rc.known'))
		// (seen from the next look on)
		run(world, 0.3)
		world.issue({ type: 'cast', player: us.owner, entities: [us.id], ability: 'whatyoureallyare', target: them.id })
		until(world, () => !!shadowOf(world, us))
		expect(gap(shadowOf(world, us)!, them)).toBeLessThan(2.5)
		expect(us.abilities.find(({ id }) => id === 'whatyoureallyare')!.recast).toBeUndefined()
		cast(world, us, 'hush', them)
		until(world, () => isSilenced(world, them))
		run(world, 2)
		// (the shadow is gone: the next comes from Whist, who is far off)
		expect(shadowOf(world, us)).toBeUndefined()
		run(world, 1)
		ready(us, 'hush')
		cast(world, us, 'hush', them)
		run(world, 1.5)
		expect(isSilenced(world, them)).toBe(false)
		world.dispose()
	})
})

describe('A computer at the second press', () => {
	/** As much of a mind as its hands need: it is out to kill them, and looks as often as a good one does */
	const plays = (world: World, hero: Entity, them: Entity, used: string[]) => {
		const mind = {
			world,
			hero,
			rng: world.rng,
			skill: SKILL.hard,
			noticed: [them],
			sight: { ours: [] },
			camped: [],
			hostile: [],
			mayEnter: () => true,
			faceToWear: () => undefined,
			cast(ability: string, point: { x: number; z: number }, target?: number) {
				used.push(ability)
				world.issue({ type: 'cast', player: hero.owner, entities: [hero.id], ability, point, ...(target !== undefined && { target }) })
			}
		} as unknown as Mind
		let ticks = 0
		return () => {
			if (ticks++ % SKILL.hard.every === 0) useSomething(mind, 'kill', them)
			return false
		}
	}
	it('beats The Rest wider in time', async () => {
		const { world, us, them } = await three('drumcaller', 8)
		const used: string[] = []
		cast(world, us, 'therest', them)
		until(world, () => world.zones.length > 0)
		for (const one of us.abilities) if (one.id !== 'therest') one.cooldown = 99
		run(world, 2.6, plays(world, us, them, used))
		expect(used).toEqual(expect.arrayContaining(['therest']))
		expect(used.length).toBeLessThanOrEqual(2)
		expect(isSilenced(world, them) || isStunned(world, them)).toBe(true)
		world.dispose()
	})
	it('sends the shadow to who is out of reach, and whispers from it', async () => {
		const { world, us, them } = await three('liarmouth', 10)
		world.place(them, { x: 104, z: 22 })
		order(world, [them], { type: 'hold' })
		cast(world, us, 'whatyoureallyare', them)
		until(world, () => hasBuff(them, 'rc.known'))
		const used: string[] = []
		let hushed = false
		const look = plays(world, us, them, used)
		run(world, 3.5, () => {
			hushed ||= isSilenced(world, them)
			return look()
		})
		expect(used.slice(0, 2)).toEqual(['whatyoureallyare', 'hush'])
		expect(hushed).toBe(true)
		world.dispose()
	})
})
