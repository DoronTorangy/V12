/**
 * A replay of melee's dev sandbox against the computer (rts-features F9, determinism D4): five minutes recorded as
 * commands come out the same played again. What a replay is and does is the engine's (`packages/engine/tests/replay`)
 */
import { describe, expect, it, vi } from 'vitest'
import { type CommandReplay, type FramesReplay, recordGame, runReplay, saveWorld } from '@v12-engine/engine'
import { worldHash } from '@v12-engine/engine/testing'
import { melee } from '#example/games/melee/index'
import { sandboxWorld } from '#example/scenes/sandboxWorld'
import { PLAYER } from './helpers'

describe('a replay of the dev sandbox against the computer, five minutes of it', () => {
	it('comes out the same to its last tick, saved halfway, and is a small part of what the frames are', async () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance', 'Date'] })
		try {
			const { world, base, enemy } = await sandboxWorld()
			// the computer plays the other side, remembered with the world: the replay plays it again
			world.computers.seat(enemy!, { enemyBases: [base], settings: { army: { firstAttack: 300, waveSize: 6 } } })
			const commands = recordGame(world, { player: PLAYER })
			const frames = recordGame(world, { player: PLAYER, kind: 'frames' })
			const heroes = () => [...world.entities.values()].filter((entity) => entity.alive && entity.def.hero && entity.owner === PLAYER)
			for (let tick = 1; tick <= 5 * 60 * world.tickRate; tick++) {
				// the player sends their heroes about now and then, between ticks as a page does
				if (tick % 450 === 0) {
					const point = tick % 900 === 0 ? { x: 30, z: 30 } : { x: 90, z: 90 }
					const ids = heroes().map((hero) => hero.id)
					if (ids.length) world.issue({ type: 'order', player: PLAYER, entities: ids, order: { type: 'attackMove', point } })
				}
				// and saves halfway, which puts the crowd back as a load would: the replay does it there too
				if (tick === 4500) saveWorld(world)
				world.step()
				await vi.advanceTimersByTimeAsync(1000 / world.tickRate)
			}
			const replay = JSON.parse(JSON.stringify(commands.stop())) as CommandReplay
			const watched = JSON.parse(JSON.stringify(frames.stop())) as FramesReplay
			// taken before tick 4500 ran: at 4499 (and no checkpoints, which a recorder asks for: a save each is a megabyte here)
			expect(replay.saves).toEqual([replay.from + 4499])
			expect(replay.checkpoints).toBeUndefined()
			expect(replay.commands.length).toBeGreaterThan(5)
			const hash = worldHash(world)
			const { world: again, apart } = await runReplay(replay, { rules: melee })
			expect(apart).toBeNull()
			expect(worldHash(again)).toBe(hash)
			// a replay of commands is its start (a save, most of it) and then a little; frames are a first frame, as big,
			// and then what changed every send: their sizes past the start are what five minutes cost each
			const { start, ...played } = replay
			const sizes = {
				commands: JSON.stringify(replay).length,
				frames: JSON.stringify(watched).length,
				start: JSON.stringify(start).length,
				commandsPlayed: JSON.stringify(played).length,
				framesPlayed: JSON.stringify(watched.frames.slice(1)).length
			}
			process.stdout.write(
				`REPLAY SIZES, the dev sandbox, five minutes: commands ${sizes.commands} characters (${sizes.commandsPlayed} past the start), frames ${sizes.frames} (${sizes.framesPlayed} past the first)\n`
			)
			expect(sizes.commands).toBeLessThan(sizes.frames / 2)
			expect(sizes.commandsPlayed).toBeLessThan(sizes.framesPlayed / 100)
			again.dispose()
			world.dispose()
		} finally {
			vi.useRealTimers()
		}
	}, 600_000)
})
