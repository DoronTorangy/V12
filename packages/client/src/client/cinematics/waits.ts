import type { SessionEvent } from '@v12-engine/engine'
import type { Cut, CutStep } from '#client/client/cinematic'
import type { Condition } from './def'
import { holds } from './refs'

/*
 * Waiting and triggers (cinematic plan D2): a cinematic that stands on a moment until something happens. A key pressed
 * (the player's hands are off, but a key that is neither Esc nor the dialog's Enter on a line is the cinematic's to
 * hear), a click, a cue of the rules', an event of the game's (a unit died, a line was said), a condition coming true
 * (A5's words). A wait may give up after `timeout` seconds, counted on the screen's time even while the wait stands the
 * cinematic's clock still (a pause still holds it).
 *
 * In code, each is a step of the cut (`cut.untilKey`, `untilClick`, `untilEvent`, `untilWhen`, and `untilCue`,
 * `untilMarker`, `until` as before), and steps race or wait for each other (`cut.race`, `cut.all`). In data, a clip
 * of the control lane waits, and stands the clock still until it is over (as a line that waits does), unless it is
 * `parallel`: then the cinematic goes on, and the wait's `hook` is heard when it is over.
 */

/**
 * What the player did while their hands are off, for a cinematic's waits: a key (its `code`, the place on the
 * keyboard: `Enter`, `KeyE`, `Space`; and `key`, what it made) or a click (where, in the canvas's pixels)
 *
 * @beta
 */
export type CutInput = { kind: 'key'; code: string; key: string } | { kind: 'click'; x: number; y: number; button: number }

/**
 * What a wait waits for: a key (by its code or what it makes; any when left out), a click, a cue of the rules', an
 * event of the game's (its `type`, and what it must have: `unit` a ref whose entity is the event's `id`, or fields
 * that equal), or a condition coming true
 *
 * @beta
 */
export type WaitFor =
	| { kind: 'key'; key?: string }
	| { kind: 'click' }
	| { kind: 'cue'; cue: string }
	| { kind: 'event'; event: string; unit?: string; match?: Record<string, unknown> | ((event: SessionEvent) => boolean) }
	| { kind: 'until'; until: Condition | (() => boolean) }

/**
 * A wait as a step: settles with whether what it waited for came (false: it gave up), and can be let go of (`stop`)
 *
 * @beta
 */
export type Waiting = Promise<boolean> & { stop(): void }

const matchesKey = (input: CutInput, key: string | undefined) =>
	input.kind === 'key' && (!key || input.code === key || input.key === key || input.key.toLowerCase() === key.toLowerCase())

/** Whether an event is the one waited for */
function matchesEvent(cut: Cut, event: SessionEvent, wait: Extract<WaitFor, { kind: 'event' }>): boolean {
	if (event.type !== wait.event) return false
	const fields = event as unknown as Record<string, unknown>
	if (wait.unit !== undefined && fields.id !== cut.entity(wait.unit)) return false
	if (typeof wait.match === 'function') return wait.match(event)
	for (const [key, value] of Object.entries(wait.match ?? {})) if (fields[key] !== value) return false
	return true
}

/**
 * Waits for something (see the top of this file), `seconds` at most, as a step of the cut: a skip ends it. Settles
 * with whether it came
 *
 * @internal
 */
export function waitOn(cut: Cut, wait: WaitFor, seconds = Infinity): Waiting {
	let came = false
	const step = cut.step((done) => {
		const offs: (() => void)[] = []
		let ended = false
		/** What it listens to let go of: as it comes, gives up, or is let go of */
		const letGo = () => {
			if (ended) return
			ended = true
			for (const off of offs) off()
		}
		const over = (ok: boolean) => {
			if (ended) return
			came = ok
			letGo()
			done()
		}
		const { stage } = cut
		if (wait.kind === 'key' || wait.kind === 'click') {
			const off = stage.onInput((input) => {
				if (wait.kind === 'key' ? matchesKey(input, wait.key) : input.kind === 'click') over(true)
			})
			if (off) offs.push(off)
		} else if (wait.kind === 'event') {
			const off = stage.onEvent((event) => {
				if (matchesEvent(cut, event, wait)) over(true)
			})
			if (off) offs.push(off)
		} else if (wait.kind === 'cue') {
			const cue = cut.untilCue(wait.cue)
			cue.then(() => over(true)).catch(() => {})
			offs.push(() => (cue as Partial<CutStep>).stop?.())
		} else {
			const test = typeof wait.until === 'function' ? wait.until : () => holds(cut, wait.until as Condition)
			if (test()) over(true)
			else {
				const id = cut.screenTimers.every(1 / 60, () => test() && over(true))
				offs.push(() => cut.screenTimers.cancel(id))
			}
		}
		// on the screen's time: the wait may be standing the cinematic's clock still
		if (Number.isFinite(seconds)) {
			const id = cut.screenTimers.after(Math.max(seconds, 0), () => over(false))
			offs.push(() => cut.screenTimers.cancel(id))
		}
		// (what came at once, before its listeners were all set up, lets go of those too)
		if (ended) for (const off of offs) off()
		return letGo
	})
	const waiting = step.then(() => came) as Waiting
	waiting.stop = () => step.stop()
	return waiting
}
