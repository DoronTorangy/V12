/**
 * UI pinned to the world (item 53): elements of the page that go with an entity or a spot of the map, hidden when out
 * of the view, and gone with their entity
 */
import { describe, expect, it } from 'vitest'
import { LocalSession } from '@v12-engine/engine'
import { GameState } from '#client/client/GameState'
import { WorldPins } from '#client/client/game/pins'
import { PLAYER, testWorld } from './helpers'

/** As much of an element as the pins use: its style, and being taken out of the page */
function element() {
	const out = { style: {} as Record<string, string>, removed: false, remove: () => (out.removed = true) }
	return out
}

async function setUp() {
	const world = await testWorld()
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(session.registry, session.playerId, session.team)
	const appended: unknown[] = []
	const layer = { append: (child: unknown) => appended.push(child) }
	// a view from straight above, 10 pixels to a unit, panned by `view.pan`; what is left of x = 0 is behind the camera
	const view = { pan: 0 }
	const pins = new WorldPins(
		layer as unknown as HTMLElement,
		state,
		world.terrain,
		() => 1,
		(x, _y, z, out) => {
			if (x < 0) return false
			out.x = (x - view.pan) * 10
			out.y = z * 10
			return true
		}
	)
	const step = () => {
		for (const snapshot of session.update(1 / world.tickRate)) state.apply(snapshot)
	}
	return { world, session, state, pins, appended, step, view }
}

describe('pins', () => {
	it('go with their entity, are hidden out of the view, and are gone with it', async () => {
		const { world, state, pins, appended, step, view } = await setUp()
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 12 })
		step()
		const label = element()
		let removed = false
		pins.pin(label as unknown as HTMLElement, { entity: soldier.id }, { onRemoved: () => (removed = true) })
		expect(appended).toEqual([label])
		expect(label.style.visibility).toBe('hidden')

		pins.update(1, 800, 600)
		expect(label.style.visibility).toBe('')
		expect(label.style.transform).toBe('translate(100px, 120px) translate(-50%, -100%)')

		// the view goes on to the left, so that the soldier is out of it to the right, then back half the way
		view.pan = -100
		pins.update(1, 800, 600)
		expect(label.style.visibility).toBe('hidden')
		view.pan = -10
		pins.update(1, 800, 600)
		expect(label.style.visibility).toBe('')
		expect(label.style.transform).toBe('translate(200px, 120px) translate(-50%, -100%)')

		world.kill(soldier)
		step()
		expect(state.get(soldier.id)).toBeUndefined()
		pins.update(1, 800, 600)
		expect(label.removed).toBe(true)
		expect(removed).toBe(true)
		expect(pins.size).toBe(0)
	})

	it('stay at a spot of the map, hide behind the camera, move, and go when taken out or cleared', async () => {
		const { pins } = await setUp()
		const marker = element()
		const pin = pins.pin(marker as unknown as HTMLElement, { x: 5, z: 5 }, { anchor: 'center' })
		pins.update(1, 800, 600)
		expect(marker.style.transform).toBe('translate(50px, 50px) translate(-50%, -50%)')
		pin.move({ x: -3, z: 5 })
		pins.update(1, 800, 600)
		expect(marker.style.visibility).toBe('hidden')
		pin.remove()
		expect(marker.removed).toBe(true)

		const other = element()
		pins.pin(other as unknown as HTMLElement, { x: 1, z: 1 })
		pins.clear()
		expect(other.removed).toBe(true)
		expect(pins.size).toBe(0)
	})
})

describe('pins at a spot (S48)', () => {
	it('can be moved by pixels, and hidden while the spot is in the fog', async () => {
		const { world, state, appended } = await setUp()
		void appended
		let seen = false
		const pins = new WorldPins(
			{ append: () => {} } as HTMLElement,
			state,
			world.terrain,
			() => 1,
			(x, _y, z, out) => ((out.x = x * 10), (out.y = z * 10), true),
			() => seen
		)
		const marker = element()
		pins.pin(marker as unknown as HTMLElement, { x: 5, z: 6 }, { anchor: 'center', offset: { x: 4, y: -2 }, hideWhenUnseen: true })
		pins.update(1, 800, 600)
		expect(marker.style.visibility).toBe('hidden')
		seen = true
		pins.update(1, 800, 600)
		expect(marker.style.visibility).toBe('')
		expect(marker.style.transform).toBe('translate(54px, 58px) translate(-50%, -50%)')
		// without the option it shows in the fog too
		const plain = element()
		seen = false
		pins.pin(plain as unknown as HTMLElement, { x: 5, z: 6 })
		pins.update(1, 800, 600)
		expect(plain.style.visibility).toBe('')
	})
})
