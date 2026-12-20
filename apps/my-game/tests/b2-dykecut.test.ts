/** II.4 The Dyke Cut, tested with no page: the cuts mended in time, a cut left open, Flood-Call's two outcomes */
import { learn, setHeroLevel, type World } from '@v12-engine/engine'
import { afterEach, describe, expect, it } from 'vitest'
import { DYKECUT, dykecutCarry, DYKECUT_NAMES, dykecutState, fieldsFlooded } from '../src/game/missions/b2/dykecut'
import { openBreaches } from '../src/game/systems/breach'
import { ledgerOf } from '../src/game/systems/ledger'
import { CINE, OBJ } from '../src/ids'
import { mapNamed } from '../src/maps'
import { ENEMY, PLAYER, UNIT } from '../src/rules'
import { ended, mission, play, problemsOf, standing, status } from './mission'

const MAP = 'b2-04-dykecut'
let world: World
afterEach(() => world?.dispose())

/** The night's hours made short for a test, put back after */
async function shortNight<T>(run: () => Promise<T>): Promise<T> {
	const was = { ...DYKECUT }
	Object.assign(DYKECUT, { cut2At: 30, annethAt: 10, tarinAt: 40, dawnAt: 60 })
	try {
		return await run()
	} finally {
		Object.assign(DYKECUT, was)
	}
}

/** Every rider of Redhand's off the field: the picks stop */
const noRiders = () => {
	for (const each of standing(world, UNIT.pickRider, ENEMY)) world.kill(each, undefined, false, 'removed')
}

/** A piece of the dyke built again where it was cut */
const where: Record<string, { x: number; z: number }> = {}
const mend = (name: string) => world.spawn(UNIT.dyke, PLAYER, where[name])

describe('II.4 The Dyke Cut', () => {
	it('is a map with every name the mission reads, and no problem', () => {
		const map = mapNamed(MAP)
		const names = new Set([
			...map.objects.flatMap((each) => (each.name ? [each.name] : [])),
			...map.points.map((each) => each.name),
			...map.regions.map((each) => each.name)
		])
		for (const name of DYKECUT_NAMES) expect(names.has(name), name).toBe(true)
		expect(problemsOf(MAP)).toEqual([])
	})

	it(
		'is won when both cuts are mended with no more than forty fields under, at dawn; the fields lost carried',
		() =>
			shortNight(async () => {
				world = await mission(MAP)
				for (const name of ['cut1', 'cut2']) where[name] = { ...world.named(name)!.pos }
				ended(world, CINE['b2.dykecut.intro'])
				play(world, 1)
				expect(openBreaches(world)).toHaveLength(1)
				noRiders()
				play(world, 6)
				mend('cut1')
				play(world, 25)
				noRiders()
				const cut2 = world.named('cut2')
				if (cut2?.alive) world.kill(cut2)
				play(world, 6)
				mend('cut2')
				play(world, 70, () => world.state(dykecutState).phase === 'outro')
				expect(world.state(dykecutState).phase).toBe('outro')
				ended(world, CINE['b2.dykecut.outro'])
				play(world, 1)
				for (const id of [OBJ['warden.b2.dykecut.hold'], OBJ['warden.b2.dykecut.fields'], OBJ['warden.b2.dykecut.drive']])
					expect(status(world, id), id).toBe('done')
				expect(world.state(dykecutState).worst).toBeLessThanOrEqual(40)
				expect(dykecutCarry(world).fieldsLost).toBeGreaterThanOrEqual(0)
			}),
		120_000
	)

	it('is lost with a cut left open until more than forty fields are under', async () => {
		world = await mission(MAP)
		ended(world, CINE['b2.dykecut.intro'])
		noRiders()
		play(world, 400, () => status(world, OBJ['warden.b2.dykecut.fields']) === 'failed')
		expect(fieldsFlooded(world)).toBeGreaterThan(40)
		expect(status(world, OBJ['warden.b2.dykecut.fields'])).toBe('failed')
	}, 120_000)

	it('strands the riders on the shoal, spared, and drowns those in the surf when Anneth calls the sea', async () => {
		world = await mission(MAP)
		ended(world, CINE['b2.dykecut.intro'])
		noRiders()
		const shoal = world.map.point('shoalTop')
		const surf = world.map.regions.find((each) => each.name === 'surf')!.shape as { x: number; z: number }
		const onShoal = [0, 1, 2].map((i) => world.spawn(UNIT.pickRider, ENEMY, { x: shoal.x + i - 1, z: shoal.z }))
		world.spawn(UNIT.pickRider, ENEMY, { x: surf.x, z: surf.z })
		const anneth = world.named('anneth')!
		// on the dyke's landward foot, within her reach of the rock
		world.place(anneth, { x: shoal.x, z: shoal.z + 13 })
		setHeroLevel(world, anneth, 9)
		learn(world, anneth, 'floodCall')
		anneth.mana = anneth.maxMana
		const before = ledgerOf(world)
		play(world, 0.2)
		world.issue({ type: 'order', player: PLAYER, entities: [anneth.id], order: { type: 'cast', ability: 'floodCall', point: shoal } } as never)
		play(world, 6, () => world.state(dykecutState).stranded > 0)
		expect(world.state(dykecutState)).toMatchObject({ stranded: 3, drowned: 1 })
		expect(onShoal.every((each) => each.alive)).toBe(true)
		expect(ledgerOf(world).spared).toBe(before.spared + 3)
		expect(ledgerOf(world).named).toBe(before.named + 1)
	})
})
