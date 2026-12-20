import { checkCondition, type Clip, type Condition, type Cut, defineLane, waitOn, type WaitFor, type Waiting } from '#client/client/cinematics/api'
import { bool, isObject, number, text } from '@v12-engine/engine'

/**
 * The control lane (cinematic plan D2): waits. A clip stands the cinematic on its moment until something happens: a
 * key (`wait: 'key'`, any but Esc, or `key: 'Enter'`), a click, a cue of the rules' (`cue`), an event of the game's
 * (`event: 'death'`, about a `unit`, with fields that `match`), or a condition coming true (`until`: A5's words, and
 * the world's: `{ arrived: unit }`, `{ dead: unit }`, `{ inRange: [a, b, cells] }`, from whatever world the stage has); or
 * gives up after `timeout` seconds of the screen's. The clock stands still while it waits (the lane's `ending`, as a
 * line that waits holds it), so the camera and the screen stand on the moment; a `parallel` wait does not stand
 * anything still, and is only heard when it is over (its `hook`). Every wait over is heard as `lane:control:waited`,
 * with `params.came` (false: it gave up). A seek past a wait does not wait
 */

/**
 * A clip of the control lane: a wait that stands the cinematic on its moment until something happens, or the inclusion of another cinematic
 *
 * @beta
 */
export interface ControlClip extends Clip {
	/** What it waits for; none for a clip that includes a cinematic */
	wait?: WaitFor['kind']
	/**
	 * Another cinematic of the game's, by its id, played inside this one from the clip's moment on this one's clock
	 * (D3): for its `for` seconds where given, else to its own end. A seek into it plays it from as far in. `params`
	 * are handed to it
	 */
	include?: string
	/** What is handed to the cinematic included, as its params */
	params?: Record<string, unknown>
	/** For a `key` wait: the key to wait for, such as `Enter`; any key but Esc when left out */
	key?: string
	/** For a `cue` wait: the name of the cue the rules send */
	cue?: string
	/** For an `event` wait: the kind of event of the game's to wait for, such as `death` */
	event?: string
	/** For an `event` wait: the unit, by name, the event must be about */
	unit?: string
	/** For an `event` wait: fields the event must have, with these values */
	match?: Record<string, unknown>
	/** For an `until` wait: the condition that ends it when it comes true */
	until?: Condition
	/** Seconds of the screen's at most: none when left out */
	timeout?: number
	/** The cinematic goes on while it waits */
	parallel?: boolean
	/** A hook heard when it is over (`cut.on(hook)`), with `params.came` */
	hook?: string
}

const WAITS: readonly WaitFor['kind'][] = ['key', 'click', 'cue', 'event', 'until']

/** A clip waiting on a condition: what shows the words of one */
const isUntil = (clip: ControlClip) => clip.wait === 'until'

/** A condition's words as a label says them */
function untilWords(until: Condition | undefined): string {
	if (until?.arrived !== undefined) return `${typeof until.arrived === 'string' ? until.arrived : 'unit'} arrived`
	if (until?.dead !== undefined) return `${typeof until.dead === 'string' ? until.dead : 'unit'} dead`
	if (Array.isArray(until?.inRange)) return `in range ${until.inRange[2] ?? ''}`
	return 'until'
}

/** What the clip waits for, as `waitOn` takes it */
function waitOf(clip: ControlClip): WaitFor {
	switch (clip.wait) {
		case 'key':
			return { kind: 'key', ...(clip.key && { key: clip.key }) }
		case 'click':
			return { kind: 'click' }
		case 'cue':
			return { kind: 'cue', cue: clip.cue ?? '' }
		case 'event':
			return { kind: 'event', event: clip.event ?? '', ...(clip.unit && { unit: clip.unit }), ...(clip.match && { match: clip.match }) }
		case 'until':
		default:
			return { kind: 'until', until: clip.until ?? {} }
	}
}

/** The waits of the lane going now, by clip: what its `ending` holds the clock on */
const waitsOf = (cut: Cut): Map<ControlClip, Waiting> => {
	const state = cut.lane('control').state
	return (state.waits ??= new Map()) as Map<ControlClip, Waiting>
}

/** Over: heard as the lane's, and by its hook */
function heard(cut: Cut, clip: ControlClip, came: boolean): void {
	cut.emit('lane:control:waited', { lane: 'control', item: clip, params: { came } })
	if (clip.hook) cut.emit(clip.hook, { item: clip, params: { came } })
}

export const controlLane = defineLane<ControlClip>({
	kind: 'control',
	name: 'Control',
	// a wait is a moment: it holds the clock there for as long as it waits
	// a cinematic included lasts as long as it does, unless the clip says
	length: (item) => (item.include ? item.for : (item.for ?? 0)),
	read(item, what) {
		if (item.include !== undefined) {
			const out: ControlClip = { ...item, include: text(item.include, `${what}.include`) }
			if (!out.include) throw new Error(`${what}.include: the id of the cinematic it plays`)
			if (item.params !== undefined && !isObject(item.params)) throw new Error(`${what}.params are the included cinematic's, by name`)
			if (item.wait !== undefined) throw new Error(`${what} includes a cinematic or waits: not both`)
			return out
		}
		if (!WAITS.includes(item.wait as WaitFor['kind']))
			throw new Error(`${what}.wait is one of ${WAITS.join(', ')}, or it includes a cinematic (include)`)
		const out: ControlClip = { ...item, wait: item.wait as WaitFor['kind'] }
		if (item.key !== undefined) out.key = text(item.key, `${what}.key`)
		if (item.cue !== undefined) out.cue = text(item.cue, `${what}.cue`)
		if (item.event !== undefined) out.event = text(item.event, `${what}.event`)
		if (item.unit !== undefined) out.unit = text(item.unit, `${what}.unit`)
		if (item.timeout !== undefined) out.timeout = number(item.timeout, `${what}.timeout`)
		if (item.parallel !== undefined) out.parallel = bool(item.parallel, `${what}.parallel`)
		if (item.hook !== undefined) out.hook = text(item.hook, `${what}.hook`)
		if (item.match !== undefined && !isObject(item.match)) throw new Error(`${what}.match is fields and the values they must have`)
		if (item.until !== undefined && !isObject(item.until))
			throw new Error(`${what}.until is a condition: { param }, { ref, alive }, { arrived }, { dead }, { inRange }, { any }...`)
		if (out.until) checkCondition(out.until, `${what}.until`)
		if (out.wait === 'cue' && !out.cue) throw new Error(`${what}.cue: the cue it waits for`)
		if (out.wait === 'event' && !out.event) throw new Error(`${what}.event: the type of event it waits for`)
		return out
	},
	run(cut, clip, from) {
		// a cinematic inside this one, from as far into it as this clip is
		if (clip.include) {
			Object.assign(cut.params, clip.params)
			const playing = cut.play(clip.include, { at: from })
			playing.catch(() => {})
			return () => playing.stop()
		}
		// seeked into, or past: the moment it waited on is gone by
		if (from > 0) return
		const waiting = waitOn(cut, waitOf(clip), clip.timeout ?? Infinity)
		if (clip.parallel) {
			waiting.then((came) => heard(cut, clip, came)).catch(() => {})
			return
		}
		waitsOf(cut).set(clip, waiting)
		return () => {
			waitsOf(cut).delete(clip)
			waiting.stop()
		}
	},
	// the clock stands on the moment until the wait is over
	ending(cut, clip) {
		const waiting = waitsOf(cut).get(clip)
		if (!waiting) return
		return waiting
			.then((came) => {
				waitsOf(cut).delete(clip)
				heard(cut, clip, came)
			})
			.catch(() => {})
	},
	editor: {
		hint: 'Waits: the cinematic stands on its moment until a key is pressed, a click, a cue of the rules’, an event of the game’s (a unit dies), or a condition comes true (a unit arrived, a unit dead, two in range); or gives up after its timeout. Parallel, it goes on and hears when it is over',
		check(clip) {
			if (clip.include !== undefined || clip.wait !== 'until') return
			const until = clip.until as Condition | undefined
			if (!until || !Object.keys(until).length) return 'a wait on a condition says none: it is over at once'
			if (until.inRange !== undefined) {
				const [a, b, cells] = (Array.isArray(until.inRange) ? until.inRange : []) as unknown[]
				if (!a || !b || typeof cells !== 'number') return 'a wait for two in range needs both and the cells: it is not over until it has them'
			}
		},
		color: '#bfbfbf',
		icon: 'flag',
		fields: [
			{ key: 'wait', kind: 'choice', label: 'Waits for', options: WAITS },
			{ key: 'key', kind: 'text', label: 'Key', optional: true, hint: 'Its code (Enter, KeyE, Space) or what it makes; any but Esc when empty' },
			{ key: 'cue', kind: 'text', label: 'Cue', optional: true },
			{ key: 'event', kind: 'text', label: 'Event', optional: true, hint: 'death, line, a game’s own…' },
			{ key: 'unit', kind: 'unit', label: 'Of the unit', optional: true },
			// the world's words; `any`, `all` and `not` of them are the file's and the code's
			{
				key: 'until.arrived',
				kind: 'unit',
				label: 'Arrived',
				hint: 'The unit has nothing left to carry out, or is gone',
				optional: true,
				when: isUntil
			},
			{ key: 'until.dead', kind: 'unit', label: 'Dead', hint: 'The unit is gone from where the screen sees', optional: true, when: isUntil },
			{ key: 'until.inRange.0', kind: 'unit', label: 'In range: this', optional: true, when: isUntil },
			{ key: 'until.inRange.1', kind: 'unit', label: 'of that', optional: true, when: isUntil },
			{ key: 'until.inRange.2', kind: 'number', label: 'within cells', step: 0.5, min: 0, optional: true, when: isUntil },
			{ key: 'timeout', kind: 'seconds', label: 'Gives up after', optional: true },
			{ key: 'parallel', kind: 'toggle', label: 'Parallel', optional: true, hint: 'The cinematic goes on while it waits' },
			{ key: 'hook', kind: 'text', label: 'Hook when over', optional: true },
			{
				key: 'include',
				kind: 'text',
				label: 'Includes',
				optional: true,
				hint: 'Another cinematic’s id, played inside this one from here (in place of a wait)'
			}
		],
		label: (clip) =>
			clip.include
				? `▶ ${clip.include}`
				: `wait ${clip.wait === 'key' ? (clip.key ?? 'a key') : clip.wait === 'cue' ? `cue ${clip.cue}` : clip.wait === 'event' ? clip.event : clip.wait === 'until' ? untilWords(clip.until) : clip.wait}${clip.parallel ? ' ∥' : ''}`
	}
})
