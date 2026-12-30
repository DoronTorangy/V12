/**
 * The dark before the first of the menus and before the duel, while its place is put up. That takes the page's whole
 * attention for moments at a time, and whatever moves meanwhile stops and starts. So the dark comes down first, the
 * place is put up behind it, and it lifts once the picture runs evenly. What moves on it (its coming and going, the ember) is
 * moved by the browser's compositor (`opacity`, `transform` alone), which goes on while the page is busy
 */

import type { LoadingLook } from '@v12-engine/client'

/** Milliseconds it takes to come down, and to lift */
const FALLS = 320
const LIFTS = 700

let cloth: HTMLDivElement | undefined
/** How many hold it down: a menu left while its place is being put up hands it to the next one */
let holds = 0

const STYLE = `
[data-curtain] { position: fixed; inset: 0; z-index: 60; background: #07060a; opacity: 0; pointer-events: none; will-change: opacity; transition: opacity ${LIFTS}ms ease-in }
[data-curtain='down'] { opacity: 1; pointer-events: auto; transition: opacity ${FALLS}ms ease-out }
[data-curtain] i { position: absolute; left: 50%; bottom: 13%; width: 9rem; height: 9rem; margin-left: -4.5rem; border-radius: 50%; will-change: opacity, transform;
	background: radial-gradient(circle, #ffd08a 0 1.6%, #e2701e 3.4%, rgb(196 66 12 / 0.34) 9%, rgb(120 34 8 / 0.13) 30%, transparent 66%); animation: curtain-ember 2.6s ease-in-out infinite alternate }
@keyframes curtain-ember { from { opacity: 0.35; transform: scale(0.82) } to { opacity: 1; transform: scale(1.08) } }
[data-curtain] b { position: absolute; left: 50%; bottom: calc(13% + 1rem); width: 15rem; height: 2px; margin-left: -7.5rem; background: linear-gradient(90deg, transparent, #e2701e 30%, #ffd08a 50%, #e2701e 70%, transparent);
	transform: scaleX(0); will-change: transform; transition: transform 500ms ease-out }
@media (prefers-reduced-motion: reduce) { [data-curtain] i { animation: none } }
`

/** Lets the dark down: `fallen` is when nothing is seen through it any more; `lift` lets go of it, once */
export function curtain(): { fallen: Promise<void>; lift(): void } {
	if (!cloth) {
		document.head.append(Object.assign(document.createElement('style'), { textContent: STYLE }))
		cloth = Object.assign(document.createElement('div'), { innerHTML: '<i></i><b></b>' })
		cloth.dataset.curtain = ''
		cloth.setAttribute('aria-hidden', 'true')
		document.body.append(cloth)
		// (its first look taken in, so that it comes down and is not simply there)
		cloth.getBoundingClientRect()
	}
	const already = holds > 0
	holds++
	cloth.dataset.curtain = 'down'
	let held = true
	return {
		fallen: already ? Promise.resolve() : new Promise((done) => setTimeout(done, FALLS + 40)),
		lift() {
			if (held && !--holds) cloth!.dataset.curtain = ''
			held = false
		}
	}
}

/** The loading screen of a film: the same dark, a line burning out from its middle as the files come */
export const inTheDark: LoadingLook = {
	mount(element, progress) {
		element.style.background = '#07060a'
		const dark = curtain()
		const line = cloth!.querySelector('b')!
		const burn = () => {
			const { done, total } = progress()
			line.style.transform = `scaleX(${total ? (done / total).toFixed(3) : 0})`
		}
		const burning = setInterval(burn, 200)
		return () => {
			clearInterval(burning)
			line.style.transform = ''
			dark.lift()
		}
	}
}

/** Frames in a row that have to come in time (`frames`, when none are asked) before a picture counts as running, how long one may take, and how long is waited for them at most */
const EVEN = { frames: 6, within: 42, most: 1600 }

/** Done once the page draws evenly again: the first frames of a place are its slowest, and nobody is to see them */
export function runsEvenly(frames = EVEN.frames): Promise<void> {
	return new Promise((done) => {
		const began = performance.now()
		let last = began
		let even = 0
		const frame = () => {
			const now = performance.now()
			even = now - last < EVEN.within ? even + 1 : 0
			last = now
			if (even >= frames || now - began > EVEN.most) done()
			else requestAnimationFrame(frame)
		}
		requestAnimationFrame(frame)
	})
}
