/** I.4 Fever Tide, tested with no page: the clock floods the halls, the jars carried out win, the hour out loses */
import { createItem, giveItem, type World } from '@v12-engine/engine'
import { checkDeterminism } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { FEVER, feverCarry, FEVER_NAMES, feverState } from '../src/game/missions/b1/fever'
import { ledgerOf } from '../src/game/systems/ledger'
import { CINE, LAYER, OBJ } from '../src/ids'
import { mapNamed } from '../src/maps'
import { PLAYER, UNIT } from '../src/rules'
import { ended, mission, play, problemsOf, standing, status } from './mission'

const MAP = 'b1-04-spirehalls'
let world: World
afterEach(() => world?.dispose())

/** The intro over: the hour begins */
async function theHour(): Promise<World> {
	world = await mission(MAP)
	// the intro playing first, then over
	play(world, 0.2)
	ended(world, CINE['b1.fever.intro'])
	play(world, 1)
	return world
}

/** A region's middle */
const middle = (world: World, name: string) => world.map.regions.find((region) => region.name === name)!.shape as { x: number; z: number }

describe('I.4 Fever Tide', () => {
	it('is a map with every name it reads, nothing wrong with it or the rules', () => {
		expect(problemsOf(MAP)).toEqual([])
		const map = mapNamed(MAP)
		const names = new Set([...map.regions, ...map.points, ...map.paths, ...map.objects].map((each) => each.name))
		for (const name of FEVER_NAMES) expect(names.has(name), name).toBe(true)
	})

	it('puts the six jars on the healers’ table and the book in the library, and shows the hour on a clock', async () => {
		await theHour()
		expect(world.items.filter((item) => item.item === 'jar')).toHaveLength(FEVER.jars)
		expect(world.items.filter((item) => item.item === 'book')).toHaveLength(1)
		expect(world.timers.shownTo(PLAYER)).toHaveLength(1)
	})

	it('floods the galleries as the hour goes: the east gallery knee-deep at a quarter', async () => {
		await theHour()
		const at = middle(world, 'gallery3')
		const cell = Math.floor(at.z) * world.terrain.width + Math.floor(at.x)
		expect(world.terrain.water[cell]).toBe(0)
		play(world, FEVER.hour * 0.25 + 2)
		expect(world.terrain.water[cell]).toBe(1)
		expect(world.terrain.cells[LAYER.flooded]?.[cell]).toBe(1)
	})

	it('is won with six jars carried out to the shoal before the hour is out, and writes the six healers', async () => {
		await theHour()
		const kinsmen = standing(world, UNIT.kinsman, PLAYER)
		const exit = middle(world, 'exit')
		for (const [i, kinsman] of kinsmen.entries()) {
			giveItem(world, kinsman, createItem(world, 'jar'))
			world.place(kinsman, { x: exit.x - 3 + i, z: exit.z })
		}
		play(world, 2)
		expect(world.state(feverState).jarsOut).toBe(FEVER.jars)
		play(world, 4)
		ended(world, CINE['b1.fever.outro'])
		play(world, 1)
		expect(status(world, OBJ['warden.b1.fever.jars'])).toBe('done')
		expect(world.winner).toBe(world.player(PLAYER).team)
		expect(ledgerOf(world).named).toBe(6)
		expect(feverCarry(world).library).toBe(false)
	})

	it('loses whoever is inside when the hour is out: a Kinsman inside is written, and without the jars the mission is lost', async () => {
		await theHour()
		const kinsman = standing(world, UNIT.kinsman, PLAYER)[0]
		const hall = middle(world, 'hallOfJars')
		world.place(kinsman, hall)
		play(world, FEVER.hour + 2)
		expect(kinsman.alive).toBe(false)
		expect(ledgerOf(world).named).toBeGreaterThanOrEqual(1)
		expect(status(world, OBJ['warden.b1.fever.out'])).toBe('failed')
		expect(world.winner).not.toBe(world.player(PLAYER).team)
	}, 60_000)

	it('comes out the same played twice (checkDeterminism, 30 s)', async () => {
		const report = await checkDeterminism(() => mission(MAP), { ticks: 30 * 30 })
		expect(report.twice).toBeNull()
	})
})
