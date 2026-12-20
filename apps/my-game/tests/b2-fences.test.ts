/** II.1 Fences, tested with no page: the fields inside the line, the tithe, the line crossed, the joint land, the shot */
import { constructionFinished, type World } from '@v12-engine/engine'
import { afterEach, describe, expect, it } from 'vitest'
import { FENCES, fencesCarry, FENCES_NAMES, fencesState } from '../src/game/missions/b2/fences'
import { ledgerOf } from '../src/game/systems/ledger'
import { lineWasCrossed } from '../src/game/systems/line'
import { fieldMade } from '../src/game/systems/terraform'
import { sendCart, titheOf } from '../src/game/systems/tithe'
import { CINE, OBJ } from '../src/ids'
import { mapNamed } from '../src/maps'
import { PLAYER, UNIT } from '../src/rules'
import { at, ended, mission, play, problemsOf, status } from './mission'

const MAP = 'b2-01-fences'
let world: World
afterEach(() => world?.dispose())

/** The intro over, and the night's shot brought near */
async function begun(shotIn = 70): Promise<World> {
	world = await mission(MAP)
	ended(world, CINE['b2.fences.intro'])
	play(world, 1)
	world.setState(fencesState, { ...world.state(fencesState), shotAt: world.time + shotIn })
	return world
}

/** Fields come up at points of the play area */
const fieldsAt = (points: { x: number; z: number }[]) => {
	for (const point of points) world.events.emit(fieldMade, { field: 0, ...at(world, point), owner: PLAYER })
}

/** The tithe's carts sent and walked to the stone */
function payTheTithe() {
	for (let i = 0; i < FENCES.seasons; i++) {
		const cart = sendCart(world)!
		world.place(cart, world.map.point('stone'))
		play(world, 1)
	}
}

/** The night's shot, the body to the kraal, the judgment */
function throughTheNight() {
	play(world, 120, () => world.state(fencesState).phase === 'shot')
	play(world, 60, () => world.state(fencesState).said.length > 0 && !world.named('fenn')?.alive) // the boy reaches the gap
	ended(world, CINE['b2.fences.shot'])
	play(world, 8)
	expect(world.state(fencesState).phase).toBe('body')
	world.place(world.named('edrin')!, world.map.point('kraalGate'))
	play(world, 6)
	ended(world, CINE['b2.fences.kraal'])
	play(world, 2)
}

describe('II.1 Fences', () => {
	it('is a map with every name the mission reads, and no problem', () => {
		const names = new Set([
			...mapNamed(MAP).objects.flatMap((each) => (each.name ? [each.name] : [])),
			...mapNamed(MAP).points.map((each) => each.name),
			...mapNamed(MAP).regions.map((each) => each.name),
			...mapNamed(MAP).paths.map((each) => each.name)
		])
		for (const name of FENCES_NAMES) expect(names.has(name), name).toBe(true)
		expect(problemsOf(MAP)).toEqual([])
	})

	it('is won with sixty fields inside the line and the tithe paid, after the night and the judgment; the boy carried', async () => {
		await begun()
		fieldsAt(Array.from({ length: 60 }, (_, i) => ({ x: 20 + (i % 30) * 2, z: 12 + (i % 2) })))
		payTheTithe()
		expect(titheOf(world)).toEqual({ paid: 2, missed: 0 })
		const named = ledgerOf(world).named
		throughTheNight()
		expect(ledgerOf(world).named).toBe(named + 1)
		ended(world, CINE['b2.fences.outro'])
		play(world, 1)
		for (const id of [OBJ['warden.b2.fences.fields'], OBJ['warden.b2.fences.tithe'], OBJ['warden.b2.fences.noShot']])
			expect(status(world, id), id).toBe('done')
		expect(fencesCarry(world)).toMatchObject({ lineCrossed: false, fenn: true, tithePaid: 2 })
	}, 120_000)

	it('does not count a field past the line, and a building past it crosses it', async () => {
		await begun(10_000)
		fieldsAt([{ x: 120, z: 20 }])
		expect(world.state(fencesState).made).toBe(0)
		const pump = world.spawn(UNIT.pump, PLAYER, at(world, { x: 120, z: 20 }))
		world.events.emit(constructionFinished, pump)
		expect(lineWasCrossed(world)).toBe(true)
		expect(fencesCarry(world).lineCrossed).toBe(true)
	})

	it('dykes the new land with Harrow when Edrin asks at the kraal: its fields joint, counted, and the line not crossed', async () => {
		await begun(10_000)
		world.place(world.named('edrin')!, world.map.point('kraalGate'))
		play(world, 16)
		expect(world.state(fencesState).joint).toBe(true)
		const pump = world.spawn(UNIT.pump, PLAYER, at(world, { x: 120, z: 20 }))
		world.events.emit(constructionFinished, pump)
		fieldsAt([{ x: 120, z: 20 }])
		expect(world.state(fencesState).made).toBe(1)
		expect(lineWasCrossed(world)).toBe(false)
		expect(fencesCarry(world).jointLand).toBe(true)
		expect(status(world, OBJ['warden.b2.fences.jointLand'])).toBe('open')
	})
})
