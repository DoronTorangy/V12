import { type Logger, rootLogger } from '@v12-engine/engine'

/**
 * What the client says when it is no one game's to say: a game got ready (`loadGame`), an engine made, a page
 * launched into. Under the root logger (`rootLogger`), so the console has it, and whoever listens there
 *
 * @beta
 */
export const clientLog: Logger = rootLogger.child()
