/**
 * The client as a HUD has it (design review U6): an object of its own, read through to the client as it is now, with
 * nothing of the renderer or the world in it
 */
import { describe, expect, it } from 'vitest'
import type { GameClient } from '#client/client/GameClient'
import type { GameClientApi } from '#client/client/clientApi'
import { hudClientOf } from '#client/client/hudClient'
import { testClient } from '#client/api/testing'

describe('the client as a HUD has it', () => {
	it('is not the client, and has neither its renderer nor its world', () => {
		const client = testClient<Pick<GameClient, 'attachMinimap' | 'fps' | 'world'>>({ fps: 60, debug: { world: {} }, world: {} })
		const hud = hudClientOf(client)
		expect(hud).not.toBe(client)
		for (const name of ['debug', 'world', 'renderer', 'candidates']) expect(name in hud).toBe(false)
		expect(hud.ui).toBe(client.ui)
	})

	it('reads each member through to the client as it is now, and sets the speed on it', () => {
		const ran: string[] = []
		const client = testClient<Pick<GameClient, 'attachMinimap'>>({ saves: undefined, speed: 1, runAction: (id: string) => void ran.push(id), freeze: () => (ran.push('still'), () => void ran.push('on')) })
		const hud = hudClientOf(client)
		expect(hud.saves).toBeUndefined()
		const saves = {} as GameClientApi['saves']
		Object.assign(client, { saves })
		expect(hud.saves).toBe(saves)
		hud.speed = 0
		expect(client.speed).toBe(0)
		hud.runAction('call')
		expect(ran).toEqual(['call'])
		// a screen of the game's own holds the picture, and lets it go
		hud.freeze()()
		expect(ran).toEqual(['call', 'still', 'on'])
	})
})
