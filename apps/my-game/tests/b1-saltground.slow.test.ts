/** I.2 Salt Ground, tested with no page: the Hearth from the pot, the tide's lesson, the dyke and the pump, the clerk, the win */
import { findItem, slotsOf, type World } from '@v12-engine/engine'
import { checkDeterminism, order } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { SALTGROUND, saltgroundCarry, SALTGROUND_NAMES, saltgroundState } from '../src/game/missions/b1/saltground'
import { hearthsOf, lightHearth } from '../src/game/systems/hearth'
import { tileAt } from '../src/game/systems/terraform'
import { CINE, OBJ, TILE } from '../src/ids'
import { mapNamed } from '../src/maps'
import { PLAYER, rules, UNIT } from '../src/rules'
import { at, chose, ended, mission, play, problemsOf, standing, status } from './mission'

const MAP = 'b1-02-saltground'
let world: World
afterEach(() => world?.dispose())

/** Lays the dyke along the map's line and puts the Pump at its site: the enclosure north of the old wall closed */
function dykeAndPump(world: World): void {
	const line = world.map.path('dykeLine')
	const [from, to] = line.points
	for (let x = Math.floor(from.x); x <= Math.floor(to.x); x++) world.spawn(UNIT.dyke, PLAYER, { x: x + 0.5, z: from.z })
	const site = world.map.point('pumpSite')
	world.spawn(UNIT.pump, PLAYER, site)
}

describe('I.2 Salt Ground', () => {
	it('is a map with every name it reads, nothing wrong with it or the rules', () => {
		expect(problemsOf(MAP)).toEqual([])
		const map = mapNamed(MAP)
		const names = new Set([...map.regions, ...map.points, ...map.paths, ...map.objects].map((each) => each.name))
		for (const name of SALTGROUND_NAMES) expect(names.has(name), name).toBe(true)
	})

	it('gives its objectives, lands four hundred people, and gives Halvan the pot', async () => {
		world = await mission(MAP)
		for (const id of [OBJ['warden.b1.hearth'], OBJ['warden.b1.fields'], OBJ['warden.b1.feed'], OBJ['warden.b1.tax']])
			expect(status(world, id)).toBe('open')
		expect(standing(world, UNIT.kinsman, PLAYER)).toHaveLength(SALTGROUND.kinsmen)
		expect(standing(world, UNIT.civilian, PLAYER).length).toBeGreaterThan(10)
		const halvan = world.named('halvan')!
		expect(slotsOf(halvan)?.some((slot) => slot?.item === 'hearthPot')).toBe(true)
	})

	it('has the Hearth set down from the pot, on the hummock and not off it', async () => {
		world = await mission(MAP)
		ended(world, CINE['b1.saltground.intro'])
		const halvan = world.named('halvan')!
		const pot = slotsOf(halvan)!.find((slot) => slot?.item === 'hearthPot')!
		// off the hummock: refused, the pot kept
		order(world, [halvan], { type: 'cast', ability: 'setHearth', item: pot.id, point: at(world, { x: 60, z: 40 }) })
		play(world, 3)
		expect(hearthsOf(world, PLAYER)).toHaveLength(0)
		expect(findItem(halvan, pot.id)).toBeDefined()
		const hearth = world.map.point('hearth')
		order(world, [halvan], { type: 'cast', ability: 'setHearth', item: pot.id, point: hearth })
		play(world, 4)
		expect(hearthsOf(world, PLAYER)).toHaveLength(1)
		expect(findItem(halvan, pot.id)).toBeUndefined()
	})

	it('teaches with the first flood: a tent on the undyked flats is ruined', async () => {
		world = await mission(MAP)
		ended(world, CINE['b1.saltground.intro'])
		lightHearth(world, PLAYER, world.map.point('hearth'))
		const tent = world.spawn(UNIT.tent, PLAYER, at(world, { x: 60, z: 40 }))
		play(world, SALTGROUND.tide.period + 2)
		expect(tent.alive).toBe(false)
	})

	it('drains a dyked and pumped enclosure to field in 80 seconds', async () => {
		world = await mission(MAP)
		dykeAndPump(world)
		const cell = at(world, { x: 50, z: 56 })
		const inside = cell.z * world.terrain.width + cell.x
		expect([TILE.saltMud, TILE.saltCrust]).toContain(tileAt(world, inside))
		play(world, 80)
		expect(tileAt(world, inside)).toBe(TILE.field)
		expect(standing(world, UNIT.field).length).toBeGreaterThan(40)
		// and the tide does not take it
		play(world, SALTGROUND.tide.period - 80 + 5)
		expect(tileAt(world, inside)).toBe(TILE.field)
	})

	it('has the clerk down the road at the fifteenth minute; paying sets taxPaid, and the Granary must hold the tenth too', async () => {
		world = await mission(MAP)
		ended(world, CINE['b1.saltground.intro'])
		lightHearth(world, PLAYER, world.map.point('hearth'))
		play(world, SALTGROUND.clerkAt + 1)
		expect(standing(world, UNIT.clerk)).toHaveLength(1)
		play(world, 120)
		chose(world, CINE['b1.saltground.clerk'], 'tax', 'pay')
		ended(world, CINE['b1.saltground.clerk'])
		play(world, 1)
		expect(saltgroundCarry(world).taxPaid).toBe(true)
		expect(status(world, OBJ['warden.b1.tax'])).toBe('done')
	}, 120_000)

	it('has the legion trample two fields at the next tide when the writ is refused', async () => {
		world = await mission(MAP)
		ended(world, CINE['b1.saltground.intro'])
		lightHearth(world, PLAYER, world.map.point('hearth'))
		// the enclosure dyked and drained: fields along the patrol's way down through it
		dykeAndPump(world)
		play(world, SALTGROUND.clerkAt + 1)
		play(world, 120)
		chose(world, CINE['b1.saltground.clerk'], 'tax', 'refuse')
		ended(world, CINE['b1.saltground.clerk'])
		play(world, 1)
		expect(saltgroundCarry(world).taxPaid).toBe(false)
		// the next tide, and the patrol down the fields
		play(world, SALTGROUND.tide.period + 60, () => standing(world, UNIT.legionary).length > 0)
		expect(standing(world, UNIT.legionary).length).toBe(4)
		play(world, 90)
		// two trampled to wet earth (the Pump drains them to field again in time)
		expect(world.state(saltgroundState).trampled).toBe(SALTGROUND.trampled)
	}, 120_000)

	it('is won with forty fields and four hundred in the Granary, the cattle on the meadow, after its outro', async () => {
		world = await mission(MAP)
		ended(world, CINE['b1.saltground.intro'])
		lightHearth(world, PLAYER, world.map.point('hearth'))
		for (let i = 0; i < 3; i++) world.spawn(UNIT.tent, PLAYER, at(world, { x: 46 + i * 3, z: 86 }))
		world.spawn(UNIT.granary, PLAYER, at(world, { x: 58.5, z: 86.5 }))
		dykeAndPump(world)
		play(world, 80)
		world.player(PLAYER).resources.grain = 400
		play(world, 30, () => standing(world, UNIT.cow).length > 0)
		expect(standing(world, UNIT.cow).length).toBeGreaterThan(10)
		// the herds seen, and said of: then the outro, and its end
		play(world, 12)
		ended(world, CINE['b1.saltground.outro'])
		play(world, 1)
		expect(status(world, OBJ['warden.b1.fields']), 'fields').toBe('done')
		expect(status(world, OBJ['warden.b1.feed']), 'feed').toBe('done')
		expect(world.winner).toBe(world.player(PLAYER).team)
		expect(saltgroundCarry(world).fields).toBeGreaterThanOrEqual(40)
	})

	it('is lost when the Hearth goes dark', async () => {
		world = await mission(MAP)
		const hearth = lightHearth(world, PLAYER, world.map.point('hearth'))
		world.kill(hearth)
		play(world, 1)
		expect(world.winner).not.toBe(world.player(PLAYER).team)
		expect(world.winner).not.toBeNull()
	})

	it('comes out the same played twice (checkDeterminism, 30 s)', async () => {
		const report = await checkDeterminism(() => mission(MAP), { ticks: 30 * 30 })
		expect(report.twice).toBeNull()
		void rules
	})
})
