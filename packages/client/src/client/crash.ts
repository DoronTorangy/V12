import { errorFields, type LogEntry, type Replay, type WorldSave } from '@v12-engine/engine'

/**
 * Why a game stopped:
 * - `load`: it could not be loaded (its map, its files, its engine)
 * - `frame`: something in the client's frame threw that nothing else caught: the picture would have stood still
 * - `device`: the graphics device it was drawn with was lost (a driver that restarted, a GPU taken back by the system)
 * - `rules`: its rules threw and the game ended there (`GameSession.failure`, `Rules.onError`)
 *
 * @beta
 */
export type CrashKind = 'load' | 'frame' | 'device' | 'rules'

/**
 * What is known of a game that stopped, as plain data: for the error screen, and for a crash report the game sends
 * where it likes (`onCrash`). The library sends it nowhere by itself
 *
 * @beta
 */
export interface CrashReport {
	/** What kind of stop it was, such as a lost device or an error in the rules */
	kind: CrashKind
	/** What the player is told, in a sentence */
	message: string
	/** The error itself, where there was one: a lost device has none */
	error?: { name: string; message: string; stack?: string }
	/** The part it came from, in words: `the system "waves"`, `the frame` */
	where?: string
	/** The game: its id, what it is called, its version (`Rules.version`) and the exact one (`Registry.hash`) */
	game: { id?: string; name: string; version?: string; hash?: string }
	/** The tick the game was at, once it was on */
	tick?: number
	/** The last things the client and the game said (`client.logs`), the oldest first */
	logs: readonly LogEntry[]
	/**
	 * The game as it stood when it stopped, for a game played in the page whose world could still be saved (after an
	 * error in its rules too, where it can): to load and look at, or to go on from @beta
	 */
	save?: WorldSave
	/** The game from its start as it was recorded (`recordGame`), for a game played in the page that was: to play back up to the stop @beta */
	replay?: Replay
	/** When, in milliseconds of the clock (`Date.now`) */
	time: number
}

/**
 * A game the client stopped drawing, with the report of why and, for a game played in the page, where it stood
 *
 * @beta
 */
export interface ClientStop {
	/** The report of why the game stopped */
	report: CrashReport
	/**
	 * A save of the game as it stood when it stopped, for a game played in the page whose world is whole: a lost
	 * device leaves the simulation as it was, and "Load again" goes on from there. None after an error in the rules
	 */
	save?: WorldSave
	/** The device came back (WebGL gives its context back): the game is loaded again from `save` without asking */
	restored?: boolean
}

/**
 * What there is to do about a game that stopped: on the client's error screen as buttons, and given to a game's own
 *
 * @beta
 */
export interface ErrorActions {
	/**
	 * The game again: from where it stood when its device was lost, from its start otherwise
	 */
	loadAgain(): void
	/** The game again from a save, or from its start */
	restart(from?: WorldSave): void
	/**
	 * The last place to go on from, where there is one: the rules' last checkpoint, or the newest save of this game in
	 * the browser. Nothing for a game that cannot be saved
	 */
	lastSave(): Promise<{ label: string; save: WorldSave } | undefined>
	/** Out of the game, where the page has a way: back to the scenes, the menu. Nothing without */
	back?: { label: string; run: () => void }
}

/**
 * A report as text to copy or keep: its JSON, laid out
 *
 * @beta
 */
export const crashReportText = (report: CrashReport): string => JSON.stringify(report, null, '\t')

/**
 * Hands a report to the browser to save as a file, with its save and its replay (`<game>-crash-<when>.json`)
 *
 * @beta
 */
export function downloadCrashReport(report: CrashReport): void {
	const url = URL.createObjectURL(new Blob([crashReportText(report)], { type: 'application/json' }))
	const link = document.createElement('a')
	link.href = url
	link.download = `${(report.game.id ?? report.game.name).replace(/[^\w-]+/g, '-')}-crash-${new Date(report.time).toISOString().slice(0, 16).replace(/:/g, '')}.json`
	link.click()
	setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** How many of the log's last entries go into a report */
const REPORTED = 100

/** A report, from what threw and what was said before it */
export function crashReport(
	kind: CrashKind,
	message: string,
	context: {
		error?: unknown
		where?: string
		game: CrashReport['game']
		tick?: number
		logs?: readonly LogEntry[]
		save?: WorldSave
		replay?: Replay
	}
): CrashReport {
	return {
		kind,
		message,
		...(context.error !== undefined && { error: errorFields(context.error) }),
		...(context.where && { where: context.where }),
		game: context.game,
		...(context.tick !== undefined && { tick: context.tick }),
		logs: (context.logs ?? []).slice(-REPORTED),
		...(context.save && { save: context.save }),
		...(context.replay && { replay: context.replay }),
		time: Date.now()
	}
}
