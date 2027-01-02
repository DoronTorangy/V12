/** The hero led by the button held down: a click on an enemy that slides a little is an attack still, and past the land's edge it goes on */
import type { GameClientApi } from '@v12-engine/client'
import { describe, expect, it } from 'vitest'
import { steerPhase } from '../src/centuries/look/steer'

/** A game's screen as far as the phase asks: ten pixels to a cell, the land's edge at 1000 pixels, an enemy under the first 100 */
function screen() {
	const root = document.createElement('div')
	const canvas = root.appendChild(document.createElement('canvas'))
	document.body.append(root)
	const sent: { type: string; point?: { x: number; z: number } }[] = []
	const hero = { id: 7, health: 100, isHero: true, owner: 1, def: { id: 'tidesworn', hero: {} }, pos: { x: 0, z: 0 } }
	const client = {
		root,
		state: { playerId: 1, entities: new Map([[7, hero]]), hero },
		pointer: undefined as { x: number; y: number } | undefined,
		inputLocked: false,
		controller: { mode: { kind: 'normal' } },
		keys: { is: () => true },
		entityAt: (x: number) => (x < 100 ? 99 : null),
		groundAt: (x: number, y: number) => (x < 1000 ? { x: x / 10, z: y / 10 } : null),
		groundToward: (x: number, y: number) => ({ x: Math.min(x, 1000) / 10, z: y / 10 }),
		session: { send: (command: (typeof sent)[number]) => void sent.push(command) },
		fx: { play: () => undefined }
	}
	const point = (x: number, y: number) => void (client.pointer = { x, y })
	const frames = (seconds: number) => {
		for (let t = 0; t < seconds; t += 1 / 60) steerPhase.run({ dt: 1 / 60 } as never, client as unknown as GameClientApi)
	}
	frames(0.01)
	const press = (x: number, y: number) => {
		point(x, y)
		canvas.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 2, clientX: x, clientY: y }))
	}
	return { sent, press, point, frames }
}

describe('leading the hero', () => {
	it('lets a quick click on an enemy that slides be the attack it was', () => {
		const { sent, press, point, frames } = screen()
		press(95, 50)
		point(110, 50)
		frames(0.1)
		expect(sent).toEqual([])
	})

	it('leads away from an enemy once the button is held and the pointer off them', () => {
		const { sent, press, point, frames } = screen()
		press(95, 50)
		point(110, 50)
		frames(0.5)
		expect(sent[0]).toMatchObject({ type: 'smart', point: { x: 11, z: 5 } })
	})

	it('goes on to the edge where the pointer is past the land', () => {
		const { sent, press, point, frames } = screen()
		press(500, 50)
		point(1400, 80)
		frames(0.5)
		expect(sent[0]).toMatchObject({ point: { x: 100, z: 8 } })
	})
})
