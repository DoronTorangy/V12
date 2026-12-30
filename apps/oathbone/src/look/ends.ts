/**
 * How a mission ends on the screen. Lost: the world slows and its colour runs out, black closes in from the sides, blood strikes the picture and
 * runs, and one word stands there; nothing else for a breath, then why, and what can be done. Won: the same quiet, with no blood in it: in this
 * story it only means that somebody still stands.
 *
 * The pictures are `art/ui/ends.py`'s, the look is `hudEnds.css`. A film that tells of the end comes first (`filmIsOn`)
 */
import type { GameView, HudClient } from '@v12-engine/client'

type Outcome = 'victory' | 'defeat'

/** When each thing comes, in milliseconds from the end; `ready` is when the reason and the ways on are there */
const TIMES = {
	defeat: { strike: 620, word: 1050, still: 1900, ready: 3300 },
	victory: { strike: 0, word: 700, still: 0, ready: 2400 }
} as const

/** The words that are cut as pictures, by what the game says: any other (another language) is written in its typeface */
export const CUT: Record<string, string> = { Fallen: 'lost', 'Still standing': 'stands' }

/** What is heard of it: the world slowing, the blow, a heart; then nothing, until the music with the reason */
export const HEARD = {
	slows: 'time-slows',
	blow: 'hard-blow',
	heart: 'heartbeat',
	defeat: 'defeat',
	victory: 'victory',
	hover: 'hover',
	press: 'press'
}

/** How fast the world still goes, as a share of its pace, once all is lost: the last blow is seen to land */
const SLOW = 0.22

const filmIsOn = (client: HudClient) => !!client.root.querySelector('[data-cinematic-frame]')
const restful = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** What went wrong, in a line: the reason of the objective that was lost, else the game's own words for it */
export const reasonOf = (client: HudClient, outcome: Outcome) => {
	if (outcome === 'victory') return client.words.text('ui.outcome.victory.text')
	const failed = client.ui.objectives().find(({ required, status }) => required && status === 'failed')
	return failed?.reason ?? client.words.text('ui.outcome.defeat.text')
}

/** What can be done now: the game's own ways (the campaign's: on, again, leave), the last save before them where something was lost */
export function waysOn(client: HudClient, outcome: Outcome) {
	const { words, menu, view } = client
	const look = view.hud?.outcome
	const { restart, leave } = menu.scene()
	const ways: { id: string; label: string; run: () => void }[] = []
	const kept = outcome === 'defeat' ? (client.session.can.saves?.checkpoint ?? client.saves?.checkpoint?.()) : undefined
	if (kept && restart) {
		const race = client.state.players.get(client.session.playerId)?.race
		ways.push({
			id: 'last',
			label: words.text('ui.outcome.retry', { checkpoint: words.message(kept.label, { race }) }),
			run: () => restart(kept.save)
		})
	}
	for (const button of look?.buttons ?? [])
		if (!button.when || button.when === outcome) ways.push({ id: button.label, label: words.text(button.label), run: () => button.run(client) })
	if (look?.standard !== false) {
		if (restart) ways.push({ id: 'again', label: words.text('ui.outcome.again'), run: () => restart() })
		if (leave) ways.push({ id: 'leave', label: words.text(leave.label), run: leave.run })
	}
	return ways
}

const part = (name: string, tag = 'div') => {
	const element = document.createElement(tag)
	element.className = `oathbone-end-${name}`
	return element
}

/** The screen of an end, over the client's root; gives back what takes it away */
function show(client: HudClient, outcome: Outcome): () => void {
	const { root, words, sounds } = client
	const times = TIMES[outcome]
	const lost = outcome === 'defeat'
	const layer = part('screen')
	layer.dataset.end = outcome
	layer.setAttribute('role', 'dialog')
	layer.setAttribute('aria-label', words.text('ui.outcome.label'))
	const word = part('word', 'h1')
	const said = words.text(lost ? 'ui.outcome.defeat' : 'ui.outcome.victory')
	const cut = CUT[said]
	word.setAttribute('aria-label', said)
	if (cut) word.append(Object.assign(new Image(), { src: `/images/ui/end/${cut}.webp`, alt: '' }))
	else word.textContent = said
	const reason = part('reason', 'p')
	const ways = part('ways')
	layer.append(part('sides'), ...(lost ? [part('burst'), part('runs')] : []), word, reason, ways)
	root.append(layer)
	root.dataset.ended = outcome

	const pace = client.speed
	let unfreeze: (() => void) | undefined
	const still = () => {
		if (!lost) return
		client.speed = 0
		unfreeze ??= client.freeze()
	}
	/** Why, and the ways on. The keyboard goes to the first: Enter does it */
	const ready = () => {
		if (layer.dataset.ready !== undefined) return
		layer.dataset.ready = ''
		reason.textContent = reasonOf(client, outcome)
		for (const { id, label, run } of waysOn(client, outcome)) {
			const button = document.createElement('button')
			button.type = 'button'
			button.textContent = label
			button.dataset.way = id
			button.addEventListener('pointerenter', () => sounds.play(HEARD.hover, undefined, 0.5, 0, 'ui'))
			button.addEventListener('click', () => {
				sounds.play(HEARD.press, undefined, 1, 0, 'ui')
				run()
			})
			ways.append(button)
		}
		ways.querySelector('button')?.focus({ preventScroll: true })
	}

	// (someone who has seen it does not wait: a press or a key, once the word is there, brings the rest)
	const timers: ReturnType<typeof setTimeout>[] = []
	const after = (milliseconds: number, run: () => void) => timers.push(setTimeout(run, milliseconds))
	const hurry = (event: Event) => {
		if (layer.dataset.word === undefined || layer.dataset.ready !== undefined) return
		event.preventDefault()
		event.stopPropagation()
		still()
		ready()
	}
	layer.addEventListener('pointerdown', hurry)
	addEventListener('keydown', hurry, true)

	if (lost) {
		client.speed = pace * SLOW
		sounds.play(HEARD.slows, undefined, 0.8, 0, 'ui')
	}
	const quick = restful()
	after(quick ? 0 : times.strike, () => {
		layer.dataset.struck = ''
		if (lost) sounds.play(HEARD.blow, undefined, 1, 0, 'ui')
	})
	after(quick ? 0 : times.word, () => {
		layer.dataset.word = ''
		if (lost) sounds.play(HEARD.heart, undefined, 0.9, 0.35, 'ui')
	})
	after(quick ? 200 : times.still, still)
	after(quick ? 700 : times.ready, () => {
		sounds.play(HEARD[outcome], undefined, 1, 0, 'music')
		ready()
	})

	return () => {
		for (const timer of timers) clearTimeout(timer)
		removeEventListener('keydown', hurry, true)
		unfreeze?.()
		if (lost) client.speed = pace
		delete root.dataset.ended
		layer.remove()
	}
}

/** The end of a mission, for `GameView.hud.outcome`: shown once the film that tells of it, where there is one, is over */
export const ends = {
	mount(_element, client, outcome) {
		let away: (() => void) | undefined
		const begin = () => {
			if (filmIsOn(client)) return false
			away = show(client, outcome)
			return true
		}
		const waiting = begin() ? undefined : setInterval(() => begin() && clearInterval(waiting), 120)
		return () => {
			clearInterval(waiting)
			away?.()
		}
	}
} satisfies NonNullable<GameView['hud']>['outcome']
