/**
 * A group that goes together (campaign plan GP1): sent with `together`, or by a right-click where the rules say, each
 * goes at the pace of the slowest of them, and they arrive together; each at its own speed otherwise, and again after
 */
import { type Rules, moving, type UnitTypeDef } from '@v12-engine/engine'
import { run, testWorld } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'

const unit = (id: string, moveSpeed: number): UnitTypeDef => ({
	id,
	name: id,
	kind: 'unit',
	radius: 0.4,
	stats: { health: 100, moveSpeed },
	sight: 6
})
const game: Rules = { id: 'together', name: 'Together', units: [unit('knight', 6), unit('footman', 3)] }

/** Where each is after `seconds`, sent `to` together or not, by the order command or a right-click */
async function sent(options: { together?: boolean; smart?: boolean; settings?: Rules['settings'] }) {
	const world = await testWorld({ ...game, ...(options.settings && { settings: options.settings }) })
	const knight = world.spawn('knight', 1, { x: 10, z: 20 })
	const footman = world.spawn('footman', 1, { x: 10, z: 22 })
	world.step()
	const to = { x: 40, z: 21 }
	if (options.smart) world.issue({ type: 'smart', player: 1, entities: [knight.id, footman.id], point: to })
	else
		world.issue({
			type: 'order',
			player: 1,
			entities: [knight.id, footman.id],
			order: { type: 'move', point: to, ...(options.together && { together: true }) }
		})
	return { world, knight, footman }
}

/** The tick each first stands within a cell of where it was sent */
function arrivals(world: Awaited<ReturnType<typeof testWorld>>, ...units: { pos: { x: number } }[]): number[] {
	const at: (number | undefined)[] = units.map(() => undefined)
	for (let tick = 0; tick < 30 * 20 && at.some((each) => each === undefined); tick++) {
		world.step()
		units.forEach((each, i) => {
			if (at[i] === undefined && each.pos.x > 38) at[i] = world.tick
		})
	}
	return at as number[]
}

describe('a group that goes together', () => {
	it('goes at its slowest’s pace and arrives together; at each one’s own speed when not together', async () => {
		const apart = await sent({})
		const [first, last] = arrivals(apart.world, apart.knight, apart.footman)
		expect(last - first).toBeGreaterThan(60)
		const together = await sent({ together: true })
		const [knight, footman] = arrivals(together.world, together.knight, together.footman)
		expect(Math.abs(knight - footman)).toBeLessThanOrEqual(8)
		// there, the move over: each its own speed again
		run(together.world, 3)
		expect(together.knight.orders).toEqual([])
		expect(together.knight.get(moving)?.cap).toBeUndefined()
		apart.world.dispose()
		together.world.dispose()
	})

	it('is a right-click’s way where the rules say so, and not otherwise', async () => {
		const plain = await sent({ smart: true })
		const [a, b] = arrivals(plain.world, plain.knight, plain.footman)
		expect(b - a).toBeGreaterThan(60)
		const ruled = await sent({ smart: true, settings: { movement: { together: true } } })
		const [c, d] = arrivals(ruled.world, ruled.knight, ruled.footman)
		expect(Math.abs(c - d)).toBeLessThanOrEqual(8)
		plain.world.dispose()
		ruled.world.dispose()
	})

	it('lets the fast one go at its own speed again, the move over', async () => {
		const { world, knight } = await sent({ together: true })
		run(world, 15)
		world.issue({ type: 'order', player: 1, entities: [knight.id], order: { type: 'move', point: { x: 10, z: 30 } } })
		const from = knight.pos.x
		run(world, 1)
		// six cells a second, not three
		expect(Math.hypot(knight.pos.x - from, knight.pos.z - 21)).toBeGreaterThan(4.5)
		world.dispose()
	})
})
