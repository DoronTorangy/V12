import { type MessageRef, toMessage } from '@v12-engine/engine'
import type { Cut } from '#client/client/cinematic'
import { type DialogLine, DialogQueue, lineTime, type QueuedLine } from '#client/client/dialog'
import type { LineInfo } from '#client/client/ui'
import type { LaneItem } from './def'

/**
 * The dialog as a cinematic drives it (`cut.dialog`, cinematic plan C1): the code form of the dialog lane. Lines go
 * into the stage's queue (`client.dialog`, with the rules' lines: one box, a cinematic's lines first), each shown
 * when its turn comes and for its seconds of the cut's clock from then. A line that waits stays until it is moved on
 * (Enter, a click); one that also `holds` stands the cut's clock still once its time is up, so the picture stands on
 * it. On a stage without a dialog of its own (a test's), the cut keeps a queue of its own and shows its head through
 * `stage.say`
 */

/**
 * How a line is said (`cut.say`): see `DialogLine` for each. `seconds: Infinity` is a line that waits, as before
 *
 * @beta
 */
export type SayOptions = Omit<DialogLine, 'speaker' | 'text'>

/**
 * What a line shown by code (`CutDialog.show`) is told besides the line
 *
 * @beta
 */
export interface ShowOptions {
	/** Seconds of the cut it began before now: a line seeked into the middle of, typed that far already */
	into?: number
	/** The item of a lane it is, for the `line` hook */
	item?: LaneItem
	/** It shows: at the head of the queue, now */
	onShow?(line: LineInfo): void
	/** It is moved on (Enter, a click): taken away when left out */
	onNext?(): void
}

/**
 * The dialog of a cut: see the top of this file
 *
 * @beta
 */
export class CutDialog {
	/** The queue of the cut's own, where the stage has none */
	private own: DialogQueue | undefined
	/** The lines shown by `show` that are not over: taken away when the cinematic is */
	private readonly shown = new Set<QueuedLine>()

	constructor(private readonly cut: Cut) {}

	/** The queue the lines go into: the stage's (`client.dialog`), or one of the cut's own */
	get lines(): DialogQueue {
		const { stage } = this.cut
		return (
			stage.dialog ??
			(this.own ??= new DialogQueue({ show: (line) => stage.say(line.speakerId ?? line.speaker, line.text, line.waits) ?? (() => {}) }))
		)
	}

	/** The words of a line: as they are, or a message of the game's in the player's words (`Stage.words`) */
	words(text: string | MessageRef): string {
		if (typeof text === 'string' && !this.cut.stage.words) return text
		return this.cut.stage.words(text) ?? toMessage(text).key
	}

	/** See `Cut.say` */
	say(speaker: string, text: string | MessageRef, options: number | SayOptions = {}): Promise<void> {
		const { cut } = this
		const said: SayOptions = typeof options === 'number' ? { seconds: options } : options
		const words = this.words(text)
		const waits = said.waits ?? said.seconds === Infinity
		const holds = waits && said.holds === true
		let cleanup = () => {}
		return cut
			.step((done) => {
				let timer: number | undefined
				let release: (() => void) | undefined
				const line = this.show(
					{ ...said, speaker, text: words, waits },
					{
						// its seconds count from when it shows, not from when it was said
						onShow: (info) => {
							if (timer !== undefined) cut.timers.cancel(timer)
							timer = undefined
							// a line that waits and does not hold the clock is over when it is moved on, and not before
							if (waits && !holds) return
							const seconds = said.seconds !== undefined && Number.isFinite(said.seconds) ? said.seconds : lineTime(words, this.lines.paceOf(info))
							timer = cut.timers.after(seconds, () => {
								timer = undefined
								if (waits) release = cut.clock.hold()
								else done()
							})
						},
						onNext: () => done()
					}
				)
				cleanup = () => {
					if (timer !== undefined) cut.timers.cancel(timer)
					timer = undefined
					release?.()
					release = undefined
					line.remove()
				}
				return cleanup
			})
			.finally(() => cleanup())
	}

	/**
	 * Shows a line with no step of its own: what the dialog lane does with each of its clips. Its typewriter goes by
	 * the cut's clock; the `line` hook is heard as it shows. What it gives back takes it away; the cinematic over
	 * takes it away too
	 */
	show(line: DialogLine, options: ShowOptions = {}): QueuedLine {
		const { cut } = this
		// a unit's face by a name of the cinematic's (a ref, A5): found now, as the line is said
		const { portrait } = line
		if (portrait && typeof portrait === 'object' && typeof portrait.unit === 'string') {
			const entity = cut.entity(portrait.unit)
			if (entity !== undefined) line = { ...line, portrait: { ...portrait, unit: entity } }
		}
		const queued: QueuedLine = this.lines.say(line, {
			from: 'cut',
			into: options.into,
			clock: () => cut.clock.time,
			onShow: (info) => {
				options.onShow?.(info)
				cut.emit('line', { speaker: line.speaker, text: line.text, ...(options.item && { item: options.item }) })
			},
			onNext: options.onNext ?? (() => kept.remove())
		})
		const kept: QueuedLine = {
			id: queued.id,
			info: queued.info,
			get showing() {
				return queued.showing
			},
			remove: () => {
				this.shown.delete(kept)
				queued.remove()
			}
		}
		this.shown.add(kept)
		return kept
	}

	/** The line showing now, of the cut's or the rules', or nothing */
	head(): LineInfo | null {
		return this.lines.head()
	}

	/** The lines waiting their turn behind the one showing: the cut's, then the rules' */
	queue(): LineInfo[] {
		return this.lines.queue()
	}

	/** The lines said, the oldest first (`DialogQueue.history`): for a log of the conversation */
	history(): readonly LineInfo[] {
		return this.lines.history()
	}

	/** Enter: shows the rest of a line being typed, else moves on from the line showing (`DialogQueue.next`) */
	next(): boolean {
		return this.lines.next()
	}

	/** Moves on from every line of the cinematic's, the one showing and those waiting: a script's `say` settles */
	skipAll(): void {
		this.lines.skipAll('cut')
	}

	/** Takes away every line the cut showed that is still up: the cinematic is over */
	clear(): void {
		for (const line of [...this.shown]) line.remove()
	}
}
