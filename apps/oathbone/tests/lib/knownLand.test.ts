import { LocalSession } from '@v12-engine/engine'
import { expect, it } from 'vitest'
import { ENEMY, PLAYER } from '../../src/ids'
import { play, worldOf } from './world'

it('has the player find the land as they go, their enemies know it, and the screen know what stands on it', async () => {
	const world = await worldOf()
	world.sides.setRelation(PLAYER, ENEMY, 'enemy')
	const mine = world.spawn('tidesworn', PLAYER, { x: 8, z: 8 })
	const [seen, unseen] = [world.player(PLAYER).team, world.player(ENEMY).team]
	play(world, 1.5)
	expect(world.fog.isExplored(seen, mine.pos.x, mine.pos.z)).toBe(true)
	expect(world.fog.isExplored(seen, 56, 56)).toBe(false)
	expect(world.fog.isExplored(unseen, 56, 56)).toBe(true)
	expect(new LocalSession(world, PLAYER).fog().revealed).toBe(false)
})
