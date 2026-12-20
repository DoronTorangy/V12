/** I.3 The Herd on the Fields, tested with no page: received as a guest, the kraal walked, the fields decided, or a raid */
import { learn, slotsOf, type World } from '@v12-engine/engine'
import { checkDeterminism, order } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { HERD, herdCarry, HERD_NAMES, herdState } from '../src/game/missions/b1/herd'
import { ledgerOf } from '../src/game/systems/ledger'
import { CINE, OBJ } from '../src/ids'
import { mapNamed } from '../src/maps'
import { PLAYER, UNIT } from '../src/rules'
import { chose, ended, mission, play, problemsOf, standing, status } from './mission'

const MAP = 'b1-03-kraal'
let world: World
afterEach(() => world?.dispose())

/** Walks Edrin into a region of the map: put there, and a moment for the rules to see him */
function walkTo(world: World, region: string): void {
	const shape = world.map.regions.find((each) => each.name === region)!.shape as { x: number; z: number }
	world.place(world.named('edrin')!, { x: shape.x, z: shape.z })
	play(world, 0.5)
}

/** Received at the gate, and the talk at the guest-fire over */
function received(world: World): void {
	ended(world, CINE['b1.herd.intro'])
	play(world, 1)
	walkTo(world, 'atGate')
	play(world, 11)
	ended(world, CINE['b1.herd.talk'])
	play(world, 1)
}

describe('I.3 The Herd on the Fields', () => {
	it('is a map with every name it reads, nothing wrong with it or the rules', () => {
		expect(problemsOf(MAP)).toEqual([])
		const map = mapNamed(MAP)
		const names = new Set([...map.regions, ...map.points, ...map.paths, ...map.objects].map((each) => each.name))
		for (const name of HERD_NAMES) expect(names.has(name), name).toBe(true)
	})

	it('receives Edrin at the gate as a guest, and the talk is what Harrow wants', async () => {
		world = await mission(MAP)
		for (const id of [OBJ['warden.b1.herd.kraal'], OBJ['warden.b1.herd.learn'], OBJ['warden.b1.herd.decide'], OBJ['warden.b1.herd.bird']])
			expect(status(world, id)).toBe('open')
		received(world)
		expect(status(world, OBJ['warden.b1.herd.kraal'])).toBe('done')
		expect(status(world, OBJ['warden.b1.herd.learn'])).toBe('done')
	})

	it('has Edrin treat the herder’s hand, and splint Pell’s gull', async () => {
		world = await mission(MAP)
		received(world)
		const edrin = world.named('edrin')!
		edrin.mana = 1000
		if (!edrin.abilities.find((each) => each.id === 'fieldDressing')?.level) learn(world, edrin, 'fieldDressing')
		walkTo(world, 'atHerder')
		const herder = world.named('herder')!
		herder.health = 20
		order(world, [edrin], { type: 'cast', ability: 'fieldDressing', target: herder.id, point: herder.pos })
		play(world, 3)
		expect(world.state(herdState).handTreated).toBe(true)
		walkTo(world, 'atPell')
		const gull = slotsOf(edrin)!.find((slot) => slot?.item === 'gull')!
		expect(gull).toBeDefined()
		order(world, [edrin], { type: 'cast', ability: 'splint', item: gull.id, point: edrin.pos })
		play(world, HERD.splint + 2)
		expect(status(world, OBJ['warden.b1.herd.bird'])).toBe('done')
		expect(herdCarry(world).pell).toBe(true)
	})

	it.each(['fenced', 'shared', 'traded'] as const)('carries the fields %s, as Edrin decides them back at the Reach', async (herds) => {
		world = await mission(MAP)
		received(world)
		walkTo(world, 'reach')
		play(world, 10)
		chose(world, CINE['b1.herd.decision'], 'herds', herds)
		ended(world, CINE['b1.herd.decision'])
		play(world, 1)
		ended(world, CINE['b1.herd.outro'])
		play(world, 1)
		expect(herdCarry(world).herds).toBe(herds)
		expect(status(world, OBJ['warden.b1.herd.decide'])).toBe('done')
		expect(world.winner).toBe(world.player(PLAYER).team)
		if (herds === 'traded') expect(standing(world, UNIT.market)).toHaveLength(1)
	})

	it('is a raid when an armed man of the Reach goes into the kraal: the fields driven, the first Aldaren dead', async () => {
		world = await mission(MAP)
		ended(world, CINE['b1.herd.intro'])
		const kinsman = standing(world, UNIT.kinsman, PLAYER)[0]
		const kraal = world.map.regions.find((each) => each.name === 'kraal')!.shape as { x: number; z: number }
		world.place(kinsman, { x: kraal.x + 3, z: kraal.z })
		play(world, 1)
		ended(world, CINE['b1.herd.raid'])
		play(world, 1)
		expect(herdCarry(world).herds).toBe('driven')
		expect(ledgerOf(world).named).toBeGreaterThanOrEqual(1)
		expect(world.winner).toBe(world.player(PLAYER).team)
	})

	it('is a raid when Tomas’s men strike a herder', async () => {
		world = await mission(MAP)
		ended(world, CINE['b1.herd.intro'])
		const herder = standing(world, UNIT.herder).find((each) => each !== world.named('herder'))!
		const kinsman = standing(world, UNIT.kinsman, PLAYER)[0]
		world.place(kinsman, { x: herder.pos.x + 1, z: herder.pos.z })
		// seen first: an order is for what its player can see
		play(world, 0.5)
		order(world, [kinsman], { type: 'attack', target: herder.id })
		play(world, 4)
		expect(world.state(herdState).raided).toBe(true)
	})

	it('comes out the same played twice (checkDeterminism, 30 s)', async () => {
		const report = await checkDeterminism(() => mission(MAP), { ticks: 30 * 30 })
		expect(report.twice).toBeNull()
	})
})
