import { type LogEntry, Logger, logLine, rootLogger } from '#engine/log'

/**
 * What a server may be given to log with: a logger, or a function that takes each line as text
 *
 * @beta
 */
export type ServerLog = Logger | ((line: string) => void)

/**
 * The logger of a server, from what it was started with. A logger: one under it. A function of lines: a logger of its
 * own that gives it the server's own entries as their words, and everything else (a game's, a warning) as a whole
 * line. Nothing: one under the root, which says warnings and errors only, as a server said nothing else before
 */
export function serverLogger(given: ServerLog | undefined): Logger {
	if (given instanceof Logger) return given.child()
	if (!given) return rootLogger.child({ level: 'warn' })
	const logger = new Logger()
	logger.to((entry: LogEntry) => given(entry.category === 'server' && entry.level === 'info' ? entry.message : logLine(entry)))
	return logger
}
