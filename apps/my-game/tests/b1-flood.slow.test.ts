/** I.7 The Caul in Flood, tested with no page: the river by the hour, the breaches, the bridge closed and opened, the tor */
import { type World } from '@v12-engine/engine'
import { checkDeterminism, order } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { FLOOD, floodCarry, FLOOD_NAMES, floodState } from '../src/game/missions/b1/flood'
import { ledgerOf } from '../src/game/systems/ledger'
import { CINE, OBJ } from '../src/ids'
import { mapNamed } from '../src/maps'
import { ALLY, CORVANE, PLAYER, UNIT } from '../src/rules'
import { ended, mission, play, problemsOf, standing, status } from './mission'

const MAP = 'b1-07-caulflood'
/** An hour of the flood in the tests: a minute */
const HOUR = 60
let world: World
afterEach(() => world?.dispose())

/** The intro over, the flood's hours made a minute each */
async function theFlood(): Promise<World> {
	world = await mission(MAP)
	ended(world, CINE['b1.flood.intro'])
	play(world, 0.5)
	world.setState(floodState, { ...world.state(floodState), hour: HOUR, started: world.time })
	return world
}

/** A region's middle */
const middle = (world: World, name: string) => world.map.regions.find((region) => region.name === name)!.shape as { x: number; z: number }
/** Mends a breach: a dyke piece where it was */
const mend = (world: World, name: string) => world.spawn(UNIT.dyke, PLAYER, world.map.point(name))

describe('I.7 The Caul in Flood', () => {
	it('is a map with every name it reads, nothing wrong with it or the rules', () => {
		expect(problemsOf(MAP)).toEqual([])
		const map = mapNamed(MAP)
		const names = new Set([...map.regions, ...map.points, ...map.paths, ...map.objects].map((each) => each.name))
		for (const name of FLOOD_NAMES) expect(names.has(name), name).toBe(true)
	})

	it('puts Clan Harrow under the player’s hand, and the river takes a band an hour', async () => {
		await theFlood()
		expect(world.areAllies(PLAYER, ALLY)).toBe(true)
		const band = middle(world, 'floodH4')
		const cell = Math.floor(band.z) * world.terrain.width + Math.floor(band.x)
		expect(world.terrain.water[cell]).toBe(0)
		play(world, HOUR * 3 + 2)
		expect(world.terrain.water[cell]).not.toBe(0)
	}, 60_000)

	it('breaches the dyke on its schedule; a Dredger’s mending closes it', async () => {
		await theFlood()
		play(world, HOUR * FLOOD.breaches[0] + 2)
		expect(world.state(floodState).breaches[0].open).toBe(true)
		mend(world, 'breach1')
		play(world, 2)
		expect(world.state(floodState).breaches[0].open).toBe(false)
	})

	it('loses the Reach when a breach is left open long enough for the water to reach the hall', async () => {
		await theFlood()
		play(world, HOUR * FLOOD.breaches[0] + FLOOD.breachHolds + 3)
		expect(status(world, OBJ['warden.b1.flood.reach'])).toBe('failed')
		expect(world.winner).not.toBe(world.player(PLAYER).team)
	}, 60_000)

	it('has the clerk close the bridge by writ in the second hour, until Tomas shoves his legion off it', async () => {
		await theFlood()
		play(world, HOUR + 2)
		expect(standing(world, UNIT.legionary, CORVANE)).toHaveLength(FLOOD.legion)
		expect(world.state(floodState).blocked).toBe(true)
		const tomas = world.named('tomas')!
		const { learn, setHeroLevel } = await import('@v12-engine/engine')
		setHeroLevel(world, tomas, 6)
		learn(world, tomas, 'boardingCharge')
		tomas.mana = 500
		const at = world.map.point('legion')
		world.place(tomas, { x: at.x - 9, z: at.z })
		play(world, 0.5)
		order(world, [tomas], { type: 'cast', ability: 'boardingCharge', point: at })
		play(world, 3)
		expect(world.state(floodState).blocked).toBe(false)
		expect(floodCarry(world).clerkShoved).toBe(true)
	})

	it('has the clerk argued off the bridge too: three minutes of Edrin at him', async () => {
		await theFlood()
		play(world, HOUR + 2)
		const clerk = world.get(world.state(floodState).clerk!)!
		world.place(world.named('edrin')!, { x: clerk.pos.x - 2, z: clerk.pos.z })
		play(world, FLOOD.argue * 3 + 3, () => !world.state(floodState).blocked)
		expect(world.state(floodState).blocked).toBe(false)
		expect(floodCarry(world).clerkShoved).toBe(false)
	}, 60_000)

	it('is won with the herd and the children on the tor, the dyke whole, after the bridge goes; Harrow’s saved are spared', async () => {
		await theFlood()
		const tor = middle(world, 'tor')
		standing(world, UNIT.cow, ALLY).forEach((cow, i) => world.place(cow, { x: tor.x - 5 + (i % 6) * 2, z: tor.z - 4 + Math.floor(i / 6) * 2 }))
		standing(world, UNIT.child, ALLY).forEach((child, i) => world.place(child, { x: tor.x + 3, z: tor.z - 3 + i }))
		for (const herder of standing(world, UNIT.herder, ALLY)) world.place(herder, { x: tor.x, z: tor.z + 4 })
		// the breaches mended as they come
		for (const [i, at] of FLOOD.breaches.entries()) {
			play(world, Math.max(0, HOUR * at - (world.time - world.state(floodState).started)) + 2)
			mend(world, `breach${i + 1}`)
			play(world, 2)
		}
		play(world, HOUR * 3 - (world.time - world.state(floodState).started) + 3)
		expect(world.state(floodState).bridgeDown).toBe(true)
		play(world, 12)
		ended(world, CINE['b1.flood.outro'])
		play(world, 1)
		expect(status(world, OBJ['warden.b1.flood.kraal'])).toBe('done')
		expect(world.winner).toBe(world.player(PLAYER).team)
		expect(ledgerOf(world).spared).toBeGreaterThan(10)
	}, 120_000)

	it('comes out the same played twice (checkDeterminism, 30 s)', async () => {
		const report = await checkDeterminism(() => mission(MAP), { ticks: 30 * 30 })
		expect(report.twice).toBeNull()
	})
})
