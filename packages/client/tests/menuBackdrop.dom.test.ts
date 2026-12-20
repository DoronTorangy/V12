/**
 * A menu's living backdrop eases in as its game is on (LD2): out of sight while it loads, shown with no loading text
 * once the run has its client. The HUD is not what is tried: a mount that only starts the run, as the real one does
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Logger } from '@v12-engine/engine'
import { asGameScene, menuScene, startApp } from '@v12-engine/client/app'
import { createUi } from '#client/client/ui'

vi.mock('#client/ui/loadGame', () => ({
	loadGame: async () => ({
		GameMount: (props: { run: { start: (place: object) => void } }) => {
			const page = document.createElement('main')
			queueMicrotask(() => props.run.start({ canvas: document.createElement('canvas'), overlay: document.createElement('canvas'), root: page }))
			return page
		}
	})
}))

afterEach(() => document.body.replaceChildren())

/** What of a client a run needs: nothing drawn, no engine */
function standIn() {
	return {
		ui: createUi(),
		log: new Logger(),
		session: { registry: { game: 'melee' } },
		view: {},
		menu: { setScene: () => {} },
		preload: async () => {},
		prepare: async () => {},
		start: () => {},
		dispose: () => {},
		words: { text: (key: string) => key, textOr: (key: string) => key, message: (key: string) => key },
		runtime: { stores: {} },
		onStop: () => () => {}
	}
}

describe('a menu’s living backdrop (LD2)', () => {
	const backdrop = (target: HTMLElement) => target.querySelector<HTMLElement>('[data-menu-behind] > [data-backdrop]')!
	it('eases the picture in as the game is on', async () => {
		let on!: () => void
		const game = asGameScene({
			id: 'behind',
			name: 'Behind',
			load: async () => {
				await new Promise<void>((resolve) => (on = resolve))
				return standIn() as never
			}
		})
		const target = document.createElement('div')
		document.body.append(target)
		void startApp({ target, scenes: [menuScene({ id: 'home', name: 'Home', title: 'Home', buttons: [], behind: game })], start: 'home' })
		await expect.poll(() => on, { timeout: 20_000 }).toBeTypeOf('function')
		expect(backdrop(target).dataset['backdrop']).toBe('loading')
		on()
		await expect.poll(() => backdrop(target).dataset['backdrop']).toBe('on')
		expect(backdrop(target).style.opacity).toBe('1')
	}, 30_000)
})
