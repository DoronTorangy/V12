/**
 * Units ordered to a point together take a formation (`FormationDef`): the engine's rows, circle, square and none, or
 * a game's own, as the order or the rules say, and as the `formation` hook leaves them
 */
import { describe, expect, it } from 'vitest'
import {
	circleFormation,
	defineHook,
	type Entity,
	type FormationDef,
	formationPoints,
	formationPreview,
	type Rules,
	noneFormation,
	rowsFormation,
	squareFormation,
	type UnitTypeDef,
	type Vec2,
	type World,
	moving
} from '@v12-engine/engine'
import { order, testWorld } from '@v12-engine/engine/testing'
import { hypot } from '#engine/exactMath'
import { LocalSession } from '#engine/session/local'

const footman: UnitTypeDef = { id: 'footman', name: 'Footman', kind: 'unit', radius: 0.45, stats: { health: 480, moveSpeed: 4.05 }, sight: 10 }
const game: Rules = { id: 'walk', name: 'Walk', units: [footman] }

/** A group of footmen in a block, and the points a formation gives them towards the east */
async function laidOut(
	count: number,
	formation?: string,
	changes: Partial<Rules> = {}
): Promise<{ world: World; units: Entity[]; points: Map<number, Vec2> }> {
	const world = await testWorld({ ...game, ...changes })
	const units: Entity[] = []
	const side = Math.ceil(Math.sqrt(count))
	for (let i = 0; i < count; i++) units.push(world.spawn('footman', 1, { x: 10 + (i % side) * 1.3, z: 20 + Math.floor(i / side) * 1.3 }))
	world.step()
	order(world, units, { type: 'move', point: { x: 36, z: 24 }, formation })
	world.step()
	const points = new Map<number, Vec2>()
	for (const unit of units) points.set(unit.id, { ...unit.get(moving)!.goal })
	return { world, units, points }
}

const SPACING = 0.45 * 2 + 0.35

/** A point as the formation has it: `x` to the right of the target, `z` forward, the way from the group to the target */
function local(units: Entity[], target: Vec2, point: Vec2): Vec2 {
	let cx = 0
	let cz = 0
	for (const unit of units) {
		cx += unit.pos.x
		cz += unit.pos.z
	}
	cx /= units.length
	cz /= units.length
	const travel = hypot(target.x - cx, target.z - cz)
	const fx = (target.x - cx) / travel
	const fz = (target.z - cz) / travel
	const dx = point.x - target.x
	const dz = point.z - target.z
	return { x: dx * fz - dz * fx, z: dx * fx + dz * fz }
}
const TARGET = { x: 36, z: 24 }

describe('formations', () => {
	it('rows is the usual: a tight group keeps its shape', async () => {
		const { world, units, points } = await laidOut(4)
		expect(world.registry.formations.all().map((f) => f.id)).toEqual(['rows', 'circle', 'square', 'none'])
		// the block of four, as it stands, around the target
		const xs = units.map((unit) => points.get(unit.id)!.x)
		expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(1.3, 1)
		world.dispose()
	})

	it('a circle: a ring around the point, the first place at the front', async () => {
		const { world, units, points } = await laidOut(8, 'circle')
		const distances = units.map((unit) => hypot(points.get(unit.id)!.x - 36, points.get(unit.id)!.z - 24))
		// all on one ring: the second out, as the first (six places) does not hold eight
		for (const d of distances) expect(d).toBeCloseTo(2 * SPACING, 4)
		// one of them at the very front
		expect(
			units.some((unit) => Math.abs(local(units, TARGET, points.get(unit.id)!).x) < 1e-3 && local(units, TARGET, points.get(unit.id)!).z > 0)
		).toBe(true)
		world.dispose()
	})

	it('a circle too big for one ring is a disc: rings within, down to the middle, each as thick', async () => {
		const { world, units, points } = await laidOut(30, 'circle')
		const rings = new Map<number, number>()
		for (const unit of units) {
			const ring = Math.round(hypot(points.get(unit.id)!.x - 36, points.get(unit.id)!.z - 24) * 100)
			rings.set(ring, (rings.get(ring) ?? 0) + 1)
		}
		// three rings and the middle, with room for 18, 12, 6 and 1 (37): the 30 shared out as that room goes, rather
		// than 18 and 12 on the outer two round a hollow
		expect([...rings].sort((a, b) => b[0] - a[0])).toEqual([
			[Math.round(3 * SPACING * 100), 14],
			[Math.round(2 * SPACING * 100), 10],
			[Math.round(SPACING * 100), 5],
			[0, 1]
		])
		// everyone has a place of their own
		const places = new Set(units.map((unit) => `${points.get(unit.id)!.x.toFixed(3)},${points.get(unit.id)!.z.toFixed(3)}`))
		expect(places.size).toBe(30)
		world.dispose()
	})

	it('a square: a block of rows as many across as deep, the short row at the back, in its middle', async () => {
		const { world, units, points } = await laidOut(8, 'square')
		const placed = units.map((unit) => local(units, TARGET, points.get(unit.id)!))
		const rows = new Map<number, number[]>()
		for (const { x, z } of placed)
			rows.set(
				Math.round(z * 1000),
				[...(rows.get(Math.round(z * 1000)) ?? []), x].sort((a, b) => a - b)
			)
		// three rows a spacing apart round the point: three, three, and the two left at the back, either side of its middle
		expect([...rows.keys()].sort((a, b) => b - a)).toEqual([Math.round(SPACING * 1000), 0, Math.round(-SPACING * 1000)])
		for (const [x, expected] of [
			[rows.get(Math.round(SPACING * 1000))!, [-SPACING, 0, SPACING]],
			[rows.get(0)!, [-SPACING, 0, SPACING]],
			[rows.get(Math.round(-SPACING * 1000))!, [-SPACING / 2, SPACING / 2]]
		])
			expect(x.map((v) => v.toFixed(3))).toEqual(expected.map((v) => v.toFixed(3)))
		world.dispose()
	})

	it('a square of 100 is ten by ten, and every square and circle even: a place each, a spacing apart, no hollow', () => {
		const square = squareFormation.shape!(100, SPACING, undefined as never)
		const xs = new Set(square.map((p) => p.x.toFixed(3)))
		const zs = new Set(square.map((p) => p.z.toFixed(3)))
		expect([xs.size, zs.size]).toEqual([10, 10])
		for (const count of [2, 7, 8, 13, 20, 37, 50, 64, 99, 100, 101, 150, 200])
			for (const formation of [squareFormation, circleFormation]) {
				const places = formation.shape!(count, SPACING, undefined as never)
				expect(places.length).toBe(count)
				let nearest = Infinity
				let far = 0
				for (const a of places) {
					let mine = Infinity
					for (const b of places) if (a !== b) mine = Math.min(mine, hypot(a.x - b.x, a.z - b.z))
					nearest = Math.min(nearest, mine)
					far = Math.max(far, mine)
				}
				// none nearer each other than a spacing, and none far from its nearest: no hollow, no lone one
				expect(nearest, `${formation.id} ${count}`).toBeGreaterThanOrEqual(SPACING - 1e-6)
				expect(far, `${formation.id} ${count}`).toBeLessThan(count > 12 ? 2.1 * SPACING : 2.6 * SPACING)
				// the middle taken, or near it, where they do not stand on one ring
				if (count > 12) expect(Math.min(...places.map((p) => hypot(p.x, p.z))), `${formation.id} ${count}`).toBeLessThan(SPACING)
			}
	})

	it('none: everyone to the point itself', async () => {
		const { world, units, points } = await laidOut(4, 'none')
		for (const unit of units) expect(points.get(unit.id)).toEqual({ x: 36, z: 24 })
		world.dispose()
	})

	it('the rules say which formation an order without one takes, and a formation nobody knows is that one', async () => {
		const circled = await laidOut(4, undefined, { settings: { movement: { formation: () => 'circle' } } })
		const distances = circled.units.map((unit) => hypot(circled.points.get(unit.id)!.x - 36, circled.points.get(unit.id)!.z - 24))
		for (const d of distances) expect(d).toBeCloseTo(distances[0], 5)
		circled.world.dispose()
		const unknown = await laidOut(4, 'wedge', { settings: { movement: { formation: () => 'none' } } })
		for (const unit of unknown.units) expect(unknown.points.get(unit.id)).toEqual({ x: 36, z: 24 })
		unknown.world.dispose()
	})

	it('a game adds a formation of its own, as a shape or as points, and the hook has the last word', async () => {
		// a column: one behind the other
		const column: FormationDef = {
			id: 'column',
			name: 'Column',
			shape: (count, spacing) => Array.from({ length: count }, (_, i) => ({ x: 0, z: -i * spacing }))
		}
		// everyone a unit north of the point
		const north: FormationDef = {
			id: 'north',
			name: 'North',
			points: (context) => new Map(context.units.map((unit) => [unit.id, { x: context.target.x, z: context.target.z - 1 }]))
		}
		const lifted = defineHook({
			hook: 'formation',
			id: 'test.lift',
			run(_world, event) {
				if (event.formation.id !== 'column') return
				for (const [id, point] of event.points) event.points.set(id, { x: point.x, z: point.z + 10 })
			}
		})
		const plain = await laidOut(4, 'column', { formations: [column, north] })
		expect(plain.world.registry.formations.all().map((f) => f.id)).toEqual(['rows', 'circle', 'square', 'none', 'column', 'north'])
		// one behind the other, back from the point
		const backs = plain.units.map((unit) => local(plain.units, TARGET, plain.points.get(unit.id)!))
		for (const back of backs) expect(Math.abs(back.x)).toBeLessThan(1e-3)
		expect(backs.map((back) => Math.round(back.z / SPACING)).sort((a, b) => a - b)).toEqual([-3, -2, -1, 0])
		plain.world.dispose()
		// and the hook moved them ten south
		const columned = await laidOut(4, 'column', { formations: [column, north], hooks: [lifted] })
		for (let i = 0; i < 4; i++) {
			expect(columned.points.get(columned.units[i].id)!.x).toBeCloseTo(plain.points.get(plain.units[i].id)!.x, 5)
			expect(columned.points.get(columned.units[i].id)!.z).toBeCloseTo(plain.points.get(plain.units[i].id)!.z + 10, 5)
		}
		columned.world.dispose()

		const northed = await laidOut(3, 'north', { formations: [column, north] })
		for (const unit of northed.units) expect(northed.points.get(unit.id)).toEqual({ x: 36, z: 23 })
		northed.world.dispose()
	})

	it('the right click carries the formation too', async () => {
		const world = await testWorld(game)
		const units = [
			world.spawn('footman', 1, { x: 10, z: 20 }),
			world.spawn('footman', 1, { x: 11, z: 20 }),
			world.spawn('footman', 1, { x: 10, z: 21 })
		]
		world.step()
		world.issue({ type: 'smart', player: 1, entities: units.map((unit) => unit.id), point: { x: 30, z: 20 }, formation: 'none' })
		world.step()
		for (const unit of units) expect(unit.get(moving)!.goal).toEqual({ x: 30, z: 20 })
		world.dispose()
	})

	it('the points of a formation can be asked for outright', async () => {
		const world = await testWorld(game)
		const units = [world.spawn('footman', 1, { x: 10, z: 20 }), world.spawn('footman', 1, { x: 11, z: 20 })]
		world.step()
		for (const formation of [rowsFormation, circleFormation, squareFormation, noneFormation]) {
			const points = formationPoints(world, units, { x: 20, z: 20 }, formation)
			expect(points.size).toBe(2)
		}
		expect(formationPoints(world, [units[0]], { x: 20, z: 20 }, circleFormation).get(units[0].id)).toEqual({ x: 20, z: 20 })
		world.dispose()
	})

	describe('turned by hand (a right-click dragged)', () => {
		const spread = (points: Map<number, Vec2>) => {
			const xs = [...points.values()].map((point) => point.x)
			const zs = [...points.values()].map((point) => point.z)
			return { x: Math.max(...xs) - Math.min(...xs), z: Math.max(...zs) - Math.min(...zs) }
		}

		it('rows stand across the way the drag points, over the way of travel', async () => {
			const world = await testWorld(game)
			const units = Array.from({ length: 6 }, (_, i) => world.spawn('footman', 1, { x: 10 + (i % 3) * 1.3, z: 20 + Math.floor(i / 3) * 1.3 }))
			world.step()
			const target = { x: 36, z: 24 }
			// dragged north (+z): the rows are across the x axis
			const north = formationPoints(world, units, target, rowsFormation, 0)
			expect(spread(north).x).toBeGreaterThan(spread(north).z)
			// dragged east (+x): the rows are across the z axis, the front towards the east
			const east = formationPoints(world, units, target, rowsFormation, Math.PI / 2)
			expect(spread(east).z).toBeGreaterThan(spread(east).x)
			// the same drag twice gives the same places
			expect([...formationPoints(world, units, target, rowsFormation, Math.PI / 2)]).toEqual([...east])
			// a tight group, west of the target, is laid out anew when turned: it keeps no shape of its own
			const kept = formationPoints(world, units, target, rowsFormation)
			expect(spread(kept).x).toBeCloseTo(2.6, 1)
			world.dispose()
		})

		it('a circle’s first place is at the front, the way the drag points', async () => {
			const world = await testWorld(game)
			const units = Array.from({ length: 5 }, (_, i) => world.spawn('footman', 1, { x: 10 + i, z: 20 }))
			world.step()
			const target = { x: 36, z: 24 }
			for (const facing of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
				const places = [...formationPoints(world, units, target, circleFormation, facing).values()]
				const front = { x: target.x + Math.sin(facing), z: target.z + Math.cos(facing) }
				const nearest = Math.min(...places.map((place) => hypot(place.x - front.x, place.z - front.z)))
				expect(nearest).toBeLessThan(0.9)
			}
			world.dispose()
		})

		it('the right click carries the facing: the units end up turned the way it was dragged, in the formation turned that way', async () => {
			const world = await testWorld(game)
			const units = Array.from({ length: 4 }, (_, i) => world.spawn('footman', 1, { x: 10 + i, z: 20 }))
			world.step()
			world.issue({ type: 'smart', player: 1, entities: units.map((unit) => unit.id), point: { x: 30, z: 20 }, facing: Math.PI / 2 })
			world.step()
			const goals = new Map(units.map((unit) => [unit.id, unit.get(moving)!.goal] as const))
			for (const unit of units) expect(unit.orders[0].init.facing).toBeCloseTo(Math.PI / 2, 5)
			// facing east, the rows are across z
			expect(spread(goals).z).toBeGreaterThan(0.5)
			// an order on a unit (follow) ignores the facing: it is not a place to stand
			const enemy = world.spawn('footman', 1, { x: 14, z: 22 })
			world.step()
			world.issue({ type: 'smart', player: 1, entities: [units[0].id], point: enemy.pos, target: enemy.id, facing: 1 })
			world.step()
			expect(units[0].orders[0].init).toMatchObject({ target: enemy.id })
			expect(units[0].orders[0].init.facing).not.toBe(1)
			world.dispose()
		})
	})

	it('a preview from what the screen knows gives the places the order will (hooks aside), for a session too', async () => {
		const world = await testWorld(game)
		const units = Array.from({ length: 7 }, (_, i) => world.spawn('footman', 1, { x: 10 + (i % 3) * 1.3, z: 20 + Math.floor(i / 3) * 1.3 }))
		world.step()
		const target = { x: 36, z: 24 }
		const known = units.map((unit) => ({ id: unit.id, pos: unit.pos, radius: unit.def.radius }))
		const session = new LocalSession(world, 1)
		for (const formation of [rowsFormation, circleFormation, squareFormation, noneFormation]) {
			for (const facing of [undefined, 1.2]) {
				const real = formationPoints(world, units, target, formation, facing)
				expect([...formationPreview(world.registry, known, target, world, formation.id, facing)]).toEqual([...real])
				expect([...session.formationPlaces!(known, target, facing, formation.id)]).toEqual([...real])
			}
		}
		// one unit goes to the point itself; none gives none; a formation nobody knows is rows
		expect(formationPreview(world.registry, known.slice(0, 1), target, world, 'circle').get(units[0].id)).toEqual(target)
		expect(formationPreview(world.registry, [], target, world, 'rows').size).toBe(0)
		expect(formationPreview(world.registry, known, target, world, 'nobody-knows')).toEqual(formationPoints(world, units, target, rowsFormation))
		// the rules' own formation when none is named
		expect(session.formationPlaces!(known, target)).toEqual(formationPoints(world, units, target, rowsFormation))
		world.dispose()
	})
})
