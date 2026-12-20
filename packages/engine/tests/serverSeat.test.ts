/**
 * A server's seat through its life (design review E12): what each step clears, said once, where five places once
 * cleared it each their own way and a seat could end half free (a kick that kept who was connected, a leave in the
 * lobby that kept a cheat count)
 */
import { describe, expect, it } from 'vitest'
import { type Connection, Seat } from '@v12-engine/engine/server'

const connection = () => {
	let closed = false
	return { connection: { close: () => void (closed = true) } as unknown as Connection, closed: () => closed }
}

/** A seat held by a player: in it, with a token, who they are, a rating name, ready, a name of their own and a cheat */
function held(ai = false): Seat {
	const seat = new Seat({ player: 2, name: 'Seat 2' }, ai, {})
	seat.take(connection().connection, 'Ann')
	seat.id = 'ann-id'
	seat.rated = 'ann'
	seat.ready = true
	seat.cheats = { at: [1], total: 1 }
	return seat
}

const fields = (seat: Seat) => ({
	connected: seat.connected,
	connection: seat.connection !== undefined,
	token: seat.token !== undefined,
	id: seat.id,
	rated: seat.rated,
	ready: seat.ready,
	name: seat.name,
	cheats: seat.cheats.total,
	ai: seat.ai
})

describe('a seat of a server', () => {
	it('is taken by a connection: its token made once, the one in it before closed out', () => {
		const seat = new Seat({ player: 2, name: 'Seat 2' }, false, {})
		expect(seat.isFree).toBe(true)
		const first = connection()
		const token = seat.take(first.connection, 'Ann')
		expect(seat.take(connection().connection)).toBe(token)
		expect(first.closed()).toBe(true)
		expect([seat.isFree, seat.name]).toEqual([false, 'Ann'])
	})

	it('clears as each step says', () => {
		const at = { connected: true, connection: true, token: true, id: 'ann-id', rated: 'ann', ready: true, name: 'Ann', cheats: 1, ai: false }
		const after = (step: (seat: Seat) => void) => {
			const seat = held()
			step(seat)
			return fields(seat)
		}
		// gone, in a game: theirs to come back to
		expect(after((seat) => seat.drop())).toEqual({ ...at, connected: false, connection: false })
		// given up: free for anyone (a cheat count is the game's, and a new game clears it)
		expect(after((seat) => seat.free())).toEqual({
			...at,
			connected: false,
			connection: false,
			token: false,
			id: undefined,
			rated: undefined,
			ready: false,
			name: 'Seat 2'
		})
		// kicked: theirs no more, their connection closed by the server
		expect(after((seat) => seat.revoke())).toEqual({ ...at, token: false, id: undefined, rated: undefined })
		// a new game: no cheats, not ready, a computer's where the server says
		expect(after((seat) => seat.newGame())).toEqual({ ...at, ready: false, cheats: 0 })
		// back to the lobby with nobody: all of it
		expect(after((seat) => seat.reset())).toEqual({
			connected: false,
			connection: false,
			token: false,
			id: undefined,
			rated: undefined,
			ready: false,
			name: 'Seat 2',
			cheats: 0,
			ai: false
		})
	})

	it('moves who holds it to another, rating and all, and is free after', () => {
		const from = held()
		const to = new Seat({ player: 3, name: 'Seat 3' }, false, {})
		const token = from.token
		to.takeFrom(from)
		expect([to.token, to.id, to.rated, to.name, to.ready, to.connected]).toEqual([token, 'ann-id', 'ann', 'Ann', false, true])
		expect(from.isFree).toBe(true)
	})

	it('is the computer’s again in a new game where the server says, and never free then', () => {
		const seat = held(true)
		seat.ai = false
		seat.reset()
		expect([seat.ai, seat.isFree]).toEqual([true, false])
	})
})
