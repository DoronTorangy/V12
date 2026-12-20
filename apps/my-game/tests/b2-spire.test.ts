/** II.5 The Spire, tested with no page: the map taken and the throne-hall reached, Edrin's death, the glyph door */
import type { World } from '@v12-engine/engine'
import { afterEach, describe, expect, it } from 'vitest'
import { spireCarry, SPIRE_NAMES, spireState } from '../src/game/missions/b2/spire'
import { CINE, OBJ } from '../src/ids'
import { mapNamed } from '../src/maps'
import { ENEMY, UNIT } from '../src/rules'
import { ended, mission, play, problemsOf, standing, status } from './mission'

const MAP = 'b2-05-spire'
let world: World
afterEach(() => world?.dispose())

const middleOf = (name: string) => {
	const shape = world.map.regions.find((each) => each.name === name)!.shape as { x: number; z: number }
	return { x: shape.x, z: shape.z }
}

describe('II.5 The Spire', () => {
	it('is a map with every name the mission reads, and no problem', () => {
		const map = mapNamed(MAP)
		const names = new Set([
			...map.objects.flatMap((each) => (each.name ? [each.name] : [])),
			...map.points.map((each) => each.name),
			...map.regions.map((each) => each.name)
		])
		for (const name of SPIRE_NAMES) expect(names.has(name), name).toBe(true)
		expect(problemsOf(MAP)).toEqual([])
	})

	it('is won with the agents’ map taken and Edrin in the throne-hall; the glyph door opened by the library’s book', async () => {
		world = await mission(MAP, { data: { library: true } })
		ended(world, CINE['b2.spire.intro'])
		play(world, 1)
		for (const agent of standing(world, UNIT.agent, ENEMY)) world.kill(agent)
		play(world, 2)
		expect(status(world, OBJ['warden.b2.spire.map'])).toBe('done')
		world.place(world.named('sera')!, middleOf('westHall'))
		play(world, 2)
		expect(world.named('glyphDoor')).toBeUndefined()
		world.place(world.named('edrin')!, middleOf('throneHall'))
		play(world, 3)
		ended(world, CINE['b2.spire.throne'])
		play(world, 2)
		ended(world, CINE['b2.spire.outro'])
		play(world, 1)
		for (const id of [OBJ['warden.b2.spire.map'], OBJ['warden.b2.spire.hall'], OBJ['warden.b2.spire.edrin']])
			expect(status(world, id), id).toBe('done')
		expect(spireCarry(world)).toMatchObject({ agentsMap: true })
	}, 60_000)

	it('keeps the glyph door shut without the book, against any blow', async () => {
		world = await mission(MAP)
		ended(world, CINE['b2.spire.intro'])
		world.place(world.named('sera')!, middleOf('westHall'))
		play(world, 2)
		const door = world.named('glyphDoor')!
		world.damage(door, 10_000)
		expect(door.alive).toBe(true)
	})

	it('is lost when Edrin dies', async () => {
		world = await mission(MAP)
		ended(world, CINE['b2.spire.intro'])
		play(world, 1)
		world.kill(world.named('edrin')!)
		play(world, 0.5)
		expect(status(world, OBJ['warden.b2.spire.edrin'])).toBe('failed')
		expect(world.state(spireState).active).toBe(true)
	})
})
