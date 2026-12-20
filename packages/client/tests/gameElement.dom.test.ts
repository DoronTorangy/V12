/**
 * A game in its own element (L16, L19): its theme was written onto the whole page, with shadcn's names, and one game's
 * end took another's away; what floated (tooltips, toasts, dialogs, menus) was one set for the page, shown by the app's
 * one root, so a game mounted without it had no tooltips and dialogs that never answered
 */
import { afterEach, describe, expect, it } from 'vitest'
import { ThemeControl } from '#client/client/theme'
import { OverlayRoot, render } from '#client/ui/kit/index'
import { createOverlays } from '#client/ui/kit/overlays'

afterEach(() => document.body.replaceChildren())

describe('a theme on the game’s element', () => {
	it('stays there: the page keeps its look, and one game’s end leaves another’s', () => {
		const [a, b] = [document.createElement('main'), document.createElement('main')]
		document.body.append(a, b)
		const first = new ThemeControl({ accent: '#ff0000' }, a)
		const second = new ThemeControl({ accent: '#00ff00' }, b)
		expect(document.documentElement.style.getPropertyValue('--vg-accent')).toBe('')
		first.dispose()
		expect(a.style.getPropertyValue('--vg-accent')).toBe('')
		expect(b.style.getPropertyValue('--vg-accent')).toBe('#00ff00')
		second.dispose()
	})
})

describe('overlays of a place', () => {
	it('are each its own, and go with it: a dialog open answers nothing', async () => {
		const app = createOverlays()
		const game = createOverlays()
		game.toast('wave 3')
		const answer = game.confirm({ title: 'Leave?' })
		expect(app.toasts()).toEqual([])
		expect(game.toasts()).toHaveLength(1)
		expect(game.dialogs()).toHaveLength(1)
		game.clear()
		expect(await answer).toBe(false)
		expect(game.toasts()).toEqual([])
	})

	it("show a tooltip once, by the scope it is in, in Ark's tooltip, and say it to a screen reader", async () => {
		const game = document.createElement('main')
		const button = document.createElement('button')
		button.dataset.tip = 'Attack'
		button.dataset.tipKey = 'A'
		game.append(button)
		const outside = document.createElement('div')
		document.body.append(game, outside)
		// the app's, and the game's own: what is in the game is the game's to show
		const page = render(outside, OverlayRoot, { overlays: createOverlays() })
		const own = render(game, OverlayRoot, { overlays: createOverlays(), mount: game })
		button.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }))
		await new Promise((resolve) => setTimeout(resolve, 450))
		const shown = [...document.querySelectorAll<HTMLElement>('[role=tooltip]')]
		// the game's own box, in the game's element: not the page's as well
		expect(shown).toHaveLength(1)
		expect(game.contains(shown[0])).toBe(true)
		expect(shown[0].textContent).toBe('AttackA')
		expect(shown[0].getAttribute('data-scope')).toBe('tooltip')
		expect(button.getAttribute('aria-describedby')).toBe(shown[0].id)
		// off it, it goes
		button.dispatchEvent(new PointerEvent('pointerout', { bubbles: true }))
		await new Promise((resolve) => setTimeout(resolve, 50))
		expect(document.querySelector('[role=tooltip]')).toBeNull()
		expect(button.hasAttribute('aria-describedby')).toBe(false)
		own()
		expect(game.dataset.tips).toBeUndefined()
		page()
	})
})
