import { lineEnded, lineSaid as lineSaidEvent } from '#engine/engineEvents'
import { defineComponent } from './components'
import type { PlayerId } from './entity'
import { type Message, type MessageRef, toMessage } from './messages'
import { type Step, wait } from './sequences'
import type { World } from './world'
import { replicateEvent } from './replication'

/**
 * Something someone says: a commander between waves, a hero in a cutscene. The rules say a line is said, so that
 * every player hears it at the same moment and a save knows where a conversation was; the view shows it (a box with
 * a portrait, subtitles) and plays its voice. Who the speaker is on the screen, their name and portrait, is the
 * view's (`GameView.cinematics.speakers`)
 *
 * @beta
 */
export interface LineDef {
	/** Who says it, by an id of the game's (`'td.commander'`) */
	speaker: string
	/** What is said, in the words of the game: a message key, with params */
	text: MessageRef
	/** How long it stays, in seconds. `LINE_SECONDS` when left out: the rules know the key of the words, not how long they are */
	seconds?: number
	/**
	 * The unit that says it, by its entity id or its name on the map: the screen shows its face talking (the HUD's
	 * portrait box, or the dialog box's) over the speaker's portrait. The speaker's look's portrait when left out
	 */
	unit?: number | string
	/** How it is said (`angry`, `whisper`): the speaker's face plays its clip for the mood, the box has it for its styles */
	emotion?: string
}

/**
 * Whom a line is said to: a player, some, or everyone
 *
 * @beta
 */
export type Audience = PlayerId | PlayerId[] | 'everyone'

/**
 * A line as it is said: what the engine's `lineSaid` event carries, and what goes to the screen
 *
 * @beta
 */
export interface SaidLine {
	/** The line's number, which a client knows it by */
	id: number
	/** Who says it, the name shown with the line */
	speaker: string
	/** What is said */
	text: Message
	/** How long the line is shown */
	seconds: number
	/** Who hears it. Everyone when left out */
	to?: PlayerId[]
	/** The unit that says it, by its entity id or its name on the map (`LineDef.unit`) */
	unit?: number | string
	/** How it is said (`LineDef.emotion`) */
	emotion?: string
}

/**
 * How long a line stays when it does not say: long enough to read a sentence
 *
 * @internal
 */
export const LINE_SECONDS = 4

/**
 * The line each player hears now, the sequence waiting on it, and the tick it is over at, for skipping. Kept in the
 * world: a save has it
 */
export const current = defineComponent<{ next: number; lines: Record<number, { line: number; run?: number; to?: PlayerId[]; until?: number }> }>({ id: 'core.dialog', default: () => ({ next: 1, lines: {} }) })

/**
 * What is said in a world
 *
 * @beta
 */
export class Dialog {
	constructor(private readonly world: World) {}

	/**
	 * Says a line, now. On its own it waits for nothing: in a sequence, `talk` says lines one after the other, each
	 * for as long as it lasts. `run` is the sequence that waits on it, which skipping the line hurries along
	 */
	say(to: Audience, line: LineDef, run?: number): SaidLine {
		const state = this.world.state(current)
		const text = toMessage(line.text)
		const players = to === 'everyone' ? undefined : Array.isArray(to) ? to : [to]
		const said: SaidLine = {
			id: state.next++,
			speaker: line.speaker,
			text,
			seconds: line.seconds ?? LINE_SECONDS,
			to: players,
			...(line.unit !== undefined && { unit: line.unit }),
			...(line.emotion !== undefined && { emotion: line.emotion })
		}
		// a line that waits to be moved on lasts until it is
		const until = Number.isFinite(said.seconds) ? this.world.tick + Math.ceil(said.seconds * this.world.tickRate) : undefined
		for (const player of players ?? this.listeners()) state.lines[player] = { line: said.id, run, to: players, ...(until !== undefined && { until }) }
		this.world.events.emit(lineSaidEvent, said)
		return said
	}

	/**
	 * A player asks to skip the line they hear: it ends, and a conversation goes on to its next line. Only a line
	 * said to them alone can be: what others hear too goes on for them
	 */
	skip(player: PlayerId): void {
		const state = this.world.state(current)
		const heard = state.lines[player]
		if (!heard || heard.to?.length !== 1 || heard.to[0] !== player) return
		delete state.lines[player]
		// a line that is over is skipped no more: the sequence that said it waits on something else by now (a minute
		// before the next wave), which skipping it once cut short
		if (heard.until !== undefined && this.world.tick >= heard.until) return
		this.world.events.emit(lineEnded, { id: heard.line, to: [player] })
		if (heard.run !== undefined) this.world.sequences.hurry(heard.run)
	}

	/** The players a line said to everyone is heard by: everyone who plays */
	private listeners(): PlayerId[] {
		const players: PlayerId[] = []
		for (const player of this.world.players.values()) if (!player.neutral) players.push(player.id)
		return players
	}
}

/**
 * The steps of a conversation, for a sequence: each line is said and stays for as long as it lasts, then the next.
 * Skipping a line (the `skipLine` command) goes on to the next at once:
 *
 *     defineSequence({ id: 'td.beforeTheBoss', steps: [...talk(DEFENDER, [{ speaker: 'td.commander', text: 'bossComing' }, ...])] })
 *
 * @public
 */
export function talk<D = undefined>(to: Audience, lines: LineDef[]): Step<D>[] {
	return lines.flatMap((line): Step<D>[] => [(world, _data, run) => void world.dialog.say(to, line, run), wait(line.seconds ?? LINE_SECONDS)])
}

/** A line said, to whom it is for: everyone when it names nobody */
export const toldLine = replicateEvent(lineSaidEvent, 'line', (line, view) =>
	!line.to || line.to.includes(view.player) ? { type: 'line', line: structuredClone(line) } : undefined
)

/** A line over, to whom it was for */
export const toldLineEnded = replicateEvent(lineEnded, 'lineEnded', ({ id, to }, view) =>
	to.includes(view.player) ? { type: 'lineEnded', id } : undefined
)
