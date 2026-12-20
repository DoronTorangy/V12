/**
 * Phasing (`BuffDef.phasing`, items-and-spells plan, phase 2): who carries it walks through other units and they through
 * it, neither steering round nor pushing the other; walls and buildings still stop it. Checked in the simulation: a
 * crowd crossed in a straight line, the crowd left where it stood, a building gone round
 */
import { describe, expect, it } from 'vitest'
import { applyBuff, type Entity, isPhasing, moving, removeBuff, type Rules, type World } from '@v12-engine/engine'
import { checkDeterminism, fixtureGame, order, run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

/** The fixture, its soldiers not fighting: what is measured is the walking */
function rules(): Rules {
	const game = fixtureGame()
	for (const def of game.units) if (def.id === 'soldier') delete def.attacks
	return { ...game, buffs: [...(game.buffs ?? []), { id: 'phase', name: 'Phase', phasing: true }] }
}

/** A block of standing soldiers, `rows` by `columns`, around a point, shoulder to shoulder */
function block(world: World, owner: number, x: number, z: number, rows = 4, columns = 3): Entity[] {
	const units: Entity[] = []
	for (let row = 0; row < rows; row++)
		for (let column = 0; column < columns; column++)
			units.push(world.spawn('soldier', owner, { x: x + (column - (columns - 1) / 2) * 0.95, z: z + (row - (rows - 1) / 2) * 0.95 }))
	return units
}

interface Crossing {
	/** How far off its straight line the walker went, at the most */
	off: number
	/** How far it is from where it was sent, at the end */
	left: number
	/** How far the farthest of the block was moved off its spot */
	pushed: number
}

/** A soldier walking from one side of a block of standing ones to the other, phasing or not */
async function cross(phasing: boolean, owner = PLAYER): Promise<Crossing> {
	const world = await testWorld(rules())
	const standing = block(world, owner, 40, 40)
	const walker = world.spawn('soldier', PLAYER, { x: 34, z: 40 })
	run(world, 0.5)
	const spots = standing.map((unit) => ({ x: unit.pos.x, z: unit.pos.z }))
	if (phasing) applyBuff(world, walker, 'phase')
	const line = walker.pos.z
	order(world, [walker], { type: 'move', point: { x: 46, z: line } })
	let off = 0
	run(world, 8, () => {
		off = Math.max(off, Math.abs(walker.pos.z - line))
		return false
	})
	const pushed = Math.max(...standing.map((unit, i) => Math.hypot(unit.pos.x - spots[i].x, unit.pos.z - spots[i].z)))
	const left = Math.hypot(walker.pos.x - 46, walker.pos.z - line)
	world.dispose()
	return { off, left, pushed }
}

describe('phasing', () => {
	it('is what a buff says, as declared or by its function', async () => {
		const game = rules()
		game.buffs!.push({ id: 'phase-while-full', name: 'Phase while full', phasing: (_world, carrier) => carrier.health === carrier.maxHealth })
		const world = await testWorld(game)
		const unit = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		expect(isPhasing(world, unit)).toBe(false)
		applyBuff(world, unit, 'phase')
		expect(isPhasing(world, unit)).toBe(true)
		removeBuff(world, unit, 'phase')
		applyBuff(world, unit, 'phase-while-full')
		expect(isPhasing(world, unit)).toBe(true)
		unit.health -= 1
		expect(isPhasing(world, unit)).toBe(false)
		world.dispose()
	})

	it('walks straight through a crowd of allies, and leaves it where it stood', async () => {
		const plain = await cross(false)
		const through = await cross(true)
		console.log('crossing a crowd, plain', plain, 'phasing', through)
		// without it, the crowd is gone round or pushed aside
		expect(plain.off + plain.pushed).toBeGreaterThan(0.5)
		// with it, a straight line, there, and nobody moved
		expect(through.off).toBeLessThan(0.05)
		expect(through.left).toBeLessThan(0.5)
		expect(through.pushed).toBeLessThan(0.05)
	})

	it('walks through enemies too', async () => {
		const through = await cross(true, ENEMY)
		expect(through.off).toBeLessThan(0.05)
		expect(through.left).toBeLessThan(0.5)
		expect(through.pushed).toBeLessThan(0.05)
	})

	it('walks through units of another size, on another navigation, and they stay where they stood', async () => {
		const game = rules()
		const soldier = game.units.find((def) => def.id === 'soldier')!
		game.units.push({ ...soldier, id: 'cow', radius: 0.7 }, { ...soldier, id: 'kinsman', radius: 0.4 })
		const world = await testWorld({ ...game, navigation: { radii: 'auto' } })
		const cows = [0, 1, 2].map((i) => world.spawn('cow', PLAYER, { x: 40, z: 38.6 + i * 1.4 }))
		const walker = world.spawn('kinsman', PLAYER, { x: 34, z: 40 })
		run(world, 0.5)
		const spots = cows.map((cow) => ({ x: cow.pos.x, z: cow.pos.z }))
		applyBuff(world, walker, 'phase')
		order(world, [walker], { type: 'move', point: { x: 46, z: walker.pos.z } })
		const line = walker.pos.z
		let off = 0
		run(world, 6, () => {
			off = Math.max(off, Math.abs(walker.pos.z - line))
			return false
		})
		expect(off).toBeLessThan(0.05)
		expect(Math.hypot(walker.pos.x - 46, walker.pos.z - line)).toBeLessThan(0.5)
		for (const [i, cow] of cows.entries()) expect(Math.hypot(cow.pos.x - spots[i].x, cow.pos.z - spots[i].z)).toBeLessThan(0.05)
		world.dispose()
	})

	it('is stopped by a building, and goes round it', async () => {
		const world = await testWorld(rules())
		const barracks = world.spawn('barracks', PLAYER, { x: 40, z: 40 })
		const walker = world.spawn('soldier', PLAYER, { x: 34, z: 40 })
		run(world, 0.2)
		applyBuff(world, walker, 'phase')
		order(world, [walker], { type: 'move', point: { x: 46, z: 40 } })
		let inside = 0
		run(world, 10, () => {
			const { rect } = barracks
			if (Math.abs(walker.pos.x - rect.x) < rect.hw - 0.05 && Math.abs(walker.pos.z - rect.z) < rect.hd - 0.05) inside++
			return false
		})
		expect(inside).toBe(0)
		expect(Math.hypot(walker.pos.x - 46, walker.pos.z - 40)).toBeLessThan(0.5)
		world.dispose()
	})

	it('takes many at once, its crowd made bigger, and keeps walking as the ground is cut again', async () => {
		const world = await testWorld(rules(), { size: 96 })
		const many = Array.from({ length: 80 }, (_, i) => world.spawn('soldier', PLAYER, { x: 10 + (i % 10), z: 10 + Math.floor(i / 10) }))
		run(world, 0.2)
		for (const unit of many) applyBuff(world, unit, 'phase')
		order(world, many, { type: 'move', point: { x: 60, z: 60 } })
		run(world, 2)
		// the ground cut again under them: their crowd made anew on it
		expect(world.nav.reshape?.()).toBe(true)
		run(world, 25)
		// all of them there (each at its place of the group's formation round the point), none held up on the way
		expect(many.every((unit) => Math.hypot(unit.pos.x - 60, unit.pos.z - 60) < 7)).toBe(true)
		expect(many.every((unit) => unit.orders.length === 0 && !unit.get(moving)?.stuck)).toBe(true)
		expect((world.nav as unknown as { ground: { phasersRoom: number } }).ground.phasersRoom).toBeGreaterThanOrEqual(80)
		world.dispose()
	})

	it('ends with its buff: the crowd is in its way again', async () => {
		const world = await testWorld(rules())
		const walker = world.spawn('soldier', PLAYER, { x: 34, z: 40 })
		run(world, 0.2)
		applyBuff(world, walker, 'phase', 0.5)
		run(world, 0.2)
		expect(walker.get(moving)?.phased).toBe(true)
		run(world, 0.5)
		expect(walker.get(moving)?.phased).toBeUndefined()
		world.dispose()
	})

	it('is the same game every time, and from a save', async () => {
		const game = rules()
		const make = async () => {
			const world = await testWorld(game)
			block(world, PLAYER, 40, 40)
			const walker = world.spawn('soldier', PLAYER, { x: 34, z: 40 })
			applyBuff(world, walker, 'phase', 3)
			order(world, [walker], { type: 'move', point: { x: 46, z: 40 } })
			return world
		}
		expect(await checkDeterminism(make, { ticks: 160, from: 30, rules: game })).toEqual({ twice: null, fromSave: null })
	})
})
