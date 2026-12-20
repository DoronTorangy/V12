/**
 * Where one who joins a server goes, decided apart from the sockets (design review E12): the doorman reads the seats
 * and the server's say, and answers; the server seats, tells and closes
 */
import { describe, expect, it } from 'vitest'
import { rootLogger } from '@v12-engine/engine'
import { type Connection, type Door, Doorman, type GameServerOptions, Seat } from '@v12-engine/engine/server'

const seats = () => [new Seat({ player: 1, name: 'One' }, false, {}), new Seat({ player: 2, name: 'Two' }, false, {})]
const connection = (address = '1.2.3.4') => ({ address, close() {} }) as unknown as Connection

function doorman(
	over: { phase?: 'lobby' | 'game' | 'ended'; draining?: boolean; options?: Pick<GameServerOptions, 'seat' | 'watch'>; seats?: Seat[] } = {}
) {
	const server = {
		phase: 'lobby' as const,
		draining: false,
		options: {},
		seats: seats(),
		logger: rootLogger,
		publicSeat: (seat: Seat) => seat,
		...over
	}
	return { server, doorman: new Doorman(server) }
}
const placed = (door: Door | Promise<Door>) => door as Door

describe('the doorman', () => {
	it('seats who joins the lobby in the first free seat, and who comes back in theirs', () => {
		const { server, doorman: door } = doorman()
		const first = placed(door.place({ type: 'join', name: 'Ann', who: 'ann' }, '1.2.3.4'))
		expect(first).toMatchObject({ to: 'seat', seat: server.seats[0], name: 'Ann' })
		expect('rated' in first).toBe(true)
		const token = server.seats[1].take(connection())
		const again = placed(door.place({ type: 'join', token }, '1.2.3.4'))
		expect(again).toEqual({ to: 'seat', seat: server.seats[1], name: undefined })
	})

	it('says every seat is taken, lets watch where the server does, and turns away what it must', () => {
		const full = seats()
		for (const seat of full) seat.take(connection())
		expect(placed(doorman({ seats: full }).doorman.place({ type: 'join' }, 'x'))).toEqual({ to: 'full' })
		expect(placed(doorman({ seats: full, phase: 'game', options: { watch: true } }).doorman.place({ type: 'join' }, 'x'))).toEqual({ to: 'watch' })
		expect(placed(doorman({ seats: full, phase: 'game' }).doorman.place({ type: 'join' }, 'x'))).toEqual({
			to: 'refuse',
			reason: 'watching is not open'
		})
		expect(placed(doorman({ draining: true }).doorman.place({ type: 'join' }, 'x'))).toEqual({ to: 'refuse', reason: 'the server is stopping' })
		expect(placed(doorman().doorman.place({ type: 'join', back: true }, 'x'))).toEqual({ to: 'refuse', reason: 'the game you were in is over' })
		expect(doorman().doorman.wrongWire({ type: 'join', protocol: 1 })).toMatch(/another version/)
	})

	it('asks the game where to seat, and checks its answer against the seats', async () => {
		const ask = (answer: unknown) => doorman({ options: { seat: async () => answer as never } }).doorman
		expect(await ask({ player: 2, id: 'ann', rate: 'ann-account' }).place({ type: 'join', name: 'Ann' }, 'x')).toMatchObject({
			to: 'seat',
			id: 'ann',
			rated: expect.any(String)
		})
		expect(await ask({ player: 9 }).place({ type: 'join' }, 'x')).toEqual({ to: 'refuse', reason: 'there is no seat 9' })
		expect(await ask({ refuse: 'no ticket' }).place({ type: 'join' }, 'x')).toEqual({ to: 'refuse', reason: 'no ticket' })
	})
})
