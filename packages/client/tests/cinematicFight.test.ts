/**
 * A fight with a fixed outcome (CN4), on a real world of the engine's with its director, seen by a `LocalSession`'s
 * snapshots: both are held harmless while it lasts, the target flashes on each blow of the attacker's clip (`hit` mark,
 * fired by the test as a model's animator would), and it ends in a kill on the first blow from the seconds less the
 * swing, the target running away, or a draw.
 */
import { directorInvulnerable, type EntityState, type Rules, LocalSession, directorPack, type World } from '@v12-engine/engine'
import { testWorld } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'
import { Cut, cutWorldOf, readCinematic } from '@v12-engine/client'
import { nullCinematicStage, type Stage } from '#client/client/cinematic'

const rider = {
	id: 'rider',
	name: 'Rider',
	kind: 'unit' as const,
	radius: 0.5,
	stats: { health: 60, moveSpeed: 6, attackDamage: 30, attackRange: 1.5, attackSpeed: 2 },
	sight: 9,
	attacks: [{ damagePoint: 0.1, acquisitionRange: 0 }]
}
const game = { id: 'film', name: 'Film', units: [rider], packs: [directorPack()] } as unknown as Rules

const FRAME = 1 / 30

/** A real world seen as a screen sees it: the cut's commands go through the session, a frame is a tick */
async function filmed(cinematic = 'scene') {
	// (the staging of a fight is loaded as the first is staged: here it is in hand already)
	await import('#client/client/cinematics/unitFight')
	const world: World = await testWorld(game, { size: 96 })
	const session = new LocalSession(world, 1)
	let entities = new Map<number, EntityState>()
	let tick = 0
	const see = () => {
		const snapshot = session.snapshot()
		tick = snapshot.tick
		entities = new Map(snapshot.entities.map((each) => [each.id, each]))
	}
	see()
	const clips: string[] = []
	const onEnds: (() => void)[] = []
	const flashes: number[] = []
	const listeners = new Map<number, Set<(mark: string, clip: string) => void>>()
	const stage = {
		...nullCinematicStage(),
		camera: { pose: () => ({ x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 }), setPose: () => {}, shake: () => {} },
		where: (id: number) => {
			const state = entities.get(id)
			return state && { x: state.x, z: state.z }
		},
		named: (name: string) => [...entities.values()].find((each) => each.name === name)?.id,
		playClip: (_id: number, clip: string, options?: { onEnd?: () => void }) => {
			clips.push(clip)
			if (options?.onEnd) onEnds.push(options.onEnd)
			return true
		},
		flash: (id: number) => void flashes.push(id),
		swing: () => 1,
		marks: (id: number, listener: (mark: string, clip: string) => void) => {
			const set = listeners.get(id) ?? new Set()
			listeners.set(id, set.add(listener))
			return () => set.delete(listener)
		},
		send: (command: never) => void session.send(command),
		directs: () => true,
		direct: (command: Record<string, unknown>) => void session.send({ type: 'director', ...command } as never),
		world: cutWorldOf({ entity: (id) => entities.get(id), tick: () => tick, tickRate: world.tickRate, fog: () => session.fog() })
	} as unknown as Stage
	const cut = new Cut(stage)
	cut.id = cinematic
	session.send({ type: 'cinematicPlaying', cinematic, playing: true } as never)
	const frames = async (seconds: number) => {
		for (let t = 0; t < seconds - 1e-9; t += FRAME) {
			world.step()
			see()
			cut.frame(FRAME)
			for (let i = 0; i < 4; i++) await Promise.resolve()
		}
	}
	const unit = (name: string, owner: number, x: number, z: number) => world.spawn('rider', owner, { x, z }, { name })
	// a tick, for what was just put down to be in sight, and the screen told
	const settled = () => {
		world.step()
		see()
	}
	/** The blow of a unit's swing, as its clip reaches the mark */
	const blow = (id: number) => {
		for (const each of [...(listeners.get(id) ?? [])]) each('hit', 'attack')
	}
	return { world, session, cut, frames, unit, see: settled, clips, onEnds, stage, flashes, blow }
}

const units = (items: unknown[]) => ({ id: 'units', kind: 'units', items })
const duel = (outcome: string, extra: Record<string, unknown> = {}) =>
	readCinematic({
		id: 'scene',
		lanes: [units([{ at: 0, unit: 'a', fight: { target: 'b', outcome, seconds: 3 }, ...extra }])],
		length: 8
	})

describe('a fight with a fixed outcome', () => {
	it('holds both harmless, flashes the target on each blow, and kills it on the first blow from the seconds less the swing', async () => {
		const { cut, frames, unit, see, world, flashes, blow } = await filmed()
		const a = unit('a', 1, 10, 10)
		const b = unit('b', 2, 11, 10)
		see()
		void cut.play(duel('kill'))
		await frames(0.5)
		expect(a.has(directorInvulnerable)).toBe(true)
		expect(b.has(directorInvulnerable)).toBe(true)
		// the real fight is on, the rules' blows turned away
		await frames(1)
		blow(a.id)
		expect(flashes).toEqual([b.id])
		expect(b.health).toBe(60)
		expect(b.alive).toBe(true)
		// 1.5 s in: a blow before 3 - 1 = 2 s kills nothing
		blow(a.id)
		await frames(0.3)
		expect(flashes).toEqual([b.id, b.id])
		expect(b.alive).toBe(true)
		// past it, the next blow is the one
		await frames(0.5)
		blow(a.id)
		await frames(0.2)
		expect(flashes.length).toBe(3)
		expect(b.alive).toBe(false)
		// the attacker is let go of
		await frames(0.5)
		expect(a.has(directorInvulnerable)).toBe(false)
		world.dispose()
	})

	it('kills on the seconds where the stage knows no marks', async () => {
		const { cut, frames, unit, see, world, stage } = await filmed()
		const a = unit('a', 1, 10, 10)
		const b = unit('b', 2, 11, 10)
		see()
		stage.marks = undefined
		stage.swing = undefined
		void cut.play(duel('kill'))
		await frames(2.5)
		expect(b.alive).toBe(true)
		await frames(1)
		expect(b.alive).toBe(false)
		expect(a.alive).toBe(true)
		world.dispose()
	})

	it('takes the seconds for the blow where the model has no hit mark, the target flashing as it falls', async () => {
		const { cut, frames, unit, see, world, stage, flashes } = await filmed()
		const a = unit('a', 1, 10, 10)
		const b = unit('b', 2, 11, 10)
		see()
		stage.swing = () => undefined
		void cut.play(duel('kill'))
		await frames(2.5)
		expect(b.alive).toBe(true)
		expect(flashes).toEqual([])
		await frames(1)
		expect(b.alive).toBe(false)
		expect(flashes).toEqual([b.id])
		expect(a.alive).toBe(true)
		world.dispose()
	})

	it('kills in the end when no blow comes: at the seconds as an item, after the swing and two more as a step', async () => {
		const { cut, frames, unit, see, world } = await filmed()
		unit('a', 1, 10, 10)
		const b = unit('b', 2, 11, 10)
		const c = unit('c', 2, 20, 20)
		unit('d', 1, 20, 21)
		see()
		// no blow is ever fired: the item is over at 3, and the outcome holds when it is let go of
		void cut.play(duel('kill'))
		await frames(2.5)
		expect(b.alive).toBe(true)
		await frames(1)
		expect(b.alive).toBe(false)
		// a step waits for a blow: 3 + swing 1 + 2
		void cut.play(
			readCinematic({
				id: 'scene',
				lanes: [{ id: 'u', kind: 'units', items: [{ at: 0, unit: 'd', steps: [{ fight: { target: 'c', outcome: 'kill', seconds: 3 } }] }] }]
			})
		)
		await frames(5.5)
		expect(c.alive).toBe(true)
		await frames(1)
		expect(c.alive).toBe(false)
		world.dispose()
	})

	it('has the target run away at the seconds, the attacker stand down, both let go of', async () => {
		const { cut, frames, unit, see, world, blow } = await filmed()
		const a = unit('a', 1, 10, 10)
		const b = unit('b', 2, 12, 10)
		see()
		void cut.play(duel('flee'))
		await frames(1)
		blow(a.id)
		expect(b.health).toBe(60)
		await frames(2.5)
		expect(b.pos.x).toBeGreaterThan(14)
		await frames(3)
		expect(b.pos.x).toBeGreaterThan(20)
		expect(b.alive).toBe(true)
		expect(a.alive).toBe(true)
		expect(a.has(directorInvulnerable)).toBe(false)
		world.dispose()
	})

	it('has both fight each other to a draw, each flashing on the other’s blow, and neither hurt', async () => {
		const { cut, frames, unit, see, world, flashes, blow } = await filmed()
		const a = unit('a', 1, 10, 10)
		const b = unit('b', 2, 11, 10)
		see()
		void cut.play(duel('draw'))
		await frames(1.5)
		blow(a.id)
		blow(b.id)
		expect(flashes).toEqual([b.id, a.id])
		expect(a.health).toBe(60)
		expect(b.health).toBe(60)
		await frames(3)
		expect(a.alive && b.alive).toBe(true)
		expect(a.has(directorInvulnerable) || b.has(directorInvulnerable)).toBe(false)
		world.dispose()
	})

	it('as a step is over once the outcome has come about, not at the seconds', async () => {
		const { cut, frames, unit, see, world, clips, blow } = await filmed()
		const a = unit('a', 1, 10, 10)
		const b = unit('b', 2, 11, 10)
		see()
		const def = readCinematic({
			id: 'scene',
			lanes: [units([{ at: 0, unit: 'a', steps: [{ fight: { target: 'b', outcome: 'kill', seconds: 3 } }, { clip: 'cheer', for: 0.2 }] }])]
		})
		let over = false
		void cut.play(def).then(() => (over = true))
		await frames(3.5)
		// the seconds are up, no blow has come: the step stands
		expect(b.alive).toBe(true)
		expect(clips).toEqual([])
		blow(a.id)
		await frames(1)
		expect(b.alive).toBe(false)
		expect(clips).toEqual(['cheer'])
		await frames(1)
		expect(over).toBe(true)
		world.dispose()
	})

	it('is left out, said in the log, where the game has no director', async () => {
		const { cut, frames, unit, see, world } = await filmed()
		unit('a', 1, 10, 10)
		const b = unit('b', 2, 11, 10)
		see()
		cut.stage.directs = () => false
		void cut.play(duel('kill'))
		await frames(5)
		expect(b.alive).toBe(true)
		expect(b.has(directorInvulnerable)).toBe(false)
		world.dispose()
	})

	it('reads a fight and refuses what cannot be one', () => {
		const item = (extra: Record<string, unknown>) => readCinematic({ id: 's', lanes: [units([{ at: 0, unit: 'a', ...extra }])] })
		const read = item({ fight: { target: 'b', outcome: 'draw', seconds: 2, flash: [1, 1, 1] } }).lanes[0].items[0] as unknown as { fight: unknown }
		expect(read.fight).toEqual({ target: 'b', outcome: 'draw', seconds: 2, flash: [1, 1, 1] })
		expect(() => item({ fight: { target: 'b', outcome: 'win', seconds: 2 } })).toThrow(/outcome/)
		expect(() => item({ fight: { outcome: 'kill', seconds: 2 } })).toThrow(/target/)
		expect(() => item({ fight: { target: 'b', outcome: 'kill', seconds: -1 } })).toThrow(/seconds/)
		expect(() => item({ fight: { target: 'b', outcome: 'kill', seconds: 2 }, order: 'attack' })).toThrow(/fights/)
		expect(() => item({ steps: [{ fight: { target: 'b', outcome: 'kill', seconds: 2 }, order: 'move' }] })).toThrow(/fights/)
		expect(() => item({ steps: [{ unit: 'a' }], fight: { target: 'b', outcome: 'kill', seconds: 2 } })).toThrow(/steps/)
	})
})
