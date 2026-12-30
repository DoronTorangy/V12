/**
 * Whether the player's people are seen, as one small sign on the screen: a moth. Its wings are closed while everybody is faded, half open
 * while somebody stands where they could be seen, open on their eyes and filling while somebody is being noticed, red while they are hunted.
 * There only in a mission where somebody keeps watch, with a sound as it changes
 */
import type { GameClientApi, GameFramePhase, HudWidgetDef } from '@v12-engine/client'
import { hunted, suspected, watching } from '../game/lib/index'
import { inFilm } from './watchers'

export type Seen = 'faded' | 'open' | 'noticed' | 'hunted'

/** What is played as it turns to each */
const SOUNDS: Record<Seen, string | undefined> = { faded: undefined, open: undefined, noticed: 'heartbeat', hunted: 'far-horn' }
const COLOURS: Record<Seen, string> = { faded: '#7ff0dc', open: '#e6dcff', noticed: '#ffc46a', hunted: '#ff5a52' }
/** How far the wings are open, in degrees they are turned away */
const WINGS: Record<Seen, number> = { faded: 72, open: 44, noticed: 12, hunted: 0 }

/** Who sees whom, from what the screen knows; nothing where nobody keeps watch */
export function seenNow({ entities, playerId }: Pick<GameClientApi['state'], 'entities' | 'playerId'>): { seen: Seen; much: number } | undefined {
	let watched = false
	let after = false
	let much = 0
	let shown = 0
	for (const { owner, isUnit, state } of entities.values()) {
		if (state.components?.[watching.id]) watched = true
		if (owner !== playerId || !isUnit) continue
		much = Math.max(much, (state.components?.[suspected.id] as number | undefined) ?? 0)
		if (state.components?.[hunted.id]) after = true
		if (!state.unseen) shown++
	}
	if (after) return { seen: 'hunted', much: 1 }
	if (much > 0) return { seen: 'noticed', much }
	return watched ? { seen: shown ? 'open' : 'faded', much: 0 } : undefined
}

const wing = (side: 1 | -1) => `
<g class="wing" data-side="${side}"><g transform="scale(${side} 1)">
	<path d="M3 34 C10 6 40 -2 58 8 C60 24 46 40 26 42 C40 44 44 58 34 66 C22 66 8 54 3 44 Z" fill="#1b1233" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>
	<path d="M6 36 L50 14 M6 40 L32 58" stroke="currentColor" stroke-width="1" opacity=".5"/>
	<circle cx="36" cy="23" r="9" fill="none" stroke="currentColor" stroke-width="2"/>
	<circle class="eye" cx="36" cy="23" r="7" fill="currentColor"/>
</g></g>`
const MOTH = `<svg viewBox="-64 -8 128 82" width="104" height="67" style="overflow:visible;display:block">${wing(-1)}${wing(1)}
<path d="M0 22 C5 28 4 52 0 62 C-4 52 -5 28 0 22 Z" fill="currentColor"/><path d="M-1 23 C-4 12 -10 8 -14 8 M1 23 C4 12 10 8 14 8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`

/** One game's sign: its element, and what it shows */
interface Sign {
	element: HTMLElement
	word: (seen: Seen) => string
	shows?: Seen
	/** How long it has been another than it shows: it is not turned by a blink */
	since: number
}
const signs = new WeakMap<HTMLElement, Sign>()
/** Seconds something calmer has to last before the sign says so; something worse it says at once */
const SETTLES = 0.35
const WORSE: Seen[] = ['faded', 'open', 'noticed', 'hunted']

function show(sign: Sign, now: { seen: Seen; much: number } | undefined): void {
	const { element } = sign
	element.style.opacity = now ? '1' : '0'
	if (!now) return
	for (const eye of element.querySelectorAll<SVGElement>('.eye'))
		eye.style.transform = `scale(${now.seen === 'noticed' ? now.much : now.seen === 'hunted' ? 1 : 0})`
	if (sign.shows === now.seen) return
	element.style.color = COLOURS[now.seen]
	for (const each of element.querySelectorAll<SVGElement>('.wing'))
		each.style.transform = `rotateY(${Number(each.dataset.side) * WINGS[now.seen]}deg)`
	element.querySelector('.word')!.textContent = sign.word(now.seen)
	sign.shows = now.seen
}

export const unseenSign: HudWidgetDef = {
	id: 'oathbone.unseen',
	place: 'top',
	order: 5,
	mount(element, client) {
		element.style.cssText =
			'opacity:0;transition:opacity .5s,color .25s;pointer-events:none;display:flex;flex-direction:column;align-items:center;gap:2px;margin-top:6px'
		element.style.filter = 'drop-shadow(0 0 7px currentColor) drop-shadow(0 2px 3px #0a0618)'
		element.innerHTML = `${MOTH}<div class="word" style="font-size:15px;letter-spacing:.06em;font-weight:600;text-shadow:0 1px 4px #0a0618,0 0 2px #0a0618"></div>`
		for (const each of element.querySelectorAll<SVGElement>('.wing'))
			each.style.cssText = 'transition:transform .35s cubic-bezier(.3,1.5,.5,1);transform-origin:0 0'
		for (const eye of element.querySelectorAll<SVGElement>('.eye'))
			eye.style.cssText = 'transition:transform .12s;transform-box:fill-box;transform-origin:center;transform:scale(0)'
		signs.set(client.root, { element, word: (seen) => client.words.text(`sign.${seen}`), since: 0 })
		return () => signs.delete(client.root)
	}
}

export const unseenPhase: GameFramePhase = {
	name: 'unseen',
	run({ dt }, client) {
		const film = client.ui.cinematic()
		if (film) inFilm.add(client.state)
		else inFilm.delete(client.state)
		const sign = signs.get(client.root)
		if (!sign) return
		const now = film ? undefined : seenNow(client.state)
		const calmer = now && sign.shows && WORSE.indexOf(now.seen) < WORSE.indexOf(sign.shows)
		sign.since = calmer ? sign.since + dt : 0
		if (calmer && sign.since < SETTLES) return
		if (now && sign.shows && now.seen !== sign.shows && !calmer) client.sounds.play(SOUNDS[now.seen])
		show(sign, now)
	}
}
