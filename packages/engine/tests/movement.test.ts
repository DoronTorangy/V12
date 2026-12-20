/**
 * A unit sent past standing allies keeps its speed: it goes round them where that is not much longer, and where it
 * cannot, those who can step aside do so before it reaches them (`RuleSettings.movement.lookAhead`, `goesAround`, `makesWay`, the
 * `detour` and `makeWay` hooks)
 */
import { describe, expect, it } from 'vitest'
import { defineHook, type Entity, type Rules, type UnitTypeDef, type Vec2, type World, moving } from '@v12-engine/engine'
import { order, run, testWorld } from '@v12-engine/engine/testing'
import { hypot } from '#engine/exactMath'

const footman: UnitTypeDef = { id: 'footman', name: 'Footman', kind: 'unit', radius: 0.45, stats: { health: 480, moveSpeed: 4.05 }, sight: 10 }
const keep: UnitTypeDef = { id: 'keep', name: 'Keep', kind: 'building', radius: 2, footprint: { w: 4, d: 4 }, stats: { health: 1000 }, sight: 1 }
const game: Rules = { id: 'walk', name: 'Walk', units: [footman, keep] }

const FROM = { x: 12, z: 24 }
const TO = { x: 36, z: 24 }
const KNOT = { x: 24, z: 24 }

/** Four footmen standing close together around a point, as a group that arrived stands */
function knot(world: World, at: Vec2, gap = 1.1): Entity[] {
	return [
		world.spawn('footman', 1, { x: at.x - gap / 2, z: at.z - gap / 2 }),
		world.spawn('footman', 1, { x: at.x + gap / 2, z: at.z - gap / 2 }),
		world.spawn('footman', 1, { x: at.x - gap / 2, z: at.z + gap / 2 }),
		world.spawn('footman', 1, { x: at.x + gap / 2, z: at.z + gap / 2 })
	]
}

interface Trip {
	seconds: number
	/** The slowest it went, as a part of its speed, after getting going and before slowing to arrive */
	slowest: number
	/** Closest its centre came to any of the knot's centres */
	closest: number
	/** Whether any of the knot moved, and how far the walker was from the knot's middle when the first did */
	knotMoved: boolean
	askedAt: number
	/** The least and the most z the walker went to */
	zMin: number
	zMax: number
	status: string
}

/**
 * A footman sent from west to east, past a knot in the middle, or past nothing; or, with a keep, round a keep in the
 * middle, with the knot standing against the corner of it the way round goes by
 */
async function trip(withKnot: boolean, changes: Partial<Rules> = {}, withKeep = false): Promise<Trip> {
	const world = await testWorld({ ...game, ...changes })
	if (withKeep) world.spawn('keep', 1, KNOT)
	const at = withKeep ? { x: KNOT.x - 2.8, z: KNOT.z - 2.8 } : KNOT
	const standing = withKnot ? knot(world, at, withKeep ? 0.55 : undefined) : []
	const walker = world.spawn('footman', 1, withKeep ? { x: FROM.x, z: FROM.z - 1 } : FROM)
	world.step()
	order(world, [walker], { type: 'move', point: withKeep ? { x: TO.x, z: TO.z - 1 } : TO })
	let slowest = Infinity
	let closest = Infinity
	let knotMoved = false
	let askedAt = 0
	let zMin = Infinity
	let zMax = -Infinity
	const speed = walker.get(moving)!.speed
	const seconds = run(world, 20, () => {
		zMin = Math.min(zMin, walker.pos.z)
		zMax = Math.max(zMax, walker.pos.z)
		const v = hypot(walker.velocity.x, walker.velocity.z) / speed
		if (walker.pos.x - FROM.x > 2 && TO.x - walker.pos.x > 2) slowest = Math.min(slowest, v)
		for (const other of standing) {
			closest = Math.min(closest, hypot(other.pos.x - walker.pos.x, other.pos.z - walker.pos.z))
			if (other.get(moving)!.status === 'moving' && !knotMoved) {
				knotMoved = true
				askedAt = hypot(KNOT.x - walker.pos.x, KNOT.z - walker.pos.z)
			}
		}
		return walker.get(moving)!.status !== 'moving'
	})
	const { status } = walker.get(moving)!
	world.dispose()
	return { seconds, slowest, closest, knotMoved, askedAt, zMin, zMax, status }
}

describe('a unit sent past standing allies', () => {
	it('keeps its speed, and goes round them without a word where that is not much longer', async () => {
		const clear = await trip(false)
		const past = await trip(true)
		expect(clear.status).toBe('arrived')
		expect(past.status).toBe('arrived')
		// not slowed: never under 95 of a hundred of its speed, and the way round costs it a fifth of a second
		expect(clear.slowest).toBeGreaterThan(0.99)
		expect(past.slowest).toBeGreaterThan(0.95)
		expect(past.seconds - clear.seconds).toBeLessThan(0.3)
		// round them: never touching (two radii is 0.9), and they stand as they were
		expect(past.closest).toBeGreaterThan(1.1)
		expect(past.knotMoved).toBe(false)
	})

	it('goes round a knot standing at the corner of a building its way bends at, onto the leg after', async () => {
		const clear = await trip(false, {}, true)
		const past = await trip(true, {}, true)
		expect(clear.status).toBe('arrived')
		expect(past.status).toBe('arrived')
		expect(past.slowest).toBeGreaterThan(0.9)
		expect(past.seconds - clear.seconds).toBeLessThan(0.6)
		// not into them: two radii is 0.9
		expect(past.closest).toBeGreaterThan(0.95)
		expect(past.knotMoved).toBe(false)
	})

	it('asks them to step aside before it reaches them, where the rules have it go through', async () => {
		const past = await trip(true, { settings: { movement: { goesAround: () => false } } })
		expect(past.status).toBe('arrived')
		expect(past.knotMoved).toBe(true)
		// asked while still well away: more than two units from the knot's middle (the look ahead is three)
		expect(past.askedAt).toBeGreaterThan(2)
		expect(past.slowest).toBeGreaterThan(0.9)
	})

	it('looks no further than its nose where the rules say so: asked aside only once it is held up', async () => {
		// as it was before units looked ahead: into them, and only then a word
		const past = await trip(true, { settings: { movement: { lookAhead: () => 0 } } })
		expect(past.status).toBe('arrived')
		expect(past.knotMoved).toBe(true)
		expect(past.askedAt).toBeLessThan(2)
		expect(past.slowest).toBeLessThan(0.9)
	})

	it('goes where the detour hook sends it, and asks aside where the makeWay hook says', async () => {
		const detours: number[] = []
		const asides: string[] = []
		const hooks = [
			defineHook({
				hook: 'detour',
				id: 'test.detour',
				run(_world, event) {
					detours.push(event.longer)
					// the long way round: the other side, further out
					event.point = event.point && { x: event.point.x, z: KNOT.z + (KNOT.z - event.point.z) + 1 }
				}
			}),
			defineHook({
				hook: 'makeWay',
				id: 'test.makeWay',
				run(_world, event) {
					asides.push(event.other.def.id)
					event.point = null
				}
			})
		]
		const around = await trip(true, { hooks })
		expect(around.status).toBe('arrived')
		expect(detours.length).toBeGreaterThan(0)
		expect(detours[0]).toBeGreaterThan(0)
		expect(detours[0]).toBeLessThan(1.5)
		// the engine's way round is on the knot's lesser-z side, the hook's on the other, further out
		expect(around.zMin).toBeGreaterThan(KNOT.z - 0.5)
		expect(around.zMax).toBeGreaterThan(KNOT.z + 2.5)
		expect(around.closest).toBeGreaterThan(1.5)
		expect(asides).toEqual([])

		const through = await trip(true, { hooks, settings: { movement: { goesAround: () => false } } })
		// asked, and the hook left them standing
		expect(asides.length).toBeGreaterThan(0)
		expect(through.knotMoved).toBe(false)
	})

	it('goes round the whole knot, each of it once: those against those in its way, and those against them', async () => {
		const knots: number[][] = []
		const goesAround = (_world: World, _entity: Entity, around: readonly Entity[]) => {
			knots.push(around.map((each) => each.id))
			return true
		}
		const world = await testWorld({ ...game, settings: { movement: { goesAround } } })
		// the four, and a tail of two off their far side: the second of it against the first alone
		const standing = [
			...knot(world, KNOT),
			world.spawn('footman', 1, { x: KNOT.x + 1.45, z: KNOT.z + 0.55 }),
			world.spawn('footman', 1, { x: KNOT.x + 2.4, z: KNOT.z + 0.55 })
		]
		const walker = world.spawn('footman', 1, FROM)
		world.step()
		order(world, [walker], { type: 'move', point: TO })
		run(world, 20, () => walker.get(moving)!.status !== 'moving')
		expect(walker.get(moving)!.status).toBe('arrived')
		expect(knots.length).toBeGreaterThan(0)
		for (const ids of knots) {
			expect(new Set(ids).size).toBe(ids.length)
			expect([...ids].sort((a, b) => a - b)).toEqual(standing.map((each) => each.id).sort((a, b) => a - b))
		}
		world.dispose()
	})
})

describe('a move that keeps facing a unit (`OrderParams.faces`)', () => {
	it('walks backwards from it, turned to it all the way, and turns the way it walks again once it is over', async () => {
		const world = await testWorld(game)
		const foe = world.spawn('footman', 2, { x: 24, z: 30 })
		const walker = world.spawn('footman', 1, { x: 24, z: 24 })
		world.step()
		// away from the foe, to the south: it backs off facing north, where the foe stands
		order(world, [walker], { type: 'move', point: { x: 24, z: 14 }, faces: foe.id })
		let turnedAway = 0
		run(world, 6, () => {
			const toFoe = Math.atan2(foe.pos.x - walker.pos.x, foe.pos.z - walker.pos.z)
			const off = Math.abs(Math.atan2(Math.sin(walker.facing - toFoe), Math.cos(walker.facing - toFoe)))
			if (walker.get(moving)!.status === 'moving' && off > 0.3) turnedAway++
			return walker.get(moving)!.status !== 'moving'
		})
		expect(walker.pos.z).toBeLessThan(16)
		expect(turnedAway).toBe(0)
		// (its order ends the tick after it arrives)
		run(world, 0.2)
		expect(walker.get(moving)!.faces).toBeUndefined()
		// a plain move after it: turned the way it goes
		order(world, [walker], { type: 'move', point: { x: 34, z: 14 } })
		run(world, 1)
		expect(Math.sin(walker.facing)).toBeGreaterThan(0.9)
	})
})
