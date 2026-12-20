/**
 * Giving up and pausing on the pause menu (S53): Give up asks first (its page), a pause of one's own is offered on a
 * server with how many are left, and a pause a player asked for can be ended by anyone
 */
import { Words } from '#client/client/language'
import { describe, expect, it } from 'vitest'
import { createSignal } from 'solid-js'
import { createPauseMenu } from '#client/client/screens/menu'
import type { EndingsController, ServerPause } from '#client/client/screens/endings'
import type { GameClientApi } from '#client/client/clientApi'

function standIn(online: boolean) {
	const [paused, setPaused] = createSignal<ServerPause | null>(null)
	const [left, setLeft] = createSignal(3)
	const sent: string[] = []
	const endings: EndingsController = {
		online,
		canSurrender: () => true,
		surrender: () => void sent.push('surrender'),
		pausesLeft: left,
		canPause: () => online && !paused() && left() > 0,
		pause: () => void sent.push('pause'),
		paused,
		resume: () => void sent.push('resume')
	}
	const client = { view: {}, session: { can: {} }, endings, words: new Words() } as GameClientApi
	const menu = createPauseMenu(client)
	return { menu, sent, setPaused, setLeft }
}

describe('the pause menu’s endings', () => {
	it('offers Give up, which asks first, and no pause in a game played in the page', () => {
		const { menu } = standIn(false)
		const ids = menu.entries().map((entry) => entry.id)
		expect(ids).toContain('surrender')
		expect(ids).not.toContain('pause')
		menu.show()
		menu
			.entries()
			.find((entry) => entry.id === 'surrender')!
			.run({} as GameClientApi)
		expect(menu.page()).toBe('surrender')
	})

	it('offers a pause on a server with how many are left, and going on from one a player asked for', () => {
		const { menu, sent, setPaused, setLeft } = standIn(true)
		const pause = () => menu.entries().find((entry) => entry.id === 'pause')
		expect(pause()?.label).toBe('Pause the game (3 left)')
		menu.show()
		pause()!.run({} as GameClientApi)
		expect(sent).toEqual(['pause'])
		expect(menu.open()).toBe(false)

		setPaused({ player: 2, name: 'East', until: Date.now() + 30_000 })
		expect(pause()).toBeUndefined()
		menu
			.entries()
			.find((entry) => entry.id === 'goOn')!
			.run({} as GameClientApi)
		expect(sent).toEqual(['pause', 'resume'])

		setPaused(null)
		setLeft(0)
		expect(pause()?.disabled).toBe(true)
		expect(pause()?.label).toBe('Pause the game (0 left)')
	})
})
