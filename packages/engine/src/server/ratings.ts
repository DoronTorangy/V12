import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import type { GameResult } from '#engine/game'

/*
 * Ranks (features-plan H4): a rating for each player in each mode, Elo, kept by the server from the results of its
 * games. There are no accounts: a player is who brings the same key (`join`'s `who`, kept in their browser), or who a
 * login says they are (`SeatAnswer.id`); what is kept and shown is a hash of it (`ratedId`), never the key
 */

/**
 * A player's standing in a mode
 *
 * @beta
 */
export interface Rating {
	/** The player's rating number in the mode, moved by every rated game they finish */
	rating: number
	/** How many rated games they have played in the mode */
	games: number
	/** How many of those games they won */
	wins: number
	/** The name they last played by */
	name: string
}

/**
 * Where a server keeps ratings (`GameServerOptions.ratings`): what it reads to show in the lobby and the list, and
 * what it tells of every game that ended. `createRatings` keeps them in a file, or in memory; a game's own keeps them
 * where it likes (a database)
 *
 * @beta
 */
export interface Ratings {
	/** A player's standing in a mode, by their rated id (`ratedId`): none for one who never played it */
	get(mode: string, player: string): Rating | undefined
	/** Takes in a game that ended: the rated seats' ratings move by how it went, against what was expected */
	record(result: GameResult): void | Promise<void>
	/**
	 * The best of a mode, best first, with their rated ids and places (from 1): what `/ratings` lists. A store with none
	 * lists nothing @beta
	 */
	top?(mode: string, count: number): RatedPlayer[]
	/** A player's place in a mode (from 1), with their standing: none for one who never played it @beta */
	placeOf?(mode: string, player: string): RatedPlayer | undefined
}

/**
 * A player in a list of the best: their standing, their rated id (`ratedId`), and their place, from 1
 *
 * @beta
 */
export interface RatedPlayer extends Rating {
	/** The player's rated id (`ratedId`), a hash of who they are, never their key */
	id: string
	/** Their place among the best, counted from 1 */
	place: number
}

/**
 * The id a player is rated by: a hash of their key or login id, safe to show and keep. The same key, the same id
 *
 * @beta
 */
export const ratedId = (key: string): string => createHash('sha256').update(key).digest('hex').slice(0, 16)

/**
 * Ratings kept in a file (`file`, JSON, read once and written after every game) or in memory: Elo, each side's
 * players against the average of the other's, `k` 32, starting at 1500. The computer counts as `start`, and is not
 * rated; a game with no winner, or with players of one side only, changes nothing
 *
 * @beta
 */
export function createRatings(options: { file?: string; k?: number; start?: number } = {}): Ratings & { ready: Promise<void> } {
	const k = options.k ?? 32
	const start = options.start ?? 1500
	let byMode: Record<string, Record<string, Rating>> = {}
	const ready = (async () => {
		if (!options.file) return
		// none yet: empty. One that cannot be read is not written over, nor started from empty: it says so
		let text: string
		try {
			text = await readFile(options.file, 'utf8')
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code === 'ENOENT') return
			throw error
		}
		byMode = JSON.parse(text)
	})()
	// told to whoever waits for it (`ready`, `record`), not to the process as a rejection nobody heard
	ready.catch(() => undefined)
	let writing = Promise.resolve()
	const keep = () => {
		if (!options.file) return writing
		const file = options.file
		writing = writing.then(async () => {
			await mkdir(dirname(file), { recursive: true })
			await writeFile(file, JSON.stringify(byMode, null, 1))
		})
		return writing
	}
	/** A mode's players, best first: by rating, then by more games, then by id, so the order is always the same */
	const ranked = (mode: string): RatedPlayer[] =>
		Object.entries(byMode[mode] ?? {})
			.sort(([a, x], [b, y]) => y.rating - x.rating || y.games - x.games || (a < b ? -1 : 1))
			.map(([id, rating], index) => ({ id, place: index + 1, ...rating }))
	return {
		ready,
		get: (mode, player) => byMode[mode]?.[player],
		top: (mode, count) => ranked(mode).slice(0, Math.max(0, count)),
		placeOf: (mode, player) => ranked(mode).find((each) => each.id === player),
		async record(result) {
			await ready
			if (result.winner === null || result.failed) return
			const seats = result.seats.filter((seat) => seat.outcome !== 'none')
			const rated = seats.filter((seat) => !seat.ai && seat.rated)
			if (!rated.length) return
			const table = (byMode[result.mode] ??= {})
			const ratingOf = (seat: (typeof seats)[number]) => (!seat.ai && seat.rated ? (table[seat.rated]?.rating ?? start) : start)
			const sides = new Map<string, (typeof seats)[number][]>()
			for (const seat of seats) {
				const side = seat.outcome
				sides.set(side, [...(sides.get(side) ?? []), seat])
			}
			const winners = sides.get('victory') ?? []
			const losers = sides.get('defeat') ?? []
			if (!winners.length || !losers.length) return
			const average = (list: typeof seats) => list.reduce((sum, seat) => sum + ratingOf(seat), 0) / list.length
			const changes = rated.map((seat) => {
				const won = seat.outcome === 'victory'
				const theirs = average(won ? losers : winners)
				const mine = ratingOf(seat)
				const expected = 1 / (1 + 10 ** ((theirs - mine) / 400))
				return { seat, won, next: mine + k * ((won ? 1 : 0) - expected) }
			})
			for (const { seat, won, next } of changes) {
				const before = table[seat.rated!] ?? { rating: start, games: 0, wins: 0, name: seat.name }
				table[seat.rated!] = { rating: Math.round(next), games: before.games + 1, wins: before.wins + (won ? 1 : 0), name: seat.name }
			}
			await keep()
		}
	}
}
