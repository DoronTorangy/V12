/** Followers who are to reach somebody instead of a place */
import { expect, it } from 'vitest'
import { followers, followersSafe } from '../../src/game/lib/index'
import { ALLY, PLAYER } from '../../src/ids'
import { play, worldOf } from './world'

it('are safe beside the unit they are to reach, wherever it goes', async () => {
	const world = await worldOf()
	const beast = world.spawn('harborshell', PLAYER, { x: 40, z: 40 }, { name: 'patience' })
	const villager = world.spawn('netmender', ALLY, { x: 20, z: 32 })
	let saved = 0
	world.events.on(followersSafe, (told) => void (saved = told.saved))
	followers(world, [villager], { group: 'millers', of: PLAYER, safe: 'patience' })
	world.spawn('shoalguard', PLAYER, { x: 18, z: 32 })
	play(world, 3)
	expect(saved).toBe(0)
	world.place(beast, { x: villager.pos.x + 4, z: villager.pos.z })
	play(world, 1)
	expect(saved).toBe(1)
	expect(villager.hidden).toBe(true)
})
