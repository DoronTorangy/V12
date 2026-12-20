/**
 * The credits (campaign plan SH1): the title and the sections scrolling up on the screen's own clock, its steps capped
 * so a tab out of sight does not jump to the end, and Esc or Back leaving
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'solid-js/web'
import { CreditsScreen } from '#client/app/creditsScene.tsx'

describe('the credits', () => {
	beforeEach(() => vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] }))
	afterEach(() => vi.useRealTimers())

	it('scroll the sections up on their own clock, and leave on Esc or Back', () => {
		const element = document.createElement('div')
		document.body.append(element)
		let left = 0
		const dispose = render(
			() => (
				<CreditsScreen
					title='The Long Road'
					sections={[
						{ title: 'Design', names: ['Ada', 'Grace'] },
						{ title: 'Music', names: ['Clara'] }
					]}
					speed={50}
					back={{ label: 'Back', run: () => left++ }}
				/>
			),
			element
		)
		const at = () => Number(element.querySelector<HTMLElement>('[data-credits]')!.dataset.creditsAt)
		expect([...element.querySelectorAll('[data-credits-section]')].map((section) => section.textContent)).toEqual(['DesignAdaGrace', 'MusicClara'])
		expect(element.querySelector('h1')?.textContent).toBe('The Long Road')
		vi.advanceTimersByTime(1000)
		expect(at()).toBeGreaterThan(0.9)
		expect(at()).toBeLessThan(1.1)
		// a frame long in coming (the tab out of sight) moves it on a tenth of a second at most
		const before = at()
		vi.advanceTimersToNextFrame()
		expect(at() - before).toBeLessThanOrEqual(0.1)
		window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
		;(element.querySelector('[data-credits-back]') as HTMLElement).click()
		expect(left).toBe(2)
		dispose()
		// gone: nothing listens or moves on
		window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
		expect(left).toBe(2)
	})
})
