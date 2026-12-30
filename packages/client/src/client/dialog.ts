import type { HudClient } from './hudClient'
import type { PortraitRef, PortraitSpec } from './cinematics/portrait'
import type { Own } from './own'
import type { LineInfo } from './ui'
import type { HudPortraits, SpeakerLook } from './view'

/**
 * Dialog as the screen has it: a queue of lines with the first one showing. Everything said to the player goes
 * through here, a cinematic's lines (`cut.say`, the dialog lane) and the rules' (`talk`, `world.dialog.say`), so they
 * share one box, one look, one history, and never talk over each other: a line said while another shows waits for it.
 * A cinematic's lines come first while it plays, so a line of the rules that arrives in the middle of a cutscene is
 * said after the cut's (and one of the rules that was showing is put back, to show again after them).
 *
 * The queue is plain data and callbacks: it knows nothing of the DOM. What shows the line at the head is `display`
 * (the client's sets the HUD's line, `ui.line()`, and plays the voice); the dialog box draws that line (`Dialog.tsx`,
 * or what a game puts in its place). Whoever said a line decides when it is over: the cut by its clock, the client by
 * the game's ticks for the rules'; the queue only hears Enter (`next`) and tells the owner of the line at the head.
 *
 * A typewriter (a line's `pace`, in characters a second) reveals the words as they are said, on the clock of whoever
 * said the line: a cinematic's on the cut's clock, so pausing it pauses the words. Enter shows the rest of a line
 * still being typed, and moves on from one that is all shown
 */

/**
 * Where a line's box is, across the screen: the speaker on the left, on the right, or in the middle
 *
 * @beta
 */
export type LineSide = 'left' | 'right' | 'center'

/**
 * A line of dialog as the screen says it: who says it and the words, how long it shows, and how. What it leaves out
 * comes from its speaker's look (`GameView.cinematics.speakers`) and the dialog's (`GameView.cinematics.dialog`)
 *
 * @beta
 */
export interface DialogLine {
	/** Who says it, by an id of the game's (`'td.commander'`): their name, portrait, colour and voice are the view's */
	speaker: string
	/** The words, as shown */
	text: string
	/** Seconds it shows: as long as it takes to read (and to type, with a typewriter) when left out */
	seconds?: number
	/** It stays until it is moved on (Enter, or a click), and says so */
	waits?: boolean
	/**
	 * For a line that `waits`: once its time is up, the cinematic's clock stands still until it is moved on, so the
	 * picture stands on the line. The dialog lane's lines do by default; a script's do not (the script waits on the
	 * line already, and what it started beside it goes on)
	 */
	holds?: boolean
	/**
	 * A picture of the speaker for this line, over their look's (`SpeakerLook.portrait`): an image's address, or a unit's
	 * face, live or still (`PortraitSpec`: `{ unit: 'hero' }`)
	 */
	portrait?: PortraitRef
	/** Where the box is across the screen: in the middle when left out, the portrait on the left */
	side?: LineSide
	/** A typewriter: characters a second the words are revealed at (40 reads well). The dialog's own (`typewriter`) when left out, 0 for all at once */
	pace?: number
	/** What it sounds like: a sound's name, over the speaker's voice */
	voice?: string
	/** How it is said (`angry`, `whisper`): the box has it as `data-emotion`, for a game's styles or its own box */
	emotion?: string
	/** The colour of the name, over the speaker's */
	color?: string
	/** Enter and a click move it on: true when left out. A line that `waits` can always be moved on */
	skippable?: boolean
	/** The box this line is drawn in, over the dialog's: a component, or an element of the game's own (`DialogProps`) */
	ui?: Own<DialogProps>
}

/**
 * What the queue knows of the dialog's look: how fast lines type when they do not say, and how many lines it keeps
 * for a log. The rest of the look is the box's (`GameView.cinematics.dialog`)
 *
 * @beta
 */
export interface DialogQueueLook {
	/** Characters a second every line is revealed at when it does not say (`DialogLine.pace`): 0, all at once, when left out */
	typewriter?: number
	/** How many lines said are kept (`history`): 50 when left out */
	history?: number
}

/**
 * What a dialog box of the game's own is given: a component in the client's place (`GameView.cinematics.dialog.component`, a
 * line's `ui`), or an element it draws into (`mount`). Made again for every line shown
 *
 * @beta
 */
export interface DialogProps {
	client: HudClient
	/** The line shown */
	line: LineInfo
	/** How many characters of its words show now: all of them but while a typewriter types them. Read it in an effect, or every frame */
	shown: () => number
	/** Enter, a click: shows the rest of the words, else moves on */
	next: () => void
	/** The dialog's look as it is now */
	look: DialogLook
}

/**
 * How the dialog box looks (`GameView.cinematics.dialog`, `client.setDialogLook`): where it is, how wide, what it shows, a
 * typewriter, subtitles; or a box of the game's own in the client's place (`component`, or `mount`, which wins). The
 * whole part is the game's too: `hud.widgets: [{ id: 'dialog', component }]`. A line may be drawn in a box of its own (`DialogLine.ui`)
 *
 * @beta
 */
export interface DialogLook extends DialogQueueLook, Own<DialogProps> {
	/**
	 * Where the box is:
	 *
	 * - `left` (when left out), `right`: a compact transmission beside the HUD's console, above it, at its left or its
	 *   right edge, while the HUD shows; while a cinematic hides it, at the foot of the picture as `bottom`
	 * - `bottom`: at the foot of the picture (above the HUD's console while it shows), across as the line's side says
	 * - `top`, `center`: at the top of the picture, or in its middle, across as the line's side says
	 */
	position?: 'left' | 'right' | 'bottom' | 'top' | 'center'
	/** Its width, in the HUD's pixels (scaled with the HUD, `client.hud.scale`): 420 for a transmission (`left`, `right`), 520 else, when left out */
	width?: number
	/** The speaker's picture (or their initial on their colour) beside the words: true when left out */
	portrait?: boolean
	/** The speaker's name over the words: true when left out */
	name?: boolean
	/**
	 * Lines drawn as a film's subtitles: a line of words at the foot of the picture, no box, no portrait. `'films'`: only
	 * while a cinematic hides the HUD, the box in play
	 */
	subtitles?: boolean | 'films'
	/**
	 * Where a speaker's face shows while their line is said: in the HUD's portrait box (`'hud'`: the selection's sheet,
	 * the group's panel or the hero's, the classic RTS way, the box's own words without it; the dialog box where none is
	 * up), or in the dialog box (`'box'`). `'hud'` where the HUD's faces are live (`GameView.hud.portraits`), else `'box'`
	 */
	portraitIn?: 'hud' | 'box'
}

/**
 * Whether a line's speaker shows in the HUD's portrait box rather than in the dialog box (`DialogLook.portraitIn`): a
 * line with a face or a picture, said while a box of the HUD's is up, where the look puts them there
 *
 * @beta
 */
export function speakerInHud(
	line: Pick<LineInfo, 'face' | 'portrait'> | undefined,
	look: DialogLook,
	hud: { portraits: HudPortraits; boxes: number }
): boolean {
	if (!line || (!line.face && !line.portrait) || hud.boxes <= 0) return false
	return (look.portraitIn ?? (hud.portraits === 'live' ? 'hud' : 'box')) === 'hud'
}

/**
 * What the player set of the dialog, over what the game says (the settings `subtitles` and `textSpeed`, RV91)
 *
 * @beta
 */
export interface DialogPrefs {
	/** Lines as subtitles, or in their box, whatever the game's look says: as the game says when left out */
	subtitles?: boolean
	/** How much faster lines are typed than the game says: 1 as it says, `Infinity` all at once */
	textSpeed: number
}

/**
 * Who said a line: a cinematic (the screen's own), or the rules
 *
 * @beta
 */
export type LineFrom = 'cut' | 'rules'

/**
 * How a line is said into the queue (`DialogQueue.say`)
 *
 * @beta
 */
export interface SayInto {
	/** A cinematic's (the default), or the rules' */
	from?: LineFrom
	/** Its id: the rules' line's own. A cinematic's lines are given ids below 0, so the two are never taken for each other */
	id?: number
	/** Seconds of its clock it began before it shows: a line seeked into the middle of, typed that far already */
	into?: number
	/** The clock its typewriter goes by, in seconds: the cut's for a cinematic's line. The page's when left out */
	clock?: () => number
	/** It shows: at the head of the queue, now. Called again for a line put back and shown once more */
	onShow?(line: LineInfo): void
	/** It is moved on (Enter, a click): the owner takes it away, or asks the rules to */
	onNext?(): void
}

/**
 * A line in the queue, as the one who said it holds it
 *
 * @beta
 */
export interface QueuedLine {
	/** The line's id, given as `DialogQueue.say` queued it; below 0 for a cinematic's line */
	readonly id: number
	/** The line as the box shows it */
	readonly info: LineInfo
	/** It is at the head now */
	readonly showing: boolean
	/** Takes it out: off the screen if it shows, the next one shown */
	remove(): void
}

interface Entry {
	id: number
	info: LineInfo
	from: LineFrom
	into: number
	clock: () => number
	onShow?(line: LineInfo): void
	onNext?(): void
	/** It has shown once: in the history already */
	seen: boolean
}

/** A portrait as the box shows it: an image's address, or a unit's face */
const portraitOf = (portrait: PortraitRef | undefined): { portrait?: string; face?: PortraitSpec } =>
	!portrait ? {} : typeof portrait === 'string' ? { portrait } : { face: portrait }

/** How many lines said the queue keeps when the look does not say */
const HISTORY = 50

const pageClock = () => performance.now() / 1000

/**
 * The seconds a line shows when it does not say: long enough to read it, and to type it at its pace
 *
 * @internal
 */
export function lineTime(text: string, pace = 0): number {
	const read = 1.5 + text.split(/\s+/).length * 0.32
	return pace > 0 ? Math.max(read, text.length / pace + 1) : read
}

/**
 * The lines said to the player, the first showing: see the top of this file. `client.dialog` is the game's; a cut
 * on a stage that has none makes one of its own
 *
 * @beta
 */
export class DialogQueue {
	private readonly entries: Entry[] = []
	private readonly said: LineInfo[] = []
	private readonly listeners = new Set<() => void>()
	/** The entry the display shows now, and what takes it off */
	private shown: { entry: Entry; hide: () => void } | null = null
	/** When the head began to show, on its clock */
	private shownAt = 0
	/** Enter showed all of the head's words */
	private typedOut = false
	private nextScreenId = -1

	constructor(
		/** Shows the line at the head (the HUD's line, its voice), and gives back what takes it off */
		private readonly display: { show(line: LineInfo): () => void },
		private readonly options: {
			/** Who speaks: their name, portrait, colour, voice */
			speakers?: () => Record<string, SpeakerLook> | undefined
			/** What a speaker is called in the player's language, by their id and their name as the view has it: that name when left out */
			name?: (speaker: string, named: string) => string
			look?: () => DialogQueueLook | undefined
			/** How much faster than the game says lines are typed, as the player set it (`DialogPrefs.textSpeed`): 1 when left out */
			speed?: () => number
		} = {}
	) {}

	/**
	 * Says a line: shown now when nothing else is, else queued (a cinematic's after the cinematic's lines said before
	 * it, the rules' after those). A line of the rules takes the place of one of theirs not over yet, as the rules
	 * hear one line at a time. What it gives back takes it out again
	 */
	say(line: DialogLine, into: SayInto = {}): QueuedLine {
		const from = into.from ?? 'cut'
		const id = into.id ?? this.nextScreenId--
		const look = this.options.speakers?.()?.[line.speaker]
		// an empty field (the editor's, left blank) is one left out: the speaker's stands
		const info: LineInfo = {
			id,
			speaker: this.options.name?.(line.speaker, look?.name ?? line.speaker) ?? look?.name ?? line.speaker,
			speakerId: line.speaker,
			...portraitOf(line.portrait || look?.portrait),
			color: line.color || look?.color,
			text: line.text,
			endsAt: Infinity,
			from,
			...(line.waits && { waits: true }),
			...((line.voice || look?.voice) && { voice: line.voice || look?.voice }),
			...(line.side && { side: line.side }),
			...(line.pace !== undefined && { pace: line.pace }),
			...(line.emotion && { emotion: line.emotion }),
			...(line.skippable === false && !line.waits && { skippable: false }),
			...(line.ui !== undefined && { ui: line.ui })
		}
		const entry: Entry = {
			id,
			info,
			from,
			into: into.into ?? 0,
			clock: into.clock ?? pageClock,
			onShow: into.onShow,
			onNext: into.onNext,
			seen: false
		}
		if (from === 'rules') {
			for (const other of this.entries.filter((each) => each.from === 'rules')) this.entries.splice(this.entries.indexOf(other), 1)
			this.entries.push(entry)
		} else {
			// after the cinematic's lines, before the rules'
			const firstRules = this.entries.findIndex((each) => each.from === 'rules')
			this.entries.splice(firstRules < 0 ? this.entries.length : firstRules, 0, entry)
		}
		this.refresh()
		const queue = this
		return {
			id,
			info,
			get showing() {
				return queue.shown?.entry === entry
			},
			remove: () => this.remove(id)
		}
	}

	/** Takes a line out by its id: off the screen if it shows (the next shown), or out of the queue */
	remove(id: number): void {
		const at = this.entries.findIndex((entry) => entry.id === id)
		if (at < 0) return
		this.entries.splice(at, 1)
		this.refresh()
	}

	/** The line showing now, or nothing */
	head(): LineInfo | null {
		return this.shown?.entry.info ?? null
	}

	/** The lines waiting their turn, behind the one showing */
	queue(): LineInfo[] {
		return this.entries.slice(1).map((entry) => entry.info)
	}

	/** The lines said, the oldest first, as many as the look keeps (`history`): for a log of the conversation */
	history(): readonly LineInfo[] {
		return this.said
	}

	/** How many characters of the head's words show now: all of them but while a typewriter types them */
	typed(): number {
		const shown = this.shown
		if (!shown) return 0
		const { info, clock } = shown.entry
		const pace = this.paceOf(info)
		if (pace <= 0 || this.typedOut) return info.text.length
		return Math.min(info.text.length, Math.max(Math.floor((clock() - this.shownAt) * pace), 0))
	}

	/** The head's words are all shown */
	get typedAll(): boolean {
		const head = this.head()
		return !head || this.typed() >= head.text.length
	}

	/**
	 * Enter, or a click on the box: shows the rest of a line still being typed; else moves on from the line showing
	 * (the one who said it takes it away). Whether there was a line to do it to
	 */
	next(): boolean {
		const shown = this.shown
		if (!shown) return false
		if (!this.typedAll) {
			this.typedOut = true
			this.changed()
			return true
		}
		if (shown.entry.info.skippable === false) return false
		shown.entry.onNext?.()
		return true
	}

	/** Moves on from every line, the one showing and those waiting, of a cinematic's (`from: 'cut'`) or the rules' or both */
	skipAll(from?: LineFrom): void {
		for (const entry of [...this.entries]) if (from === undefined || entry.from === from) entry.onNext?.()
	}

	/** Hears every change: a line shown, queued, taken out, typed out. Gives back what stops hearing */
	onChange(listener: () => void): () => void {
		this.listeners.add(listener)
		return () => this.listeners.delete(listener)
	}

	/**
	 * Characters a second a line is typed at: its own, or the look's, as fast as the player set (`speed`). 0 is all at
	 * once, as is a speed with no end
	 */
	paceOf(info: LineInfo): number {
		const pace = info.pace ?? this.options.look?.()?.typewriter ?? 0
		const speed = this.options.speed?.() ?? 1
		return Number.isFinite(speed) ? pace * speed : 0
	}

	/** Shows the head if it is not the line showing: what changes after every say and remove */
	private refresh(): void {
		const head = this.entries[0]
		if (this.shown?.entry === head) return this.changed()
		this.shown?.hide()
		this.shown = null
		if (head) {
			this.typedOut = false
			const { into } = head
			this.shownAt = head.clock() - into
			// once shown, a line put back starts over when it shows again
			head.into = 0
			// the head before what it does on showing, which may say or take out lines itself (a hook of the cut's)
			const shown = { entry: head, hide: () => {} }
			this.shown = shown
			// a line seeked into (the editor scrubbing, a cinematic sought back) is not said twice in a row
			const last = this.said[this.said.length - 1]
			const again = into > 0 && last?.speakerId === head.info.speakerId && last.text === head.info.text && last.from === head.info.from
			if (!head.seen) {
				head.seen = true
				if (!again) {
					this.said.push(head.info)
					const keep = this.options.look?.()?.history ?? HISTORY
					if (this.said.length > keep) this.said.splice(0, this.said.length - keep)
				}
			}
			head.onShow?.(head.info)
			// what onShow did may have taken it out again
			if (this.shown === shown) shown.hide = this.display.show({ ...head.info })
		}
		this.changed()
	}

	private changed(): void {
		for (const listener of [...this.listeners]) listener()
	}
}
