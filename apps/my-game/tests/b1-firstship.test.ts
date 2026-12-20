/** I.1 The First Ship, tested with no page: the boats loaded, the storm and the shoals, the landing, the pot */
import { cargo, type World } from '@v12-engine/engine'
import { checkDeterminism } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { FIRSTSHIP, firstshipCarry, FIRSTSHIP_NAMES } from '../src/game/missions/b1/firstship'
import { afloat, boats, hole, loadOf } from '../src/game/systems/boats'
import { CINE, OBJ } from '../src/ids'
import { mapNamed } from '../src/maps'
import { ENEMY, PLAYER, UNIT } from '../src/rules'
import { at, ended, mission, play, problemsOf, standing, status } from './mission'

const MAP = 'b1-01-firstship'
let world: World
afterEach(() => world?.dispose())

/** Puts a boat where it lands: in the flats, by the shore */
function landAt(world: World, name: string, i: number): void {
	const boat = world.named(name)!
	world.place(boat, at(world, { x: 14 + i * 3, z: 64 }))
}

const allBoats = ['edrinBoat', 'annethBoat', 'tomasBoat', ...Array.from({ length: 17 }, (_, i) => `boat${String(i + 1).padStart(2, '0')}`)]

describe('I.1 The First Ship', () => {
	it('is a map with every name it reads, nothing wrong with it or the rules', () => {
		expect(problemsOf(MAP)).toEqual([])
		const map = mapNamed(MAP)
		const names = new Set([...map.regions, ...map.points, ...map.paths, ...map.objects].map((each) => each.name))
		for (const name of FIRSTSHIP_NAMES) expect(names.has(name), name).toBe(true)
	})

	it('gives its objectives, twenty boats of twenty, the heroes in theirs, the pot in Edrin’s, and the riders on the dunes', async () => {
		world = await mission(MAP)
		for (const id of [OBJ['warden.b1.firstship.boats'], OBJ['warden.b1.firstship.pot'], OBJ['warden.b1.firstship.water']])
			expect(status(world, id)).toBe('open')
		expect(afloat(world)).toHaveLength(FIRSTSHIP.boats)
		expect(afloat(world).every((boat) => loadOf(boat).people === FIRSTSHIP.people)).toBe(true)
		expect(loadOf(world.named('edrinBoat')!).pot).toBe(true)
		expect(world.named('edrinBoat')!.get(cargo)?.passengers).toContain(world.named('edrin')!.id)
		expect(standing(world, UNIT.horseArcher, ENEMY).length).toBeGreaterThan(FIRSTSHIP.torches - 1)
	})

	it('has boats the storm pushes onto a shoal, holed when it comes out of the sea, if nobody rows', async () => {
		world = await mission(MAP)
		ended(world, CINE['b1.firstship.intro'])
		play(world, FIRSTSHIP.ebb * 2 + 30, () => world.state(boats).holed > 0)
		expect(world.state(boats).holed).toBeGreaterThan(0)
		// and those in the water are taken up by the boats beside them, or are in the water still
		const state = world.state(boats)
		expect(state.rescued + state.water.reduce((sum, spot) => sum + spot.count, 0) + state.drowned).toBeGreaterThan(0)
	}, 60_000)

	it('is won when every boat is in and the pot ashore, after Edrin counts and the outro', async () => {
		world = await mission(MAP)
		ended(world, CINE['b1.firstship.intro'])
		play(world, 1)
		allBoats.forEach((name, i) => landAt(world, name, i))
		play(world, 2)
		expect(world.state(boats).landed).toBe(FIRSTSHIP.boats * FIRSTSHIP.people)
		play(world, 12)
		ended(world, CINE['b1.firstship.outro'])
		play(world, 1)
		expect(status(world, OBJ['warden.b1.firstship.boats'])).toBe('done')
		expect(status(world, OBJ['warden.b1.firstship.pot'])).toBe('done')
		expect(world.winner).toBe(world.player(PLAYER).team)
		expect(firstshipCarry(world)).toEqual({ landed: 400, drowned: 0 })
	})

	it('is lost when the pot goes into the sea: Edrin’s boat holed with no boat beside it', async () => {
		world = await mission(MAP)
		ended(world, CINE['b1.firstship.intro'])
		const edrins = world.named('edrinBoat')!
		world.place(edrins, at(world, { x: 110, z: 40 }))
		hole(world, edrins)
		play(world, 1)
		expect(status(world, OBJ['warden.b1.firstship.pot'])).toBe('failed')
		expect(world.winner).not.toBe(world.player(PLAYER).team)
	})

	it('carries the drowned: those left in the water too long', async () => {
		world = await mission(MAP)
		ended(world, CINE['b1.firstship.intro'])
		const lonely = world.named('boat09')!
		world.place(lonely, at(world, { x: 116, z: 54 }))
		hole(world, lonely)
		play(world, 95)
		expect(firstshipCarry(world).drowned).toBe(FIRSTSHIP.people)
		expect(status(world, OBJ['warden.b1.firstship.water'])).toBe('failed')
	})

	it('comes out the same played twice (checkDeterminism, 30 s)', async () => {
		const report = await checkDeterminism(() => mission(MAP), { ticks: 30 * 30 })
		expect(report.twice).toBeNull()
	})
})
