/** Triage and the naming walk, tested with no page (`book-two.md` §5, §6, T20) */
import { createMap, createWorldFromMap, learn, setHeroLevel, type World } from '@v12-engine/engine'
import { order, run } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { hearthLight, lightHearth } from '../../src/game/systems/hearth'
import { ledgerOf } from '../../src/game/systems/ledger'
import { bodyFound, layBody, namesWalk } from '../../src/game/systems/naming'
import { addWounded, setWillow, triageOf, woundState } from '../../src/game/systems/triage'
import { MSG } from '../../src/ids'
import { status } from '../../src/look/status'
import { PLAYER, rules, UNIT } from '../../src/rules'

let world: World
afterEach(() => world?.dispose())

async function hall(): Promise<World> {
	world = await createWorldFromMap({ map: createMap({ width: 64, depth: 64, game: 'warden', name: 'After test' }), rules, seed: 13 })
	return world
}

/** Edrin, with what he needs learned and his mana full */
function edrin(at = { x: 30, z: 30 }) {
	const edrin = world.spawn(UNIT.edrin, PLAYER, at)
	setHeroLevel(world, edrin, 3)
	learn(world, edrin, 'fieldDressing')
	learn(world, edrin, 'triage')
	return edrin
}

const dress = (healer: ReturnType<typeof edrin>, target: { id: number; pos: { x: number; z: number } }) => {
	healer.mana = healer.maxMana
	order(world, [healer], { type: 'cast', ability: 'fieldDressing', target: target.id, point: target.pos })
	run(world, 6)
}

describe('triage', () => {
	it('loses a wounded whose clock runs out, and saves one treated in time', async () => {
		await hall()
		setWillow(world, 10)
		const healer = edrin()
		const soon = addWounded(world, { x: 31, z: 30 }, 20)
		const later = addWounded(world, { x: 29, z: 30 }, 900)
		expect(soon.get(woundState)).toBe('grave')
		expect(later.get(woundState)).toBe('light')
		run(world, 0.5)
		// the wrong order: the one with the long clock first, and the other's runs out meanwhile
		dress(healer, later)
		run(world, 16)
		expect(triageOf(world)).toMatchObject({ saved: 1, lost: 1, willow: 9 })
		expect(soon.alive).toBe(false)
		expect(ledgerOf(world).named).toBe(1)
	})

	it('saves the three gravest near Edrin with Triage for two willow, and nothing without willow', async () => {
		await hall()
		setWillow(world, 2)
		const healer = edrin()
		for (const [i, seconds] of [100, 200, 300, 900].entries()) addWounded(world, { x: 28 + i * 1.5, z: 32 }, seconds)
		run(world, 0.5)
		healer.mana = healer.maxMana
		order(world, [healer], { type: 'cast', ability: 'triage', point: healer.pos })
		run(world, 2)
		expect(triageOf(world)).toMatchObject({ saved: 3, willow: 0 })
		const left = [...world.units.values()].find((each) => each.alive && each.def.id === UNIT.wounded && each.get(woundState) !== 'saved')!
		run(world, 14)
		dress(healer, left)
		expect(triageOf(world).saved).toBe(3)
		expect(status(rules.report!(world, PLAYER)).map((line) => line.text)).toContain('Saved 3 · Lost 0 · Willow 0')
	})

	it('is a Surgeon’s to do slowly with no willow', async () => {
		await hall()
		const surgeon = world.spawn(UNIT.surgeon, PLAYER, { x: 30, z: 30 })
		const wounded = addWounded(world, { x: 31, z: 30 }, 600)
		run(world, 0.5)
		order(world, [surgeon], { type: 'cast', ability: 'tend', target: wounded.id, point: wounded.pos })
		run(world, 5)
		expect(triageOf(world).saved).toBe(0)
		run(world, 5)
		expect(triageOf(world).saved).toBe(1)
	})
})

describe('the naming walk', () => {
	it('knows a body when one of the Reach’s comes beside it, and Edrin’s writing it grows the light', async () => {
		await hall()
		const hearth = lightHearth(world, PLAYER, { x: 20, z: 20 })
		const before = hearth.get(hearthLight)!.radius
		const body = layBody(world, { x: 40, z: 40 }, MSG['b2.after.dead.01'])
		const found: { name: string }[] = []
		world.events.on(bodyFound, (payload) => found.push(payload))
		world.spawn(UNIT.kinsman, PLAYER, { x: 41.5, z: 40 })
		run(world, 1)
		expect(found).toEqual([expect.objectContaining({ body: body.id, name: MSG['b2.after.dead.01'] })])
		const healer = edrin({ x: 39, z: 41 })
		run(world, 0.5)
		order(world, [healer], { type: 'cast', ability: 'nameTheDead', target: body.id, point: body.pos })
		run(world, 3)
		expect(namesWalk(world)).toBe(1)
		expect(body.alive).toBe(false)
		expect(hearth.get(hearthLight)!.radius).toBeCloseTo(before + 0.3)
	})
})
