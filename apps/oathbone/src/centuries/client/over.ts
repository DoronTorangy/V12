/**
 * What the client lays over a match: its menu (Escape), with no more lines than a match has use for, and its end. The core falls slowly with the camera
 * on it, one word stands there, and the field at dawn comes with what everybody did (`screens/results.tsx`)
 */
import type { GameClient, GameView, HudClient, MenuEntry } from '@v12-engine/client'
import type { GoTo } from '@v12-engine/client/app'
import { createEffect, createRoot, createSignal } from 'solid-js'
import '../../look/hud'
import '../../look/hudMenu.css'
import { SIDES } from '../numbers'
import type { MatchTold } from '../report'
import { settingsLook } from './settings'
import './over.css'

export interface Result {
	outcome: 'victory' | 'defeat'
	/** The seat of who looks at it */
	me: number
	match: MatchTold
}

export interface Ways {
	goTo: GoTo
	me: number
	/** Where the cores stand, and whose each is */
	cores: readonly { owner?: number; x: number; z: number }[]
}

// ---- the menu

/** Whether leaving was asked for, and has to be said once more */
const [leaving, setLeaving] = createSignal(false)

const entries = (client: { menu: GameClient['menu']; session: GameClient['session'] }): MenuEntry[] => {
	const { menu } = client
	if (leaving())
		return [
			{
				id: 'ask',
				label: menu.pauses ? 'The match ends here' : 'Your side goes on without you',
				disabled: true,
				run: () => {}
			},
			{ id: 'stay', label: 'Stay', run: () => setLeaving(false) },
			{ id: 'leave', label: 'Leave', run: () => void menu.leave() }
		]
	return [
		{ id: 'resume', label: 'Resume', run: () => menu.close() },
		{ id: 'settings', label: 'Settings', run: () => menu.go('settings') },
		{ id: 'keys', label: 'Keys', run: () => menu.go('keys') },
		{ id: 'leave', label: 'Leave the match', run: () => setLeaving(true) }
	]
}

let unwatch: (() => void) | undefined
/** The menu opened again begins with its first lines, whatever it was left at */
export function watched(client: GameClient): void {
	unwatch?.()
	setLeaving(false)
	unwatch = createRoot((dispose) => {
		createEffect(() => !client.menu.open() && setLeaving(false))
		return dispose
	})
}

// ---- the end

/** How fast the world goes as a core falls, and when each thing comes, in milliseconds from the end */
const SLOW = 0.3
const TIMES = { glides: 1500, word: 1500, hurry: 900, leaves: 6200 }

function ends(client: HudClient, outcome: Result['outcome'], { goTo, me, cores }: Ways): () => void {
	const { root, sounds } = client
	const layer = Object.assign(document.createElement('div'), { className: 'rcc-end' })
	layer.dataset.rccEnd = outcome
	layer.setAttribute('role', 'status')
	const word = document.createElement('h1')
	word.textContent = outcome === 'victory' ? 'Victory' : 'Defeat'
	layer.append(word)
	root.append(layer)
	root.dataset.rccEnded = outcome
	client.menu.close()

	const ours = (SIDES.sworn.seats as readonly number[]).includes(me) ? 'sworn' : 'forsworn'
	const fallen = outcome === 'defeat' ? ours : ours === 'sworn' ? 'forsworn' : 'sworn'
	const core = cores.find(({ owner }) => owner === SIDES[fallen].keeper)
	const still = matchMedia('(prefers-reduced-motion: reduce)').matches
	if (core) (client as unknown as GameClient).camera.lookAt(core, { seconds: TIMES.glides / 1000, ease: 'outCubic' })
	const pace = client.speed
	if (!still) client.speed = pace * SLOW
	sounds.play('time-slows', undefined, 0.8, 0, 'ui')

	let left = false
	const leave = () => {
		const match = client.state.report.match as MatchTold | undefined
		if (left || !match) return
		left = true
		goTo({ id: 'home' }, { results: { outcome, me, match } } as never)
	}
	const timers = [
		setTimeout(() => {
			layer.dataset.word = ''
			sounds.play(outcome, undefined, 1, 0, 'music')
		}, TIMES.word),
		setTimeout(leave, TIMES.leaves)
	]
	// (who has seen enough goes on with any key)
	const began = performance.now()
	const hurry = (event: Event) => {
		event.preventDefault()
		event.stopPropagation()
		if (performance.now() - began > TIMES.word + TIMES.hurry) leave()
	}
	layer.addEventListener('pointerdown', hurry)
	// (or any button of a controller)
	layer.dataset.padScope = ''
	addEventListener('keydown', hurry, true)
	return () => {
		for (const timer of timers) clearTimeout(timer)
		removeEventListener('keydown', hurry, true)
		client.speed = pace
		delete root.dataset.rccEnded
		layer.remove()
	}
}

/** The match's look with the client's own menu and end on it */
export function clientView(view: GameView, ways: Ways): GameView {
	return {
		...view,
		hud: {
			...view.hud,
			theme: 'oak',
			settings: { ...view.hud?.settings, ...settingsLook },
			menu: { standard: false, entries },
			outcome: { mount: (_element, client, outcome) => ends(client, outcome, ways) }
		}
	}
}
