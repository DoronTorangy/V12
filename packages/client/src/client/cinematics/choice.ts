import type { HudClient } from '#client/client/hudClient'
import type { Cut } from '#client/client/cinematic'
import type { Own } from '#client/client/own'
import type { Condition } from './def'
import { holds } from './refs'

/*
 * Choices and branching (cinematic plan C3): a cinematic asks the player, and goes on by the answer. The menu shows the
 * answers (a number key each: 1, 2, 3... or one of the answer's own), picked by that key, a click, or code
 * (`cut.pick`); a choice with `seconds` takes its `default` when the time is up. The pick is a command of the player's
 * to the rules (`cinematicChoice`), so the rules branch the game on it (`waitFor(cinematicChoiceEvent, ...)`) the same on
 * every screen and in a replay, and the screen branches the cinematic: a script by what `cut.choose` gives back, a def
 * by the choice clip's `then` (to a marker, to the end, or on). The answer is kept as a param of the cut's
 * (`cut.params[name]`), for the conditions of later clips (A5: `{ param: 'answer', equals: 'fight' }`).
 *
 * The menu is a part of the HUD (`choice`), in four ways: declared (`GameView.cinematics.choice`: where, how wide), a component or
 * an element of the game's own (`ChoiceLook.component`, `mount`), or the whole part replaced (`hud.replace: { choice }`).
 */

/**
 * An answer of a choice: its id (what the pick is), its words, its key (the number of its place when left out), and a
 * condition it is offered under (A5's words)
 *
 * @beta
 */
export interface ChoiceOption {
	/** The answer's id, what the pick is and what the cut's param holds */
	id: string
	/** The answer's words on the menu */
	label: string
	/** The key that picks it; the number of its place when left out */
	key?: string
	/** A condition it is offered under; always offered when left out */
	when?: Condition
}

/**
 * How a choice is asked (`cut.choose`): its name (the cut's param the answer is kept in, and what the rules hear:
 * `choice` when left out), a question over the answers, the seconds it waits at most and the answer it takes then (the
 * first when left out)
 *
 * @beta
 */
export interface ChooseOptions {
	/** The cut param the answer is kept in, and what the rules hear; `choice` when left out */
	name?: string
	/** A question shown over the answers; none when left out */
	question?: string
	/** The most seconds it waits for an answer; without a limit when left out */
	seconds?: number
	/** The id of the answer taken when the time is up; the first when left out */
	default?: string
}

/**
 * A choice as the menu shows it: its name, question, the answers offered with their keys, and how long it waits
 * (seconds of the screen's from `since`, `performance.now()` when it showed)
 *
 * @beta
 */
export interface ChoiceMenu {
	/** The choice's name: the cut param the answer is kept in */
	name: string
	/** The question shown over the answers, if any */
	question?: string
	/** The answers offered, each with its id, words and key */
	options: { id: string; label: string; key: string }[]
	/** The most seconds it waits for an answer; without a limit when left out */
	seconds?: number
	/** The id of the answer taken when the time is up */
	default?: string
	/** When the menu showed, in `performance.now()` milliseconds, which the waiting time counts from */
	since: number
}

/**
 * What a menu of a game's own is given (`ChoiceLook.component`, `mount`): the client, the choice, and the way to pick
 *
 * @beta
 */
export interface ChoiceProps {
	/** The HUD's client, for reading the game */
	client: HudClient
	/** The choice being asked */
	menu: ChoiceMenu
	/** Picks an answer by its id, ending the choice */
	pick: (id: string) => void
}

/**
 * How the choice menu looks (`GameView.cinematics.choice`): where (in the middle of the picture, or at its foot over the dialog
 * box), how wide; or a menu of the game's own in the client's place
 *
 * @beta
 */
export interface ChoiceLook extends Own<ChoiceProps> {
	/** Where the menu stands: in the middle of the picture or at its foot over the dialog box */
	position?: 'center' | 'bottom'
	/** Its width, in CSS pixels of the HUD: 420 when left out */
	width?: number
}

/** The key of the answer at a place: 1 for the first */
const keyOf = (option: ChoiceOption, index: number) => option.key ?? String(index + 1)

/**
 * Whether a key the player pressed is an answer's: its code (`Digit1`, `Numpad1`, `KeyF`) or what it made
 *
 * @internal
 */
export function keyMatches(key: string, input: { code: string; key: string }): boolean {
	if (input.key === key || input.code === key) return true
	if (/^\d$/.test(key)) return input.code === `Digit${key}` || input.code === `Numpad${key}`
	return key.length === 1 && input.code === `Key${key.toUpperCase()}`
}

/**
 * Asks a choice on a cut (`cut.choose`): see the top of this file. Settles with the answer's id, and with what the
 * rules hear sent
 */
export function choose(cut: Cut, options: readonly ChoiceOption[], settings: ChooseOptions = {}): Choosing {
	const offered = options.filter((option) => holds(cut, option.when))
	const name = settings.name ?? 'choice'
	const fallback = settings.default ?? offered[0]?.id
	if (!offered.length) {
		cut.log.warn('cinematic', `the choice "${name}" has no answer to offer`, { choice: name })
		const none = Promise.resolve(fallback ?? '') as Choosing
		none.stop = () => {}
		return none
	}
	const menu: ChoiceMenu = {
		name,
		...(settings.question && { question: settings.question }),
		options: offered.map((option, i) => ({ id: option.id, label: option.label, key: keyOf(option, i) })),
		...(settings.seconds !== undefined && { seconds: settings.seconds }),
		...(fallback && { default: fallback }),
		since: performance.now()
	}
	let picked: string | undefined
	let timedOut = false
	const step = cut.step((done) => {
		let taken = false
		/** The menu taken away, the keys and the time let go of: as it is answered, or let go of */
		const takeAway = () => {
			if (taken) return
			taken = true
			if (cut.picking === pick) cut.picking = undefined
			hide?.()
			offInput?.()
			if (timer !== undefined) cut.screenTimers.cancel(timer)
		}
		const pick = (id: string) => {
			if (picked !== undefined || !menu.options.some((option) => option.id === id)) return
			picked = id
			takeAway()
			done()
		}
		cut.picking = pick
		const hide = cut.stage.choice?.show(menu, pick)
		const offInput = cut.stage.onInput((input) => {
			if (input.kind !== 'key') return
			const option = menu.options.find((each) => keyMatches(each.key, input))
			if (option) pick(option.id)
		})
		// on the screen's time: a choice in a def stands the cinematic's clock still while it is asked
		const timer =
			settings.seconds !== undefined && fallback
				? cut.screenTimers.after(settings.seconds, () => {
						timedOut = true
						pick(fallback)
					})
				: undefined
		return takeAway
	})
	const choosing = step.then(() => {
		const answer = picked!
		cut.params[name] = answer
		// the rules hear it as a command of the player's: a cinematic of the view's, by its id
		if (cut.id) cut.stage.send({ type: 'cinematicChoice', cinematic: cut.id, question: name, choice: answer, ...(timedOut && { timedOut: true }) })
		cut.emit('choice', { name, params: { choice: answer, timedOut } })
		return answer
	}) as Choosing
	// let go of: the menu taken away, nothing sent (a seek past it)
	choosing.stop = () => step.stop()
	return choosing
}

/**
 * A choice asked: settles with the answer's id, and can be let go of (`stop`), the menu taken away
 *
 * @beta
 */
export type Choosing = Promise<string> & { stop(): void }
