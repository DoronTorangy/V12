/** Who follows and who keeps watch */
import { applyBuff, stance } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { COVER } from '../../src/game/lib/sightline'
import {
	alarmed,
	calmAgain,
	followers,
	followersFound,
	followersSafe,
	inSight,
	hunted,
	keepWatch,
	lure,
	noticed,
	order,
	savedOf,
	standDown
} from '../../src/game/lib/index'
import { ALLY, ENEMY, PLAYER } from '../../src/ids'
import { play, SIZE, worldOf } from './world'

describe('followers', () => {
	it('wait to be found, follow the one who found them, and are safe where they are to go', async () => {
		const world = await worldOf()
		const villagers = [0, 1, 2].map((i) => world.spawn('netmender', ALLY, { x: 20, z: 30 + i * 1.5 }))
		let [found, end] = [0, { saved: 0, lost: 0 }]
		world.events.on(followersFound, () => void found++)
		world.events.on(followersSafe, ({ saved, lost }) => void (end = { saved, lost }))
		followers(world, villagers, { group: 'millers', of: PLAYER, safe: 'refuge' })
		play(world, 3)
		expect(found).toBe(0)
		expect(villagers[0].pos.x).toBeCloseTo(20, 0)
		const guard = world.spawn('shoalguard', PLAYER, { x: 16, z: 32 })
		play(world, 2)
		expect(found).toBe(1)
		world.kill(villagers[2])
		order(world, [guard], { type: 'move', point: { x: 57, z: 32 } })
		play(world, 30, () => end.saved > 0)
		expect(end).toEqual({ saved: 2, lost: 1 })
		expect(savedOf(world, 'millers')).toEqual({ saved: 2, lost: 1, left: 0 })
	})
})

describe('watchers', () => {
	it('see in a cone before them, and not behind', async () => {
		const world = await worldOf()
		const guard = world.spawn('gloomstitch', ENEMY, { x: 30, z: 30 }, { facing: 0 })
		const sight = { range: 8, angle: 70 }
		expect(inSight(world, guard, sight, { x: 30, z: 36 })).toBe(true)
		expect(inSight(world, guard, sight, { x: 33, z: 36 })).toBe(true)
		expect(inSight(world, guard, sight, { x: 36, z: 31 })).toBe(false)
		expect(inSight(world, guard, sight, { x: 30, z: 25 })).toBe(false)
		expect(inSight(world, guard, { range: 8 }, { x: 30, z: 25 })).toBe(true)
	})

	it('do not see past a trunk or a building, and see past what is low', async () => {
		const world = await worldOf()
		const guard = world.spawn('gloomstitch', ENEMY, { x: 30.5, z: 30.5 }, { facing: 0 })
		const sight = { range: 9 }
		world.setCells(COVER, [33 * SIZE + 30], 1)
		expect(inSight(world, guard, sight, { x: 30.5, z: 36.5 })).toBe(false)
		expect(inSight(world, guard, sight, { x: 30.5, z: 32.5 })).toBe(true)
		expect(inSight(world, guard, sight, { x: 33.5, z: 36.5 })).toBe(true)
		world.spawn('larderweb', ENEMY, { x: 35, z: 30 })
		expect(inSight(world, guard, sight, { x: 38.5, z: 30.5 })).toBe(false)
		expect(inSight(world, guard, sight, { x: 24.5, z: 30.5 })).toBe(true)
	})

	it('go to look where something calls them, and back to their posts', async () => {
		const world = await worldOf()
		const guard = world.spawn('gloomstitch', ENEMY, { x: 30, z: 30 }, { facing: 0 })
		keepWatch(world, [guard], { group: 'house', sight: { range: 7, angle: 70 } })
		play(world, 1)
		lure(world, [guard], { x: 40, z: 30 }, 3)
		play(world, 4)
		expect(guard.pos.x).toBeCloseTo(40, 0)
		play(world, 6)
		expect(guard.pos.x).toBeCloseTo(30, 0)
	})

	it('let one pass outside their sight, call the group on one inside it, and go back to their posts after', async () => {
		const world = await worldOf()
		const guards = [30, 44].map((x) => world.spawn('gloomstitch', ENEMY, { x, z: 30 }, { facing: 0 }))
		const said: string[] = []
		world.events.on(noticed, ({ group }) => void said.push(`${group} noticed`))
		world.events.on(calmAgain, ({ group }) => void said.push(`${group} calm`))
		keepWatch(world, guards, { group: 'house', sight: { range: 7, angle: 70 }, calms: 4 })
		const thief = world.spawn('hawkflint', PLAYER, { x: 30, z: 25 })
		thief.set(stance, 'noAttack')
		play(world, 4)
		expect(said).toEqual([])
		world.place(thief, { x: 30, z: 35 })
		play(world, 2)
		expect(said).toEqual(['house noticed'])
		expect(alarmed(world, 'house')).toBe(true)
		expect(guards[1].currentOrder?.type).toBe('attackMove')
		world.place(thief, { x: 4, z: 4 })
		play(world, 20)
		expect(said).toEqual(['house noticed', 'house calm'])
		for (const [i, x] of [30, 44].entries()) expect(guards[i].pos.x).toBeCloseTo(x, 0)
	})

	it('do not see who is faded, but by the light of a lamp, until it is put out', async () => {
		const world = await worldOf()
		const [lamp, guard] = [world.spawn('lampkeeper', ENEMY, { x: 30, z: 30 }), world.spawn('gloomstitch', ENEMY, { x: 44, z: 30 })]
		const seen: string[] = []
		world.events.on(noticed, ({ group }) => void seen.push(group))
		keepWatch(world, [lamp], { group: 'lamps', sight: { range: 6 }, shows: true })
		keepWatch(world, [guard], { group: 'guards', sight: { range: 6 } })
		const thieves = [30, 44].map((x) => world.spawn('gloomstitch', PLAYER, { x, z: 34 }))
		for (const thief of thieves) {
			thief.set(stance, 'noAttack')
			applyBuff(world, thief, 'veiled', 60)
		}
		standDown(world, [lamp])
		play(world, 3)
		expect(seen).toEqual([])
		keepWatch(world, [lamp], { group: 'lamps', sight: { range: 6 }, shows: true })
		play(world, 2)
		expect(seen).toEqual(['lamps'])
	})

	it('hunt nobody any more once all who could walk are dead, however long one stands in the light of their lamp', async () => {
		const world = await worldOf()
		const [lamp, guard] = [world.spawn('larderweb', ENEMY, { x: 30, z: 30 }), world.spawn('gloomstitch', ENEMY, { x: 33, z: 30 })]
		keepWatch(world, [lamp, guard], { group: 'house', sight: { range: 6 }, shows: true })
		const thief = world.spawn('hawkflint', PLAYER, { x: 30, z: 26 })
		thief.set(stance, 'noAttack')
		play(world, 3)
		expect(alarmed(world, 'house')).toBe(true)
		world.kill(guard)
		play(world, 6)
		expect(alarmed(world, 'house')).toBe(false)
		expect(thief.has(hunted)).toBe(false)
	})
})
