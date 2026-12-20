/**
 * What becomes of a part of a game that throws: a hook's handler, a listener, a system, a timer, a unit's order, a
 * player's command. The game says (`Rules.onError`), or whoever runs it (a server, a page); a world that is told
 * nothing throws, as it always did, so that a test sees every error.
 */
import type { EntityId, PlayerId } from './entity'
import type { World } from './world'

/**
 * - `throw`: the error goes on to whoever stepped the world. Nothing is hidden: for tests and development
 * - `end`: the game ends there, with the reason kept (`world.failure`) and told to the players. The world is not
 *   stepped again. What a server and a launched game do when nothing is said: one game ends, and nothing else does
 * - `disable`: the part that threw is switched off and the game goes on without it: the handler, the listener, the
 *   system or the timer no longer runs; the order is taken off its unit, the command refused. Never done unasked: a
 *   rule that is quietly gone is a game that goes quietly wrong
 *
 * @beta
 */
export type ErrorAnswer = 'throw' | 'end' | 'disable'

/**
 * The part of the game that threw
 *
 * @beta
 */
export interface ErrorSite {
	/** What sort of part threw: a hook's handler, a listener, a system, a timer, a unit's order or a player's command */
	kind: 'hook' | 'listener' | 'system' | 'timer' | 'order' | 'command'
	/** Its id: the handler's, the listener's, the system's name, the timer's, the order's or the command's type */
	id: string
	/** The hook a handler is on */
	hook?: string
	/** The unit whose order it was */
	entity?: EntityId
	/** The player whose command it was */
	player?: PlayerId
	/** The mod that added the part or changed it last, for a game with mods (`composeGame`) */
	mod?: string
}

/**
 * What to do about an error: the same for all of them, or decided for each
 *
 * @beta
 */
export type ErrorPolicy = ErrorAnswer | ((error: unknown, where: ErrorSite, world: World) => ErrorAnswer)

/**
 * Why a game ended on an error (`world.failure`): plain data, for a log, a save's notes, a player's screen
 *
 * @beta
 */
export interface WorldFailure {
	/** What is said to whoever played: no more than that it stopped, and in what */
	message: string
	/** The part that threw */
	where: ErrorSite
	/** The thrown error as plain data: its class name, its message and its stack where it had one */
	error: { name: string; message: string; stack?: string }
	/** The tick the world was stepping when the part threw */
	tick: number
}

/** Thrown to leave the tick a game ends in (`end`): caught by `World.step`, and never seen outside it */
export class GameEnded extends Error {
	constructor(readonly failure: WorldFailure) {
		super(failure.message)
	}
}

/**
 * Why a command was turned away (`commandRejected`): a type the game has not got, fields not as its definition says, a
 * player not in the game, a unit not theirs, one there is not, more than a tick takes, or a director's command sent
 * with no cinematic playing on the sender's screen (`directorPack`)
 *
 * @beta
 */
export type RejectedKind = 'unknownType' | 'badFields' | 'noSuchPlayer' | 'notTheirs' | 'noSuchUnit' | 'tooMany' | 'notDirecting'

/** What a part switched off is kept as (`world.disabled`, a save): its kind, id, hook and mod, nothing of the moment it threw */
export const siteOf = (where: ErrorSite): ErrorSite => ({
	kind: where.kind,
	id: where.id,
	...(where.hook !== undefined && { hook: where.hook }),
	...(where.mod !== undefined && { mod: where.mod })
})

/**
 * The name a part goes by among those switched off (`world.disabled`)
 *
 * @internal
 */
export const siteKey = (where: ErrorSite): string => (where.kind === 'hook' ? `hook:${where.hook}:${where.id}` : `${where.kind}:${where.id}`)

/**
 * A part in words: `the handler "thorns" of the hook "damage"`
 *
 * @beta
 */
export function siteWords(where: ErrorSite): string {
	switch (where.kind) {
		case 'hook':
			return `the handler "${where.id}" of the hook "${where.hook}"`
		case 'listener':
			return `the listener "${where.id}"`
		case 'system':
			return `the system "${where.id}"`
		case 'timer':
			return `the timer "${where.id}"`
		case 'order':
			return `the order "${where.id}" of the unit ${where.entity}`
		case 'command':
			return `the command "${where.id}" of player ${where.player}`
	}
}

/** Which mod added or last changed each part of a game put together with mods, by the words `composeGame` knows it by */
const changedBy = new WeakMap<object, ReadonlyMap<string, string>>()

/** Kept by `composeGame` for the game it makes: who changed what, to say whose a part that throws is */
export function notePartOwners(game: object, owners: ReadonlyMap<string, string>): void {
	changedBy.set(game, owners)
}

/** The parts' owners as noted for a game: none for one without mods */
export const partOwners = (game: object): ReadonlyMap<string, string> => changedBy.get(game) ?? new Map()

const PART_WORDS: Record<ErrorSite['kind'], string> = {
	hook: 'hook handler',
	listener: 'listener',
	system: 'system',
	timer: 'timer',
	order: 'order',
	command: 'command'
}

/** The mod a part is of, when a mod added it or changed it: nothing for a part of the game itself */
export const modOfPart = (game: object | null | undefined, where: ErrorSite): string | undefined =>
	game ? changedBy.get(game)?.get(`${PART_WORDS[where.kind]} "${where.id}"`) : undefined
