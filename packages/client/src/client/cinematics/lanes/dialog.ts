import {
	type ChoiceOption,
	type Choosing,
	type Clip,
	type Cut,
	defineLane,
	type DialogLine,
	type LineSide,
	lineTime,
	type QueuedLine
} from '#client/client/cinematics/api'
import { bool, isObject, number, oneOf, seconds, text } from '@v12-engine/engine'

/**
 * The dialog lane: lines said at moments, run (cinematic plan C1). A line is a speaker of the view's
 * (`GameView.cinematics.speakers`: their name, portrait, colour, voice) and its words, shown `for` seconds or as long as it
 * takes to read (and to type, with a `pace`), then taken away. Lines go into the dialog's queue (`client.dialog`), so
 * one that starts while another still shows waits for it, and is over at its own end all the same: a timeline's line
 * has its place on the clock. Seeked into the middle of one, it shows with what is left of it, typed that far.
 *
 * A line that `waits` stays until it is moved on (Enter, a click). Once its time is up, it stands the cinematic's
 * clock still (`holds`, true when left out) until then: a designer scrubbing wants the picture to stand on the line
 * the player reads. Moved on before its time is up, it is gone and the clock never stands. A portrait may be a unit's
 * own face (C2).
 *
 * A choice (C3) is a clip with `options` (`{ id, label, key?, when? }`) and its name (`choice`, the param the answer
 * is kept in: `choice` when left out), a `question`, `seconds` it waits at most and the `default` it takes then: it
 * stands the clock still until it is answered, and goes where its `then` says for the answer: `marker:<name>` (the
 * clock jumps there: the lanes play again from it), `end` (the cinematic is over), `continue` (on, as when left out)
 */

/**
 * A line of the dialog lane
 *
 * @beta
 */
export interface DialogClip extends Clip, Omit<DialogLine, 'seconds' | 'ui'> {
	/** The speaker's id in the view's list of speakers (`GameView.cinematics.speakers`) */
	speaker: string
	/** The words said */
	text: string
	/**
	 * A message of the game's for the words (`GameView.hud.messages`, a translation's): what the player reads in their
	 * language, `text` where the game has no words for it. The editor's subtitles keep a line by it
	 */
	key?: string
	/** A choice's name (the param its answer is kept in), where the clip is one */
	choice?: string
	/** For a choice: the answers offered */
	options?: ChoiceOption[]
	/** For a choice: the question shown over the answers */
	question?: string
	/** For a choice: the most seconds it waits for an answer */
	seconds?: number
	/** For a choice: the id of the answer taken when the time is up; the first when left out */
	default?: string
	/** Where it goes for each answer: `marker:<name>`, `end` or `continue` */
	then?: Record<string, string>
}

/** The choices of the lane asked now, by the item: what its end waits on for the answer */
const askedOf = (cut: Cut) => (cut.lane('dialog').state.asked ??= new Map<DialogClip, Choosing>()) as Map<DialogClip, Choosing>

/** Goes where a choice's `then` says for an answer */
function branch(cut: Cut, clip: DialogClip, answer: string): void {
	const to = clip.then?.[answer]
	if (!to || to === 'continue') return
	if (to === 'end') return cut.end()
	if (to.startsWith('marker:')) {
		cut.seekTo(to.slice('marker:'.length))
		return
	}
	cut.log.warn('cinematic', `a choice's then "${to}" is none of marker:<name>, end, continue`, { then: to })
}

/**
 * Seconds a line stays up when not told: long enough to read it
 *
 * @beta
 */
export const readingTime = (text: string) => lineTime(text)

const SIDES: readonly LineSide[] = ['left', 'right', 'center']

/** What the lane keeps of each line it shows, by the item: what its end looks at */
interface Shown {
	line: QueuedLine
	/** It was moved on (Enter, a click) before its time was up */
	movedOn: boolean
	/** What its end waits on, once the clock stands on it */
	letGo?: () => void
}

const shownOf = (state: Record<string, unknown>) => (state.shown ??= new Map<DialogClip, Shown>()) as Map<DialogClip, Shown>

export const dialogLane = defineLane<DialogClip>({
	kind: 'dialog',
	name: 'Dialog',
	read(item, what) {
		if (item.options !== undefined) {
			if (!Array.isArray(item.options) || !item.options.length) throw new Error(`${what}.options are the answers: [{ id, label, key?, when? }]`)
			const options = item.options.map((raw, i) => {
				if (!isObject(raw)) throw new Error(`${what}.options[${i}] is { id, label, key?, when? }`)
				const option: ChoiceOption = {
					id: text(raw.id, `${what}.options[${i}].id`),
					label: text(raw.label, `${what}.options[${i}].label`)
				}
				if (raw.key !== undefined) option.key = text(raw.key, `${what}.options[${i}].key`)
				if (raw.when !== undefined) option.when = raw.when as ChoiceOption['when']
				return option
			})
			const clip: DialogClip = { ...item, speaker: '', text: '', options }
			if (item.choice !== undefined) clip.choice = text(item.choice, `${what}.choice`)
			if (item.question !== undefined) clip.question = text(item.question, `${what}.question`)
			if (item.seconds !== undefined) clip.seconds = number(item.seconds, `${what}.seconds`)
			if (item.default !== undefined) clip.default = text(item.default, `${what}.default`)
			if (item.then !== undefined) {
				if (!isObject(item.then)) throw new Error(`${what}.then is where each answer goes: { fight: 'marker:fight', pay: 'end' }`)
				clip.then = Object.fromEntries(Object.entries(item.then).map(([id, to]) => [id, text(to, `${what}.then.${id}`)]))
			}
			return clip
		}
		const line: DialogClip = { ...item, speaker: text(item.speaker, `${what}.speaker`), text: text(item.text, `${what}.text`) }
		if (item.waits !== undefined) line.waits = bool(item.waits, `${what}.waits`)
		if (item.holds !== undefined) line.holds = bool(item.holds, `${what}.holds`)
		if (item.skippable !== undefined) line.skippable = bool(item.skippable, `${what}.skippable`)
		if (item.key !== undefined) line.key = text(item.key, `${what}.key`)
		if (item.side !== undefined) line.side = oneOf(...SIDES)(item.side, `${what}.side`)
		if (item.pace !== undefined) line.pace = seconds(item.pace, `${what}.pace`)
		for (const key of ['voice', 'emotion', 'color'] as const) if (item[key] !== undefined) line[key] = text(item[key], `${what}.${key}`)
		// a picture's address, or someone's face (`{ unit, type, model, mode, zoom, angle, talk, ... }`: `PortraitSpec`)
		if (item.portrait !== undefined) {
			const portrait = item.portrait
			if (isObject(portrait)) {
				if (portrait.unit !== undefined && typeof portrait.unit !== 'string' && typeof portrait.unit !== 'number')
					throw new Error(`${what}.portrait.unit: the unit whose face it is, by its name, a ref or its id`)
				if (portrait.unit === undefined && typeof portrait.type !== 'string' && portrait.model === undefined)
					throw new Error(`${what}.portrait is someone's face: a unit (\`unit\`), a unit type (\`type\`) or a model (\`model\`)`)
				line.portrait = { ...portrait } as unknown as DialogClip['portrait']
			} else line.portrait = text(portrait, `${what}.portrait`)
		}
		return line
	},
	// a choice is a moment: it holds the clock there until it is answered. A line is as long as its recording, where
	// the stage knows how long that is (it is loaded before the cinematic plays), else as long as it takes to read
	length: (line, cut) =>
		line.for ?? (line.options ? 0 : ((line.voice !== undefined ? cut?.soundSeconds(line.voice) : undefined) ?? lineTime(line.text, line.pace))),
	// shown until the cut ends it: when its time is up (`length`), or at a seek or a skip
	run(cut, line, from) {
		if (line.options) {
			// seeked into, or past: the moment it asked at is gone by
			if (from > 0) return
			const asked = askedOf(cut)
			const answer = cut.choose(line.options, {
				...(line.choice && { name: line.choice }),
				...(line.question && { question: line.question }),
				...(line.seconds !== undefined && { seconds: line.seconds }),
				...(line.default && { default: line.default })
			})
			answer.catch(() => {})
			asked.set(line, answer)
			return () => {
				asked.delete(line)
				answer.stop()
			}
		}
		const shown = shownOf(cut.lane('dialog').state)
		const { at: _at, for: _for, ease: _ease, when: _when, key, ...said } = line
		// a message of the game's, in the player's words: the line's own where the game has none for it
		const words = key ? cut.dialog.words(key) : undefined
		if (words !== undefined && words !== key) said.text = words
		// (kept before it is shown: showing it may move it on at once, what is told of it doing a skip of every line)
		const entry = { movedOn: false } as Shown
		entry.line = cut.dialog.show(said, {
			into: from,
			item: line,
			// Enter: gone, and a line that waits lets the clock go on (or never stands it)
			onNext: () => {
				entry.movedOn = true
				// (not there yet while it is being shown)
				;(entry.line as QueuedLine | undefined)?.remove()
				entry.letGo?.()
			}
		})
		// moved on as it was shown: gone at once
		if (entry.movedOn) entry.line.remove()
		shown.set(line, entry)
		return () => {
			entry.line.remove()
			entry.letGo?.()
			if (shown.get(line) === entry) shown.delete(line)
		}
	},
	// a line that waits and was not moved on yet: the clock stands on it until it is
	ending(cut, line) {
		if (line.options) {
			const answer = askedOf(cut).get(line)
			if (!answer) return
			return answer.then((picked) => {
				askedOf(cut).delete(line)
				branch(cut, line, picked)
			})
		}
		if (!line.waits || line.holds === false) return
		const entry = shownOf(cut.lane('dialog').state).get(line)
		if (!entry || entry.movedOn) return
		return new Promise<void>((resolve) => (entry.letGo = resolve))
	},
	editor: {
		hint: 'Lines said by the game’s speakers (GameView.cinematics.speakers), each shown for its time, as long as its voice, or as long as it takes to read. A line that waits stands the picture still on it until the player moves it on',
		// its recording, drawn under it on the timeline and as long as it is
		media: (line) => (line.voice ? { kind: 'sound', name: line.voice } : undefined),
		color: '#d6a24f',
		icon: 'dialog',
		fields: [
			{ key: 'speaker', kind: 'speaker', label: 'Speaker' },
			{ key: 'text', kind: 'text', label: 'Line' },
			{ key: 'for', kind: 'seconds', label: 'Shown for', hint: 'As long as it takes to read when left out' },
			{ key: 'waits', kind: 'toggle', label: 'Waits', hint: 'Stays until the player moves it on (Enter, a click)', optional: true },
			{
				key: 'holds',
				kind: 'toggle',
				label: 'Holds the clock',
				hint: 'A line that waits stands the cinematic still once its time is up: on when left out',
				optional: true
			},
			{ key: 'side', kind: 'choice', label: 'Side', options: SIDES, optional: true },
			{
				key: 'pace',
				kind: 'number',
				label: 'Typewriter',
				hint: 'Characters a second the words are revealed at (40 reads well); the dialog’s own when left out',
				optional: true
			},
			{ key: 'emotion', kind: 'text', label: 'Emotion', hint: 'How it is said: data-emotion on the box, for the game’s styles', optional: true },
			{ key: 'voice', kind: 'text', label: 'Voice', hint: 'A sound, over the speaker’s voice', optional: true },
			{ key: 'portrait', kind: 'text', label: 'Portrait', hint: 'A picture’s address, over the speaker’s (someone’s face: the Face fields)', optional: true },
			{ key: 'color', kind: 'color', label: 'Colour', hint: 'Of the name, over the speaker’s', optional: true },
			{ key: 'skippable', kind: 'toggle', label: 'Skippable', hint: 'Enter and a click move it on: on when left out', optional: true },
			{
				key: 'key',
				kind: 'text',
				label: 'Message',
				hint: 'A message of the game’s for the words (GameView.hud.messages, a translation’s): the line’s own words where the game has none',
				optional: true
			}
		],
		label: (line) => line.text
	}
})
