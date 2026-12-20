/**
 * A gust of wind from the rules (GRASS-PLAN GR10, `gust`): an event told to the screens of the players who see the
 * place, as a `gust` message, and to nobody else; nothing of the world changed by it
 */
import { describe, expect, it } from 'vitest'
import { gust, gusted, LocalSession, type SessionEvent, type World } from '@v12-engine/engine'
import { fixtureGame, run, testWorld, worldHash } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

/** A world with a soldier of each side at either end, the fog on */
async function sides(): Promise<World> {
	const world = await testWorld(fixtureGame(), { size: 64 })
	world.spawn('soldier', PLAYER, { x: 10, z: 10 })
	world.spawn('soldier', ENEMY, { x: 54, z: 54 })
	run(world, 0.2)
	return world
}

/** The gusts each seat is told of while `blow` is done before a tick */
function told(world: World, blow: () => void, observer = false): Record<number, SessionEvent[]> {
	const seats = [PLAYER, ENEMY].map((player) => ({ player, session: new LocalSession(world, player, { observer }) }))
	const heard: Record<number, SessionEvent[]> = { [PLAYER]: [], [ENEMY]: [] }
	blow()
	world.step()
	for (const { player, session } of seats) {
		for (const snapshot of session.update(world.dt)) for (const event of snapshot.events) if (event.type === 'gust') heard[player].push(event)
		session.dispose()
	}
	return heard
}

describe('a gust of wind from the rules', () => {
	it('is an event of where and what, told as a `gust` to those who see the place, and to nobody else', async () => {
		const world = await sides()
		const emitted: unknown[] = []
		world.events.on(gusted, (event) => emitted.push(event))
		const heard = told(world, () => gust(world, { x: 12.34, z: 11 }, { radius: 3, strength: 1.2, around: 90, lasts: 0.8 }))
		expect(emitted).toEqual([{ x: 12.34, z: 11, gust: { radius: 3, strength: 1.2, around: 90, lasts: 0.8 } }])
		expect(heard[PLAYER]).toEqual([{ type: 'gust', x: 12.3, z: 11, radius: 3, strength: 1.2, around: 90, lasts: 0.8 }])
		// the other side sees nothing there
		expect(heard[ENEMY]).toEqual([])
		// a ring (no way of its own) on the other side's ground: theirs alone
		const ring = told(world, () => gust(world, { x: 52, z: 53 }, { radius: 4, strength: 1 }))
		expect(ring[PLAYER]).toEqual([])
		expect(ring[ENEMY]).toEqual([{ type: 'gust', x: 52, z: 53, radius: 4, strength: 1 }])
	})

	it('is told where the team sees its edge though not its middle; an observer is told of every one', async () => {
		const world = await sides()
		// its middle out of sight (the soldier sees 8 around), its edge in it
		expect(world.fog.isVisible(1, 10, 25)).toBe(false)
		expect(world.fog.isVisible(1, 10, 15)).toBe(true)
		expect(told(world, () => gust(world, { x: 10, z: 25 }, { radius: 10, strength: 1 }))[PLAYER]).toHaveLength(1)
		expect(told(world, () => gust(world, { x: 10, z: 25 }, { radius: 3, strength: 1 }))[PLAYER]).toEqual([])
		// an observer sees all of it
		const watched = told(world, () => gust(world, { x: 32, z: 32 }, { radius: 2, strength: 1 }), true)
		expect(watched[PLAYER]).toHaveLength(1)
		expect(watched[ENEMY]).toHaveLength(1)
	})

	it('refuses what is no gust', async () => {
		const world = await sides()
		expect(() => gust(world, { x: 1, z: 1 }, { radius: 0, strength: 1 })).toThrow(/radius/)
		expect(() => gust(world, { x: 1, z: 1 }, { radius: 2, strength: -1 })).toThrow(/strength/)
		expect(() => gust(world, { x: 1, z: 1 }, { radius: 2, strength: 1, lasts: 0 })).toThrow(/lasts/)
		expect(() => gust(world, { x: 1, z: 1 }, { radius: 2, strength: 1, around: Number.NaN })).toThrow(/around/)
		expect(() => gust(world, { x: Number.NaN, z: 1 }, { radius: 2, strength: 1 })).toThrow(/place/)
	})

	it('changes nothing of the world: a game blown on every tick plays out as one never blown on', async () => {
		const play = async (blowing: boolean) => {
			const world = await sides()
			const session = new LocalSession(world, PLAYER)
			for (let tick = 0; tick < 90; tick++) {
				if (blowing) gust(world, { x: 10 + (tick % 7), z: 10 }, { radius: 2 + (tick % 3), strength: 1, ...(tick % 2 && { around: tick * 10 }) })
				world.step()
				session.update(world.dt)
			}
			session.dispose()
			return worldHash(world)
		}
		expect(await play(true)).toBe(await play(false))
	})
})
