/**
 * A seat of a server's game (`Seat`): who holds it, and what each step of its life clears, said in one place
 * (design review E12). Taken by a connection (`take`), let go of by one that may come back to it (`drop`), given up
 * (`free`), made new for a new game (`reset`), held no more by whoever it was (`revoke`: a kick)
 */
import type { PlayerId } from '#engine/entity'
import type { ServerSeat } from '#engine/game'
import type { ModeSeat } from './mode'
import type { Connection } from './websocket'

/** A token to come back to a seat with: what only who has it knows */
export function randomToken(): string {
	const bytes = new Uint8Array(16)
	crypto.getRandomValues(bytes)
	return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

/**
 * A seat of a server's game and who holds it
 *
 * @internal
 */
export class Seat implements ServerSeat {
	/** The world's player this seat plays */
	readonly player: PlayerId
	/** The name shown for the seat: the mode's, or the one its player gave */
	name: string
	/** A computer plays it */
	ai: boolean
	/** Someone is in it now */
	connected = false
	/** Whether the player has said they are ready to start, in the lobby */
	ready = false
	/** The seat's chosen settings by name, such as its race, team and colour */
	settings?: Record<string, string>
	/** Who it is rated as (`ratedId`), where the server rates */
	rated?: string
	/** Its player's rating in the mode (`Rating.rating`), where the server rates */
	rating?: number
	/** What lets who held it back in: theirs while they hold it, in the lobby and in the game */
	token?: string
	/** Who holds it, as the `seat` hook said (`SeatAnswer.id`) */
	id?: string
	/** When what an honest client never sends came from it, in this game: the last `cheating.seconds`' worth, and how many in all */
	cheats: { at: number[]; total: number } = { at: [], total: 0 }
	/** The connection of who is in it */
	connection?: Connection

	constructor(
		/** What the mode says of it */
		readonly mode: ModeSeat,
		/** Whether a computer plays it when nobody holds it */
		private readonly computer: boolean,
		settings: Record<string, string>
	) {
		this.player = mode.player
		this.name = mode.name
		this.ai = computer
		this.settings = settings
	}

	/** Nobody in it, nor holding it in a game to come back to, nor a computer */
	get isFree(): boolean {
		return !this.ai && !this.connected && this.token === undefined
	}

	/**
	 * Taken by a connection: whoever was in it before is closed out (a player back from another page), and its token is
	 * kept, or made. A name it is given is taken. Gives the token
	 */
	take(connection: Connection, name?: string): string {
		if (this.connection && this.connection !== connection) this.connection.close()
		this.connected = true
		this.connection = connection
		this.token ??= randomToken()
		if (name) this.name = name.slice(0, 24)
		return this.token
	}

	/** Whoever holds another seat moves here, in the lobby: their connection, token, who they are and their name; not ready */
	takeFrom(other: Seat): void {
		this.connected = true
		this.connection = other.connection
		this.token = other.token
		this.id = other.id
		this.rated = other.rated
		this.name = other.name
		this.ready = false
		other.free()
	}

	/** Its connection gone, held for who had it to come back to (a game on): their token, who they are and their name stay */
	drop(): void {
		this.connected = false
		this.connection = undefined
	}

	/** Given up: free for anyone, with the mode's name, nobody's token, not ready */
	free(): void {
		this.drop()
		this.token = undefined
		this.id = undefined
		this.rated = undefined
		this.ready = false
		this.name = this.mode.name
	}

	/** Held no more by who it was: their token and who they are no good (a kick). Their connection is closed by the caller */
	revoke(): void {
		this.token = undefined
		this.id = undefined
		this.rated = undefined
	}

	/** What a new game starts it with: nobody's cheats, not ready, the computer's where the server says */
	newGame(): void {
		this.cheats = { at: [], total: 0 }
		this.ready = false
		this.ai = this.computer
	}

	/** New, for a new game with nobody: free, and as a new game starts it */
	reset(): void {
		this.free()
		this.newGame()
	}
}
