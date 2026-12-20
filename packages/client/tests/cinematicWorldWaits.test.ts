/**
 * Waits tied to the world (CN2), through what any session gives (`cutWorldOf`): a real world of the engine's, its
 * orders and its director, seen by a `LocalSession`'s snapshots. A unit arrives only once its order has shown and is
 * over; it is dead once gone from sight, and not when it only walked into the fog; two are in range; a sequence does
 * "two units walk, attack, the enemy dies" as one item, each step starting as the last ends.
 */
import { type EntityState, type Rules, LocalSession, directorPack, type World } from '@v12-engine/engine'
import { testWorld } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'
import { Cut, cutWorldOf, readCinematic, type UnitDoing } from '@v12-engine/client'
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
	return { world, session, cut, frames, unit, see: settled, clips, onEnds, stage }
}

const wait = (until: unknown, extra: Record<string, unknown> = {}) => ({
	id: 'control',
	kind: 'control',
	items: [{ at: 0, wait: 'until', until, ...extra }]
})
const order = (unit: string, kind: string, to: unknown, at = 0) => ({ at, unit, order: kind, to })
const units = (items: unknown[]) => ({ id: 'units', kind: 'units', items })

describe('a wait on the world', () => {
	it('has a unit arrived once its order has shown and is over, not while the order is yet to land', async () => {
		const { cut, frames, unit, see, world } = await filmed()
		const hero = unit('hero', 1, 10, 10)
		see()
		let over = false
		void cut
			.play(readCinematic({ id: 'scene', lanes: [units([order('hero', 'move', { x: 30, z: 10 })]), wait({ arrived: 'hero' })], length: 0.1 }))
			.then(() => (over = true))
		cut.frame(0)
		// the unit stands idle yet, the order not landed: it has not arrived
		await frames(FRAME)
		expect(over).toBe(false)
		await frames(1)
		expect(hero.pos.x).toBeGreaterThan(11)
		expect(over).toBe(false)
		await frames(5)
		expect(over).toBe(true)
		expect(hero.pos.x).toBeGreaterThan(29)
		world.dispose()
	})

	it('takes an order the rules refused as over after a second of the world, not at once and not never', async () => {
		const { cut, frames, unit, see, world } = await filmed()
		unit('hero', 2, 10, 10)
		unit('friend', 1, 10, 12)
		see()
		let over = false
		// no director's order: sent as the player's, whose unit it is not
		cut.stage.directs = () => false
		void cut
			.play(readCinematic({ id: 'scene', lanes: [units([order('hero', 'move', { x: 30, z: 10 })]), wait({ arrived: 'hero' })], length: 0.1 }))
			.then(() => (over = true))
		await frames(0.5)
		expect(over).toBe(false)
		await frames(1)
		expect(over).toBe(true)
		world.dispose()
	})

	it('has a unit dead once gone from sight, one in the fog not, and one on its way down not before it was there', async () => {
		const { cut, frames, unit, see, world } = await filmed()
		const foe = unit('foe', 2, 10, 10)
		unit('friend', 1, 10, 12)
		see()
		const hooks: string[] = []
		cut.on('foe:dead', () => void hooks.push('foe'))
		cut.on('new:dead', () => void hooks.push('new'))
		void cut.play(
			readCinematic({
				id: 'scene',
				lanes: [
					units([{ at: 0, unit: 'new', spawn: 'rider', owner: 1, place: { x: 14, z: 14 } }]),
					{
						id: 'control',
						kind: 'control',
						items: [
							{ at: 0, wait: 'until', until: { dead: 'foe' }, parallel: true, hook: 'foe:dead' },
							{ at: 0, wait: 'until', until: { dead: 'new' }, parallel: true, hook: 'new:dead' }
						]
					}
				],
				length: 30
			})
		)
		await frames(1.5)
		expect(hooks).toEqual([])
		world.kill(foe)
		await frames(0.2)
		expect(hooks).toEqual(['foe'])
		world.dispose()
	})

	it('holds nothing where the unit walked into the fog: not dead, until its spot is seen with it gone', async () => {
		const { unit, see, world, stage } = await filmed()
		unit('foe', 2, 10, 10)
		unit('friend', 1, 10, 12)
		see()
		let gone = false
		let sees = false
		const look = new Cut({
			...stage,
			world: { unit: () => (gone ? undefined : { x: 10, z: 10, busy: false }), seconds: () => 0, sees: () => sees }
		} as Stage)
		expect(look.watch.dead('foe')).toBe(false)
		gone = true
		expect(look.watch.dead('foe')).toBe(false)
		sees = true
		expect(look.watch.dead('foe')).toBe(true)
		world.dispose()
	})

	it('has two in range, through any, all and not, and a stage with no world holds', async () => {
		const { cut, frames, unit, see, world } = await filmed()
		unit('a', 1, 10, 10)
		unit('b', 2, 40, 10)
		see()
		let over = false
		void cut
			.play(
				readCinematic({
					id: 'scene',
					lanes: [units([order('a', 'move', { x: 38, z: 10 })]), wait({ all: [{ inRange: ['a', 'b', 6] }, { not: { dead: 'b' } }] })],
					length: 0.1
				})
			)
			.then(() => (over = true))
		await frames(2)
		expect(over).toBe(false)
		await frames(4)
		expect(over).toBe(true)
		const distance = Math.abs(world.named('a')!.pos.x - world.named('b')!.pos.x)
		expect(distance).toBeLessThanOrEqual(6.5)
		world.dispose()

		const warned: string[] = []
		const bare = new Cut({ ...nullCinematicStage(), named: () => 1, where: () => undefined, camera: {}, playClip: () => false } as unknown as Stage)
		bare.log.warn = ((_: string, text: string) => void warned.push(text)) as never
		expect(bare.watch.arrived('x') && bare.watch.dead('x') && bare.watch.inRange('x', 'y', 1)).toBe(true)
		expect(warned).toHaveLength(1)
	})

	it('reads the world’s words, and refuses what cannot be one', () => {
		const lanes = (until: unknown) => [{ id: 'control', kind: 'control', items: [{ at: 0, wait: 'until', until }] }]
		expect(() => readCinematic({ id: 'a', lanes: lanes({ any: [{ arrived: 'a' }, { inRange: ['a', 'b', 3] }] }) })).not.toThrow()
		expect(() => readCinematic({ id: 'a', lanes: lanes({ inRange: 'a' }) })).toThrow(/inRange is \[a, b, cells\]/)
		expect(() => readCinematic({ id: 'a', lanes: lanes({ not: { inRange: ['a', 'b', 'near'] } }) })).toThrow(/until\.not\.inRange/)
		expect(() => readCinematic({ id: 'a', lanes: lanes({ arrived: 3 }) })).toThrow(/arrived is a unit/)
	})
})

describe('a sequence', () => {
	/** The steps of the row's own words: two units walk, attack, the enemy dies */
	const fight = {
		at: 0,
		unit: 'a',
		steps: [
			{
				together: [
					{ unit: 'a', order: 'move', to: { x: 36, z: 10 } },
					{ unit: 'b', order: 'move', to: { x: 36, z: 14 } }
				]
			},
			{ clip: 'attack' },
			{ order: 'attack', to: 'foe' },
			{ unit: 'b', for: 0.5, flash: [1, 1, 1] },
			{ unit: 'b', kill: true }
		]
	}

	it('walks two units, attacks and kills as one item, each step starting as the last ends', async () => {
		const { cut, frames, unit, see, world, clips, onEnds } = await filmed()
		const a = unit('a', 1, 10, 10)
		const b = unit('b', 1, 10, 14)
		const foe = unit('foe', 2, 40, 12)
		see()
		const def = readCinematic({ id: 'scene', lanes: [units([fight])] })
		let over = false
		void cut.play(def).then(() => (over = true))
		await frames(1)
		// walking, together; nothing after that begun
		expect(a.pos.x).toBeGreaterThan(11)
		expect(b.pos.x).toBeGreaterThan(11)
		expect(clips).toEqual([])
		await frames(5)
		expect(a.pos.x).toBeGreaterThan(35)
		expect(b.pos.x).toBeGreaterThan(35)
		// the clip, and nothing after it until it ends
		expect(clips).toEqual(['attack'])
		expect(foe.health).toBe(60)
		await frames(0.5)
		expect(foe.health).toBe(60)
		onEnds.shift()!()
		// the attack order: over only as the foe is dead (60 at 30 a blow)
		await frames(0.2)
		expect(foe.alive).toBe(true)
		expect(b.alive).toBe(true)
		await frames(4)
		expect(foe.alive).toBe(false)
		// the flash's half a second, then the kill the last step gave, then over
		await frames(2)
		expect(b.alive).toBe(false)
		expect(over).toBe(true)
		world.dispose()
	})

	it('stands the clock on its end until its last step ends; with a `for` the clock goes on and the rest is let go of', async () => {
		const { cut, frames, unit, see, world } = await filmed()
		const a = unit('a', 1, 10, 10)
		see()
		const steps = [{ order: 'move', to: { x: 30, z: 10 } }, { for: 2 }, { kill: true }]
		void cut.play(readCinematic({ id: 'scene', lanes: [units([{ at: 0, unit: 'a', steps }])] })).catch(() => {})
		await frames(4)
		// (what its steps say they last: 2, and the cinematic as long)
		expect(cut.clock.time).toBeCloseTo(2, 0)
		expect(cut.clock.time).toBeLessThanOrEqual(2.05)
		await frames(8)
		expect(a.alive).toBe(false)
		world.dispose()

		const second = await filmed()
		const c = second.unit('c', 1, 10, 10)
		second.see()
		void second.cut
			.play(readCinematic({ id: 'scene', lanes: [units([{ at: 0, for: 1, unit: 'c', steps: [{ for: 3 }, { kill: true }] }])] }))
			.catch(() => {})
		await second.frames(5)
		expect(second.cut.clock.time).toBeGreaterThan(0.9)
		expect(c.alive).toBe(true)
		second.world.dispose()
	})

	it('goes on while a wait stands the clock on what it brings about', async () => {
		const { cut, frames, unit, see, world } = await filmed()
		const a = unit('a', 1, 10, 10)
		see()
		let over = false
		void cut
			.play(
				readCinematic({
					id: 'scene',
					lanes: [units([{ at: 0, unit: 'a', holds: false, steps: [{ for: 1 }, { kill: true }] }]), wait({ dead: 'a' })],
					length: 0.2
				})
			)
			.then(() => (over = true))
		await frames(2)
		expect(a.alive).toBe(false)
		expect(over).toBe(true)
		world.dispose()
	})

	it('seeked into, counts off the steps that say how long they last and sends no order again', async () => {
		const { cut, frames, unit, see, world, stage, clips } = await filmed()
		const a = unit('a', 1, 10, 10)
		see()
		const sent: unknown[] = []
		const { direct } = stage
		stage.direct = (command) => {
			sent.push(command.action)
			direct?.(command)
		}
		const steps: UnitDoing[] = [{ flash: [1, 1, 1], for: 2 } as never, { clip: 'cheer', for: 2 } as never, { kill: true }]
		void cut.play(readCinematic({ id: 'scene', lanes: [units([{ at: 0, for: 10, unit: 'a', steps }])] }), { at: 3 }).catch(() => {})
		await frames(0.5)
		// a second into the clip's step, the first gone by
		expect(clips).toEqual(['cheer'])
		expect(a.alive).toBe(true)
		await frames(1)
		// the kill is the moment it now comes to, not a replay of one before
		expect(sent).toContain('kill')
		world.dispose()
	})

	it('in code: `cut.sequence` is the same, and is a step of the cut', async () => {
		const { cut, frames, unit, see, world } = await filmed()
		const a = unit('a', 1, 10, 10)
		see()
		let over = false
		void cut.sequence([{ order: 'move', to: { x: 15, z: 10 } }, { for: 0.2 }], 'a').then(() => (over = true))
		await frames(0.5)
		expect(over).toBe(false)
		await frames(2)
		expect(a.pos.x).toBeGreaterThan(14)
		expect(over).toBe(true)
		world.dispose()
	})

	it('refuses an item that both has steps and does something, and reads its steps', () => {
		const read = (item: unknown) => readCinematic({ id: 'a', lanes: [units([item])] })
		expect(() => read({ at: 0, unit: 'a', order: 'move', steps: [] })).toThrow(/has steps: its order goes in one of them/)
		expect(() => read({ at: 0, unit: 'a', steps: 'walk' })).toThrow(/steps is a list/)
		expect(() => read({ at: 0, unit: 'a', steps: [{ together: [{ flash: 'red' }] }] })).toThrow(/steps\[0\]\.together\[0\]\.flash/)
	})
})
