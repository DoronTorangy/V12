/**
 * Rooms of a random map (world plan G3): a kind whose room is made anew for each room asked for (`RoomKind.room` as a
 * function), each a game on a map made by the game's generator (`generatedMode`), sent whole to who joins
 */
import { afterEach, describe, expect, it } from 'vitest'
import { openSocket, presetGenerator } from '@v12-engine/engine'
import { GameRooms, generatedMode } from '@v12-engine/engine/server'
import { meleeBrain } from '@v12-engine/engine/ai'
import { fixtureGame } from '@v12-engine/engine/testing'

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
async function until<T>(found: () => T | undefined, ms = 8000): Promise<T> {
	const end = Date.now() + ms
	for (;;) {
		const value = found()
		if (value !== undefined) return value
		if (Date.now() > end) throw new Error('waited too long')
		await wait(10)
	}
}

/** The fixture, with a brain for the seat the computer plays */
const game = { ...fixtureGame(), brains: [meleeBrain] }
const generator = presetGenerator({ trees: ['nature/trees.glb'], rocks: ['nature/rock.glb'] })
let closing: { close(): Promise<void> }[] = []
afterEach(async () => {
	for (const each of closing) await each.close()
	closing = []
})

describe('a room of a random map', () => {
	it('is a game on a map made for it: another for each room, the seed asked for kept, sent whole to who joins', async () => {
		const seen: number[] = []
		const rooms = await GameRooms.start({
			port: 0,
			log: () => undefined,
			rooms: {},
			kinds: {
				random: {
					name: 'A random map',
					room: (settings) => {
						const mode = generatedMode(game, generator, {
							width: 64,
							depth: 64,
							players: 2,
							symmetry: 'half',
							...(settings.seed && { seed: Number(settings.seed) })
						})
						seen.push(mode.map.generated!.seed)
						// the computer plays the second seat
						return { mode, ai: [mode.seats[1].player] }
					}
				}
			}
		})
		closing.push(rooms)
		// listed as any kind, with its seats for players
		const listed = (await (await fetch(`http://localhost:${rooms.port}/games`)).json()) as { kinds: { id: string; name: string; needed?: number }[] }
		expect(listed.kinds).toEqual([expect.objectContaining({ id: 'random', name: 'A random map', needed: 1 })])
		const asked = async (settings: Record<string, string>) =>
			(await (
				await fetch(`http://localhost:${rooms.port}/games`, {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({ kind: 'random', settings })
				})
			).json()) as { room: string }
		const first = await asked({ seed: '42' })
		const second = await asked({})
		expect(first.room).not.toBe(second.room)
		// the one listing made, then one for each room: the seed asked for, and a new one
		expect(seen.slice(-2)[0]).toBe(42)
		expect(seen.slice(-1)[0]).not.toBe(42)
		// who joins is sent the map as it was made: its ground whole (it is not among the game's maps), and its trees
		const transport = await openSocket(`ws://localhost:${rooms.port}/${first.room}`)
		const told: { type: string; terrain?: unknown; doodads?: unknown[] }[] = []
		transport.onMessage((text) => void told.push(JSON.parse(text)))
		transport.send(JSON.stringify({ type: 'join', name: 'Tester' }))
		const welcome = await until(() => told.find((message) => message.type === 'welcome'))
		expect(welcome.terrain).toBeDefined()
		expect(welcome.doodads?.length).toBeGreaterThan(20)
		transport.close()
	}, 20000)
})
