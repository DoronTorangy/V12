/**
 * The log: what the engine, a server, the client and a game say about what they do, as entries of plain data that go
 * to whoever asked for them (a sink). A world has its own (`world.log`), whose entries say which game and which tick
 * they are from; every logger passes its entries up to the one it was made under, so that a sink at the top
 * (`rootLogger.to`, or a server's own) sees all of them.
 *
 * The log says, and nothing else: it reads nothing of the simulation's chances, changes nothing in a world, and is
 * not kept in a save. Two runs of a game are the same whether anyone listens or not.
 */

/**
 * How much an entry matters: `debug` for whoever looks closely, `error` for what went wrong
 *
 * @beta
 */
export type LogLevel = 'debug' | 'info' | 'warn' | 'error'

/**
 * The levels of log entries from least to most important, in the order `Logger.says` ranks them
 *
 * @beta
 */
export const LOG_LEVELS: readonly LogLevel[] = ['debug', 'info', 'warn', 'error']

/**
 * One thing said. Plain data: it crosses a session, a worker and a file as it is
 *
 * @beta
 */
export interface LogEntry {
	/** How much the entry matters */
	level: LogLevel
	/** What part said it: `server`, `game`, `assets`, a mod's own */
	category: string
	/** What was said, in words */
	message: string
	/** What it is about, by name: an entity's id, a player, a file, an error (`errorFields`) */
	fields?: Record<string, unknown>
	/** The game it was said in, and its tick, where it was said in one */
	game?: string
	/** The tick of the game it was said in, where it was said in a world */
	tick?: number
	/** When, in milliseconds of the clock (`Date.now`). Never read by the simulation */
	time: number
}

/**
 * Where entries go: the console, a file, a panel, a service
 *
 * @beta
 */
export type LogSink = (entry: LogEntry) => void

/**
 * What a logger adds to each of its entries: the game and the tick of a world, the fields of a part
 *
 * @beta
 */
export type LogContext = () => Partial<Pick<LogEntry, 'game' | 'tick'>> & { fields?: Record<string, unknown> }

/**
 * The options a `Logger` is made with
 *
 * @beta
 */
export interface LoggerOptions {
	/** The logger this one passes its entries up to. None for one that stands alone */
	parent?: Logger
	/** The least an entry must matter to be said here: everything when left out */
	level?: LogLevel
	/** What the logger adds to each entry it passes on: the game, the tick and the fields */
	context?: LogContext
}

/**
 * An error as plain data, for an entry's fields: what it is called, what it says, and where it was thrown
 *
 * @beta
 */
export function errorFields(error: unknown): { name: string; message: string; stack?: string } {
	if (error instanceof Error) return { name: error.name, message: error.message, ...(error.stack && { stack: error.stack }) }
	return { name: 'Error', message: String(error) }
}

/**
 * An entry as one line of text: `warn [server] tick 120 of td: a connection took in too slowly {bytes: 12}`
 *
 * @beta
 */
export function logLine(entry: LogEntry): string {
	const where = entry.game !== undefined ? ` ${entry.tick !== undefined ? `tick ${entry.tick} of ` : ''}${entry.game}:` : ''
	const fields = entry.fields && Object.keys(entry.fields).length ? ` ${JSON.stringify(entry.fields)}` : ''
	return `${entry.level} [${entry.category}]${where} ${entry.message}${fields}`
}

/**
 * Writes entries to the console, each by its level. An error among the fields is shown as the console shows errors
 *
 * @beta
 */
export const consoleSink: LogSink = (entry) => {
	const { error, ...fields } = entry.fields ?? {}
	const line = logLine({ ...entry, fields })
	const write =
		entry.level === 'error' ? console.error : entry.level === 'warn' ? console.warn : entry.level === 'debug' ? console.debug : console.log
	const thrown = error && typeof error === 'object' && 'stack' in error ? (error as { stack?: string }).stack : undefined
	if (thrown) write(line, `\n${thrown}`)
	else write(line)
}

/**
 * A logger: it takes entries of a level and above and sends them to its sinks and its parent
 *
 * @beta
 */
export class Logger {
	/** The least an entry must matter to be said: what is under it is dropped here, and goes no further */
	level: LogLevel
	private readonly parent?: Logger
	private readonly context?: LogContext
	private readonly sinks = new Set<LogSink>()

	constructor(options: LoggerOptions = {}) {
		this.parent = options.parent
		this.level = options.level ?? 'debug'
		this.context = options.context
	}

	/** Sends this logger's entries, and those of every logger under it, to a sink. Returns what stops it */
	to(sink: LogSink): () => void {
		this.sinks.add(sink)
		return () => this.sinks.delete(sink)
	}

	/** A logger under this one: its entries carry what `context` adds, and are passed up here */
	child(options: Omit<LoggerOptions, 'parent'> | LogContext = {}): Logger {
		return new Logger({ parent: this, ...(typeof options === 'function' ? { context: options } : options) })
	}

	/** Whether an entry of this level would be said: for not putting together what nobody will read */
	says(level: LogLevel): boolean {
		return LOG_LEVELS.indexOf(level) >= LOG_LEVELS.indexOf(this.level)
	}

	/** Says an entry of the level, the category and the message, with its fields when given; dropped when the logger does not say that level */
	log(level: LogLevel, category: string, message: string, fields?: Record<string, unknown>): void {
		if (!this.says(level)) return
		this.pass({ level, category, message, ...(fields && { fields }), time: Date.now() })
	}

	/** Says a `debug` entry */
	debug(category: string, message: string, fields?: Record<string, unknown>): void {
		this.log('debug', category, message, fields)
	}
	/** Says an `info` entry */
	info(category: string, message: string, fields?: Record<string, unknown>): void {
		this.log('info', category, message, fields)
	}
	/** Says a `warn` entry */
	warn(category: string, message: string, fields?: Record<string, unknown>): void {
		this.log('warn', category, message, fields)
	}
	/** Says an `error` entry */
	error(category: string, message: string, fields?: Record<string, unknown>): void {
		this.log('error', category, message, fields)
	}

	/**
	 * Takes an entry made elsewhere (a world's, by the client that shows it; a server's, sent to a tool) as if it was
	 * said here: to this logger's sinks, and up. What it already says of its game and its tick is kept
	 */
	pass(entry: LogEntry): void {
		if (!this.says(entry.level)) return
		const added = this.context?.()
		const full: LogEntry = added
			? {
					...entry,
					...(entry.game === undefined && added.game !== undefined && { game: added.game }),
					...(entry.tick === undefined && added.tick !== undefined && { tick: added.tick }),
					...(added.fields && { fields: { ...added.fields, ...entry.fields } })
				}
			: entry
		// a sink that throws is not a reason for what was being done to stop: the log is never the cause of a failure
		for (const sink of this.sinks) {
			try {
				sink(full)
			} catch {
				this.sinks.delete(sink)
			}
		}
		this.parent?.pass(full)
	}
}

/**
 * The logger everything is under when nothing else is said: a world's, a server's, the client's. It writes to the
 * console (`rootConsole.stop()` ends that, for a page or a server that keeps its log elsewhere), from `info` up
 *
 * @beta
 */
export const rootLogger = new Logger({ level: 'info' })

/**
 * The root logger's writing to the console: stopped and started again
 *
 * @beta
 */
export const rootConsole = (() => {
	let stop: (() => void) | null = rootLogger.to(consoleSink)
	return {
		get on(): boolean {
			return stop !== null
		},
		stop(): void {
			stop?.()
			stop = null
		},
		start(): void {
			stop ??= rootLogger.to(consoleSink)
		}
	}
})()

/**
 * The last entries, kept: what a console panel shows, and what goes with a report of a crash
 *
 * @beta
 */
export interface LogRing {
	/** The sink to give to a logger (`Logger.to`) to have the ring keep what it is sent */
	sink: LogSink
	/** The entries kept, the oldest first */
	entries(): readonly LogEntry[]
	/** Empties the ring of the entries it keeps */
	clear(): void
	/** Calls back for each entry as it comes. Returns what stops it */
	onEntry(listener: LogSink): () => void
}

/**
 * Keeps the last `size` entries (500 when left out) of whatever its sink is given
 *
 * @beta
 */
export function createLogRing(size = 500): LogRing {
	let kept: LogEntry[] = []
	const listeners = new Set<LogSink>()
	return {
		sink(entry) {
			kept.push(entry)
			if (kept.length > size) kept = kept.slice(kept.length - size)
			for (const listener of listeners) listener(entry)
		},
		entries: () => kept,
		clear() {
			kept = []
		},
		onEntry(listener) {
			listeners.add(listener)
			return () => listeners.delete(listener)
		}
	}
}
