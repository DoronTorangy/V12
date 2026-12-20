/** II.2 The Well at Harrow's Cross, tested with no page: the trail to the barrels, the truth told or not, the rider accused */
import { learn, setHeroLevel, type World } from '@v12-engine/engine'
import { order } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { wellCarry, WELL_NAMES, wellState } from '../src/game/missions/b2/well'
import { LAYER } from '../src/ids'
import { CINE, OBJ } from '../src/ids'
import { mapNamed } from '../src/maps'
import { chose, ended, mission, play, problemsOf, status } from './mission'

const MAP = 'b2-02-well'
let world: World
afterEach(() => world?.dispose())

/** Anneth reads the well; then Edrin goes into the camp and looks in a barrel */
function toTheBarrels() {
	const anneth = world.named('anneth')!
	const well = world.named('well')!
	world.place(anneth, { x: well.pos.x + 2, z: well.pos.z - 2 })
	setHeroLevel(world, anneth, 8)
	learn(world, anneth, 'readTide')
	play(world, 0.5)
	anneth.mana = anneth.maxMana
	order(world, [anneth], { type: 'cast', ability: 'readTide', point: anneth.pos })
	play(world, 2)
	const barrel = world.named('barrel1')!
	const edrin = world.named('edrin')!
	world.place(edrin, { x: barrel.pos.x - 1.5, z: barrel.pos.z - 1 })
	play(world, 0.5)
	order(world, [edrin], { type: 'cast', ability: 'inspect', target: barrel.id, point: barrel.pos })
	play(world, 4)
}

describe('II.2 The Well at Harrow’s Cross', () => {
	it('is a map with every name the mission reads, and no problem', () => {
		const map = mapNamed(MAP)
		const names = new Set([
			...map.objects.flatMap((each) => (each.name ? [each.name] : [])),
			...map.points.map((each) => each.name),
			...map.regions.map((each) => each.name)
		])
		for (const name of WELL_NAMES) expect(names.has(name), name).toBe(true)
		expect(problemsOf(MAP)).toEqual([])
	})

	it('shows the salt’s trail on the water, finds it in the barrels, and is won with Tarin told the truth', async () => {
		world = await mission(MAP)
		ended(world, CINE['b2.well.intro'])
		play(world, 1)
		const tracks = () => [...(world.terrain.cells[LAYER.tracks] ?? [])].filter((value) => value > 0).length
		toTheBarrels()
		expect(tracks()).toBeGreaterThan(0)
		expect(status(world, OBJ['warden.b2.well.who'])).toBe('done')
		play(world, 12, () => world.state(wellState).phase === 'truth' && false)
		chose(world, CINE['b2.well.truth'], 'tell', 'true')
		ended(world, CINE['b2.well.truth'])
		play(world, 100, () => world.state(wellState).phase === 'outro')
		expect(world.state(wellState).phase).toBe('outro')
		ended(world, CINE['b2.well.outro'])
		play(world, 1)
		for (const id of [OBJ['warden.b2.well.who'], OBJ['warden.b2.well.tell']]) expect(status(world, id), id).toBe('done')
		expect(wellCarry(world)).toMatchObject({ wellTruth: true, wrongAccused: false })
	}, 120_000)

	it('carries the lie when Tarin is not told', async () => {
		world = await mission(MAP)
		ended(world, CINE['b2.well.intro'])
		play(world, 1)
		toTheBarrels()
		play(world, 12)
		chose(world, CINE['b2.well.truth'], 'tell', 'false')
		ended(world, CINE['b2.well.truth'])
		play(world, 2)
		expect(wellCarry(world).wellTruth).toBe(false)
	}, 120_000)

	it('carries the rider wrongly accused at the kraal', async () => {
		world = await mission(MAP)
		ended(world, CINE['b2.well.intro'])
		play(world, 1)
		const edrin = world.named('edrin')!
		world.place(edrin, world.named('rider')!.pos)
		play(world, 10)
		world.place(edrin, world.named('tarin')!.pos)
		play(world, 3)
		chose(world, CINE['b2.well.accuse'], 'accuse', 'yes')
		ended(world, CINE['b2.well.accuse'])
		play(world, 1)
		expect(wellCarry(world).wrongAccused).toBe(true)
	}, 120_000)
})
