/**
 * The loading screen before the first of the menus and before the films, while their place is put up: the game's name in iron,
 * the war dim behind it, a chain that comes to a glow as the files come. It is written in `index.html` and drawn by
 * `public/loading.css`, so that it is there from the page's first paint on. Putting a place up takes the page's whole attention
 * for moments at a time: so the dark comes down first, the place is put up behind it, and it lifts once the picture runs evenly
 */

import type { LoadingLook, LoadProgress } from '@v12-engine/client'

/** Milliseconds it takes to come down (`loading.css`) */
const FALLS = 320
/** How hot the chain is before any file has come, and while the last of a place is put up */
const [COLD, READY] = [0.06, 0.94]

/** How many hold it down: a menu left while its place is being put up hands it to the next one */
let holds = 0
let heat = COLD

/** How far the chain is hot, 0 to 1: never less than it was, though more files are heard of as the first ones come */
function hot(share: number): void {
	heat = Math.max(heat, share)
	screenOf()?.style.setProperty('--heat', heat.toFixed(3))
}

const screenOf = (): HTMLElement | null => document.querySelector<HTMLElement>('[data-curtain]')

export interface Curtain {
	/** When nothing is seen through it any more */
	fallen: Promise<void>
	/** Lets go of it, once */
	lift(): void
}

/** Lets the dark down */
export function curtain(): Curtain {
	const screen = screenOf()
	const already = screen?.dataset.curtain === 'down'
	if (!already) {
		// (the chain is cold again before it is seen)
		heat = COLD
		hot(COLD)
	}
	holds++
	if (screen) screen.dataset.curtain = 'down'
	let held = true
	return {
		fallen: already || !screen ? Promise.resolve() : new Promise((done) => setTimeout(done, FALLS + 40)),
		lift() {
			if (!held) return
			held = false
			if (--holds) return
			hot(1)
			if (screen) screen.dataset.curtain = ''
		}
	}
}

/** The chain comes to a glow with a place's files; what it gives back stops it */
export function heats(progress: () => LoadProgress): () => void {
	const burn = () => {
		const { done, total } = progress()
		if (total) hot(COLD + (READY - COLD) * (done / total))
	}
	burn()
	const burning = setInterval(burn, 150)
	return () => clearInterval(burning)
}

/** The loading screen of a film */
export const inTheDark: LoadingLook = {
	mount(element, progress) {
		element.style.background = '#07060a'
		const dark = curtain()
		const cools = heats(progress)
		return () => {
			cools()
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
