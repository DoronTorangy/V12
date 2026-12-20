/** II.9 The Watch, tested with no page: the band caught, the taken ridden past, a kraal burned; what is carried */
import type { World } from '@v12-engine/engine'
import { afterEach, describe, expect, it } from 'vitest'
import { watchCarry, WATCH_NAMES, watchMission } from '../src/game/missions/b2/watch'
import { burnKraal, chaseOf } from '../src/game/systems/chase'
import { CINE, OBJ } from '../src/ids'
import { mapNamed } from '../src/maps'
import { ENEMY, PLAYER, UNIT } from '../src/rules'
import { ended, mission, play, problemsOf, standing, status } from './mission'

const MAP = 'b2-09-watch'
let world: World
afterEach(() => world?.dispose())

const theWatch = () =>
	[...world.index.ownedBy(PLAYER)].filter((each) => each.alive && (each.def.id === UNIT.watchRider || each.def.id === UNIT.caddoc))
const leadOf = () => world.map.path('bandPath').at(chaseOf(world).column!.along)

/** The Watch put where it is told, all of it */
const watchTo = (at: { x: number; z: number }) => {
	for (const [i, each] of theWatch().entries()) world.place(each, { x: at.x - 2 - (i % 6), z: at.z - 2 + Math.floor(i / 6) * 0.5 })
}

describe('II.9 The Watch', () => {
	it('is a map with every name the mission reads, and no problem', () => {
		const map = mapNamed(MAP)
		const names = new Set([
			...map.objects.flatMap((each) => (each.name ? [each.name] : [])),
			...map.points.map((each) => each.name),
			...map.regions.map((each) => each.name),
			...map.paths.map((each) => each.name)
		])
		for (const name of WATCH_NAMES) expect(names.has(name), name).toBe(true)
		expect(problemsOf(MAP)).toEqual([])
	})

	it('is won by catching the band before the far bank, the taken recovered; what came back carried', async () => {
		world = await mission(MAP)
		ended(world, CINE['b2.watch.intro'])
		play(world, 2)
		watchTo(leadOf())
		play(world, 2, () => world.state(watchMission).phase === 'caught')
		expect(world.state(watchMission).phase).toBe('caught')
		ended(world, CINE['b2.watch.bog'])
		for (const each of standing(world, UNIT.horseArcher, ENEMY)) world.kill(each, undefined, false, 'removed')
		for (const each of standing(world, UNIT.oathRider, ENEMY)) world.kill(each, undefined, false, 'removed')
		play(world, 3, () => world.state(watchMission).phase === 'outro')
		ended(world, CINE['b2.watch.outro'])
		play(world, 1)
		expect(status(world, OBJ['warden.b2.watch.band'])).toBe('done')
		expect(watchCarry(world).recovered).toBeGreaterThanOrEqual(28)
		expect(watchCarry(world)).toMatchObject({ watchStain: 0, kraalsBurned: 0 })
	}, 120_000)

	it('marks the Watch that rides past the taken it was left', async () => {
		world = await mission(MAP)
		ended(world, CINE['b2.watch.intro'])
		play(world, 40)
		// near the band, but not on it: it drops the taken behind it
		const lead = leadOf()
		watchTo({ x: lead.x - 24, z: lead.z + 8 })
		play(world, 2)
		expect(chaseOf(world).drops.some((each) => each.group !== undefined)).toBe(true)
		// and on past them along the band's road, nobody stopping: well past, and wide of the band
		watchTo({ x: lead.x + 4, z: lead.z + 18 })
		play(world, 2)
		expect(chaseOf(world).watchStain).toBeGreaterThan(0)
		expect(status(world, OBJ['warden.b2.watch.people'])).toBe('failed')
	}, 120_000)

	it('carries a kraal burned at Caddoc’s word, and breaks the first of Edrin’s things', async () => {
		world = await mission(MAP)
		ended(world, CINE['b2.watch.intro'])
		play(world, 1)
		expect(burnKraal(world, 'kraal1')).toBe(true)
		play(world, 1)
		expect(watchCarry(world)).toMatchObject({ kraalsBurned: 1, watchStain: 1 })
		expect(status(world, OBJ['warden.b2.watch.kraals'])).toBe('failed')
	}, 60_000)
})
