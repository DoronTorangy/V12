/**
 * A plate that stays the same brings no shapes (`UnitHudLayer.placeSteady`), where the overlay keeps a picture of it
 * (`kept`): laid out again when what was told of its unit changed, when it is selected, every tenth of a second
 * whatever it is, and every frame for a while once its shapes changed with nothing told. With nobody keeping pictures,
 * every plate brings its shapes every frame, as it always did
 */
import { describe, expect, it } from 'vitest'
import { LocalSession } from '@v12-engine/engine'
import { GameState } from '#client/client/GameState'
import { UnitHudLayer, type UnitHudSource } from '#client/client/game/unitHud'
import { PLAYER, testWorld } from './helpers'

const projectTo = (x: number, _y: number, z: number, out: { x: number; y: number }) => {
	out.x = x * 20
	out.y = z * 20
	return true
}

async function setup(game?: UnitHudSource) {
	const world = await testWorld()
	const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
	world.step()
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, 1)
	state.apply(session.snapshot())
	const clock = { now: 0 }
	const layer = new UnitHudLayer(state, world.terrain, () => 2, { game, now: () => clock.now })
	/** A frame a 240th of a second after the last: how many shapes the plates brought, and whether the soldier's brought none */
	const frame = (selected: number[] = [], dt = 1 / 240) => {
		clock.now += dt
		const ops = layer.collect(1, new Set(selected), undefined, true, projectTo)
		const { groups } = layer
		const at = groups.entity.indexOf(soldier.id)
		return { shapes: ops.count, same: at >= 0 && at < groups.count && groups.same[at] }
	}
	return { world, session, state, layer, soldier, frame, clock }
}

describe('a plate that stays the same', () => {
	it('brings its shapes every frame where nobody keeps a picture of it', async () => {
		const { frame } = await setup()
		for (let i = 0; i < 6; i++) {
			const drawn = frame()
			expect([drawn.shapes > 0, drawn.same]).toEqual([true, false])
		}
	})

	it('brings none once it was the same three layouts running, and its picture is kept', async () => {
		const { frame, layer, soldier } = await setup()
		const asked: number[] = []
		layer.kept = (entity) => (asked.push(entity), true)
		// laid out, and the same twice more
		for (let i = 0; i < 3; i++) expect(frame().same).toBe(false)
		expect(asked).toEqual([])
		const none = frame()
		expect([none.shapes, none.same]).toEqual([0, true])
		expect(asked).toEqual([soldier.id])
		// the overlay has no picture of it (the sheet started over): laid out
		layer.kept = () => false
		expect(frame().same).toBe(false)
	})

	it('is laid out again when what was told of its unit changed, and when it is selected', async () => {
		const { frame, layer, world, session, state, soldier } = await setup()
		layer.kept = () => true
		for (let i = 0; i < 3; i++) frame()
		expect(frame().same).toBe(true)
		// hurt: told anew
		soldier.health -= 10
		world.step()
		state.apply(session.snapshot())
		expect(frame().same).toBe(false)
		for (let i = 0; i < 2; i++) frame()
		expect(frame().same).toBe(true)
		// selected: another plate, or the same one asked for another way
		expect(frame([soldier.id]).same).toBe(false)
	})

	it('is laid out anew every tenth of a second or so, whatever it is', async () => {
		const { frame, layer } = await setup()
		layer.kept = () => true
		for (let i = 0; i < 3; i++) frame()
		// 240 frames a second: laid out some 8 to 10 times in a second of them, not 240
		let laid = 0
		for (let i = 0; i < 240; i++) if (!frame().same) laid++
		expect(laid).toBeGreaterThanOrEqual(7)
		expect(laid).toBeLessThanOrEqual(14)
	})

	it('is laid out every frame for a while once its shapes changed with nothing told of its unit', async () => {
		// a bar that fills by the clock alone
		let fill = 0.5
		const plate = { show: 'always' as const, items: [{ bar: () => fill, width: 40, height: 4 }] }
		const { frame, layer } = await setup(() => plate)
		layer.kept = () => true
		const laidOut = (frames: number) => {
			let laid = 0
			for (let i = 0; i < frames; i++) if (!frame().same) laid++
			return laid
		}
		expect(laidOut(3)).toBe(3)
		expect(frame().same).toBe(true)
		// it moves: seen at its next layout (a tenth of a second or so), and laid out every frame from then
		fill = 0.6
		expect(laidOut(36)).toBeGreaterThanOrEqual(1)
		fill = 0.7
		expect(laidOut(240)).toBe(240)
		// two seconds after it last moved, it rests again
		laidOut(300)
		expect(laidOut(60)).toBeLessThan(20)
	})

	it('is laid out every frame where the game’s code makes its plate anew each time: never the same plate', async () => {
		const { frame, layer } = await setup(() => ({ show: 'always', items: [{ bar: 'health', width: 40, height: 4 }] }))
		layer.kept = () => true
		for (let i = 0; i < 12; i++) expect(frame().same).toBe(false)
	})
})
