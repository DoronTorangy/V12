/**
 * The ping wheel (indicators-plan P2): opened over a spot, an item picked by the angle the pointer is dragged at past
 * the dead zone, or by the keys round it, sent as it is let go (nothing in the middle, or the first as the game says),
 * its kinds on their cooldown dimmed; and drawn by the HUD as a ring of items with the picked one named
 */
import { describe, expect, it } from 'vitest'
import { render } from 'solid-js/web'
import { PingWheel, PlayerPings, presetPings } from '@v12-engine/client'
import { PingWheel as PingWheelView } from '#client/ui/hud/PingWheel.tsx'

function stand(look = {}) {
	const sent: string[] = []
	let time = 0
	const pings = new PlayerPings(
		{
			send: (point, kind, to) => sent.push(`${kind}@${point.x},${point.z}:${to}`),
			allowed: () => ['look', 'danger', 'missing', 'retreat'],
			warn: () => {},
			now: () => time
		},
		presetPings(['look', 'danger', 'missing', 'retreat'], { danger: { cooldown: 5 } })
	)
	const wheel = new PingWheel(pings, { slots: 4, ...look })
	return { wheel, pings, sent, tick: (s: number) => (time += s) }
}

describe('the ping wheel', () => {
	it('picks by the angle past the dead zone: up, right, down, left for four slots', () => {
		const { wheel } = stand()
		wheel.show({ x: 100, y: 100 }, { x: 5, z: 6 })
		const at = (x: number, y: number) => (wheel.aim({ x, y }), wheel.state()!.hovered)
		expect(at(100, 50)).toBe('look')
		expect(at(150, 100)).toBe('danger')
		expect(at(100, 150)).toBe('missing')
		expect(at(50, 100)).toBe('retreat')
		// within the dead zone: none
		expect(at(110, 95)).toBeNull()
	})

	it('sends what is picked at the spot it opened over, and closes', () => {
		const { wheel, sent } = stand()
		wheel.show({ x: 100, y: 100 }, { x: 5, z: 6 })
		wheel.aim({ x: 100, y: 160 })
		expect(wheel.release()).toBe('missing')
		expect(sent).toEqual(['missing@5,6:allies'])
		expect(wheel.open).toBe(false)
	})

	it('sends nothing let go in the middle, or the first, as the game says; nothing once put away', () => {
		const quiet = stand()
		quiet.wheel.show({ x: 0, y: 0 }, { x: 1, z: 1 })
		expect(quiet.wheel.release()).toBeUndefined()
		const eager = stand({ release: 'default' })
		eager.wheel.show({ x: 0, y: 0 }, { x: 1, z: 1 })
		expect(eager.wheel.release()).toBe('look')
		eager.wheel.show({ x: 0, y: 0 }, { x: 1, z: 1 })
		eager.wheel.cancel()
		expect(eager.wheel.release()).toBeUndefined()
		expect(eager.sent).toEqual(['look@1,1:allies'])
	})

	it('goes round with the keys, and by an angle', () => {
		const { wheel } = stand()
		wheel.show({ x: 0, y: 0 }, { x: 1, z: 1 })
		wheel.turn(1)
		expect(wheel.state()!.hovered).toBe('look')
		wheel.turn(-1)
		expect(wheel.state()!.hovered).toBe('retreat')
		wheel.aimAt(Math.PI / 2)
		expect(wheel.state()!.hovered).toBe('missing')
	})

	it('dims a kind on its cooldown, and does not send it', () => {
		const { wheel, sent, tick } = stand()
		wheel.show({ x: 0, y: 0 }, { x: 1, z: 1 })
		wheel.aimAt(0)
		wheel.release()
		wheel.show({ x: 0, y: 0 }, { x: 1, z: 1 })
		expect(wheel.state()!.items.find((item) => item.def.id === 'danger')!.ready).toBe(false)
		wheel.aimAt(0)
		expect(wheel.release()).toBeUndefined()
		tick(6)
		wheel.show({ x: 0, y: 0 }, { x: 1, z: 1 })
		expect(wheel.state()!.items.every((item) => item.ready)).toBe(true)
		expect(sent).toEqual(['danger@1,1:allies'])
	})

	it('does not open where there is nothing to ping with', () => {
		const pings = new PlayerPings({ send: () => {}, allowed: () => [], warn: () => {}, now: () => 0 })
		const wheel = new PingWheel(pings)
		expect(wheel.show({ x: 0, y: 0 }, { x: 0, z: 0 })).toBe(false)
		expect(wheel.open).toBe(false)
	})
})

describe('the wheel as the HUD draws it', () => {
	it('is a ring of the kinds while open, the picked one marked and named, those on cooldown dimmed; none for a canvas wheel', () => {
		const { wheel, tick } = stand()
		const host = document.createElement('div')
		document.body.append(host)
		const client = { pingWheel: wheel } as never
		const dispose = render(() => <PingWheelView client={client} />, host)
		expect(host.querySelector('[data-ping-wheel]')).toBeNull()
		wheel.show({ x: 0, y: 0 }, { x: 1, z: 1 })
		wheel.aimAt(0)
		wheel.release()
		tick(1)
		wheel.show({ x: 200, y: 120 }, { x: 1, z: 1 })
		wheel.aimAt(-Math.PI / 2)
		const items = [...host.querySelectorAll<HTMLElement>('[role=menuitem]')]
		expect(items.map((item) => item.dataset.ping)).toEqual(['look', 'danger', 'missing', 'retreat'])
		expect(items[0].dataset.hovered).toBe('')
		expect(items[1].getAttribute('aria-disabled')).toBe('true')
		expect(host.querySelector('[data-ping-wheel]')!.textContent).toContain('Look')
		wheel.cancel()
		expect(host.querySelector('[data-ping-wheel]')).toBeNull()
		wheel.look = { ...wheel.look, render: 'canvas' }
		wheel.show({ x: 0, y: 0 }, { x: 1, z: 1 })
		expect(host.querySelector('[data-ping-wheel]')).toBeNull()
		dispose()
	})
})
