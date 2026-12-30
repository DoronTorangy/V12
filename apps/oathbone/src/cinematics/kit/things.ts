/** What a film puts beside its people: a blow's effects, a sound, a title, the words that say how to skip it */
import type { Cut } from '@v12-engine/client'
import type { Vec2 } from '@v12-engine/engine'
import type { Film } from './film'

/** A blow that lands, at a place and so high over the ground (`h`): its effects, its sound, the ground shaking, a flash of light */
export function blow(
	film: Film,
	at: Vec2 & { h?: number },
	how: { effects?: readonly string[]; scale?: number; sound?: string; shake?: number; flash?: number } = {}
): void {
	const { cut } = film
	for (const effect of how.effects ?? []) cut.fx(effect, { at: { x: at.x, z: at.z }, offset: [0, at.h ?? 0, 0], scale: how.scale ?? 1 })
	if (how.sound) cut.audio.sound(how.sound, { at: { x: at.x, z: at.z } })
	if (how.shake) cut.shake(how.shake)
	if (how.flash) film.flash(film.time, how.flash, 0.25)
}

/** A sound of the game's at a second of the film, heard from a place where one is given */
export function sound(film: Film, at: number, name: string, shape: Parameters<Cut['audio']['sound']>[1] = {}): void {
	film.at(at, () => void film.cut.audio.sound(name, shape))
}

/** A title on the screen between two seconds of the film, a smaller line under it, faded in and out over `fade` seconds */
export function title(film: Film, from: number, until: number, words: { title: string; under?: string }, fade = 1.5): void {
	film.during(from, until, () => {
		const card = document.createElement('div')
		card.style.cssText = `position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1.2vw;color:#e9d9a8;
			font-family:var(--font-display,Georgia,serif);text-align:center;opacity:0;transition:opacity ${fade}s ease;pointer-events:none;text-shadow:0 0 2vw rgba(233,190,110,.35)`
		const big = card.appendChild(document.createElement('div'))
		big.textContent = words.title
		// (a long name is set smaller, so that every one leaves the same air at its sides)
		big.style.cssText = `font-size:${Math.min(5.2, 72 / words.title.length).toFixed(2)}vw;white-space:nowrap;letter-spacing:.42em;margin-right:-.42em;text-transform:uppercase`
		if (words.under) {
			const small = card.appendChild(document.createElement('div'))
			small.textContent = words.under
			small.style.cssText = 'font-size:1.5vw;letter-spacing:.5em;margin-right:-.5em;text-transform:uppercase;opacity:.75'
		}
		const mounted = film.cut.ui.mount(card, { layer: 'hud' })
		requestAnimationFrame(() => (card.style.opacity = '1'))
		const leaving = setTimeout(() => (card.style.opacity = '0'), Math.max(until - film.time - fade, 0) * 1000)
		return () => {
			clearTimeout(leaving)
			mounted.remove()
		}
	})
}

/**
 * The words that say how to skip the film, shown only as it begins and for a while after a key or the mouse is
 * touched, and not over the whole of it (the client shows them for as long as a film that can be skipped plays)
 */
export function quietSkip(film: Film, seconds = 5): void {
	film.during(0, Infinity, () => {
		const rule = document.createElement('style')
		rule.textContent = '[data-cinematic-frame] button{transition:opacity .6s ease}[data-cinematic-frame].quiet button{opacity:0}'
		document.head.appendChild(rule)
		const frame = () => document.querySelector('[data-cinematic-frame]')
		let hiding: ReturnType<typeof setTimeout> | undefined
		const shown = () => {
			frame()?.classList.remove('quiet')
			clearTimeout(hiding)
			hiding = setTimeout(() => frame()?.classList.add('quiet'), seconds * 1000)
		}
		shown()
		addEventListener('pointermove', shown)
		addEventListener('keydown', shown)
		return () => {
			clearTimeout(hiding)
			removeEventListener('pointermove', shown)
			removeEventListener('keydown', shown)
			frame()?.classList.remove('quiet')
			rule.remove()
		}
	})
}
