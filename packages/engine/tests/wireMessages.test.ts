/**
 * One wire, both layers (design review E11): what a player is sent is the game's or a server's (or a relay's), read
 * with a shape check, and what a player sends is read the same way. Anything else is not a message
 */
import { describe, expect, it } from 'vitest'
import { isServerMessage, readHostMessage, readPlayerMessage } from '@v12-engine/engine'

describe('a message on the wire', () => {
	it('is the game’s or a server’s, told apart by its type', () => {
		const pong = readHostMessage(JSON.stringify({ type: 'pong', at: 3 }))!
		const seated = readHostMessage(JSON.stringify({ type: 'seated', player: 2, token: 't' }))!
		const waiting = readHostMessage(JSON.stringify({ type: 'waiting', key: 'k' }))!
		expect([isServerMessage(pong), isServerMessage(seated), isServerMessage(waiting)]).toEqual([false, true, true])
		expect(readPlayerMessage(JSON.stringify({ type: 'join', name: 'Ann' }))).toEqual({ type: 'join', name: 'Ann' })
		expect(readPlayerMessage(JSON.stringify({ type: 'ack', tick: 9 }))).toEqual({ type: 'ack', tick: 9 })
	})

	it('is nothing when it is not one: not JSON, not an object, a type neither side has, or the other way', () => {
		for (const text of ['nope', '3', '[]', 'null', JSON.stringify({ type: 'hello' }), JSON.stringify({ kind: 'delta' })]) {
			expect(readHostMessage(text)).toBeUndefined()
			expect(readPlayerMessage(text)).toBeUndefined()
		}
		// a player is never sent a command, and never sends a welcome
		expect(readHostMessage(JSON.stringify({ type: 'command', seq: 1, command: {} }))).toBeUndefined()
		expect(readPlayerMessage(JSON.stringify({ type: 'welcome' }))).toBeUndefined()
		// a type of an object's own, not one it inherits
		expect(readHostMessage(JSON.stringify({ type: 'toString' }))).toBeUndefined()
	})
})
