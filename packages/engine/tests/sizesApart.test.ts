/**
 * Units of different sizes keep apart (B11): a navigation is cut for each size (GF4), but every crowd also has the
 * units of the others in it, so that a big and a small one steer round and push each other as two on one mesh do
 */
import { describe, expect, it } from 'vitest'
import { createWorld, type Entity, type Rules, type Navigation, setAnchored, setGhost, type UnitTypeDef, type World } from '@v12-engine/engine'
import { checkDeterminism, fixtureGame, flatTerrain, order, TEST_PLAYERS } from '@v12-engine/engine/testing'
import type { SizedNavigation } from '../src/navigation/sized'

const PLAYER = 1

/** The fixture with a kinsman (0.4) and a cow (0.7), which `radii: 'auto'` puts on two navigations and `false` on one */
function mixed(navigation?: Rules['navigation']): Rules {
	const fixture = fixtureGame()
	const soldier = fixture.units.find((def) => def.id === 'soldier')!
	const unit = (id: string, radius: number): UnitTypeDef => ({ ...soldier, id, radius })
	return { ...fixture, units: [...fixture.units.filter((def) => def.id !== 'soldier'), unit('kinsman', 0.4), unit('cow', 0.7)], navigation }
}

const worldOf = (navigation?: Rules['navigation']): Promise<World> =>
	createWorld({ terrain: flatTerrain(80), rules: mixed(navigation), seed: 7, players: TEST_PLAYERS.map((player) => ({ ...player })) })

/** The ground's navigation: the one the world's is, or the ground part of a stack with the air's on it */
const ground = (world: World): Navigation => (world.nav as unknown as { ground: Navigation }).ground

interface Overlap {
	/** The most any two units of different sizes overlapped by, in ground units */
	most: number
	/** Ticks some two of them overlapped by over a tenth of a cell */
	ticks: number
}

function watch(world: World, units: Entity[], ticks: number): Overlap {
	let most = 0
	let over = 0
	for (let tick = 0; tick < ticks; tick++) {
		world.step()
		let worst = 0
		for (let i = 0; i < units.length; i++) {
			for (let j = i + 1; j < units.length; j++) {
				if (units[i].def.radius === units[j].def.radius) continue
				const gap = Math.hypot(units[i].pos.x - units[j].pos.x, units[i].pos.z - units[j].pos.z)
				worst = Math.max(worst, units[i].def.radius + units[j].def.radius - gap)
			}
		}
		most = Math.max(most, worst)
		if (worst > 0.1) over++
	}
	return { most, ticks: over }
}

/** A cow and a kinsman head on, along one line: how far each is left from where it was sent */
async function headOn(navigation?: Rules['navigation']): Promise<Overlap & { cow: number; kinsman: number }> {
	const world = await worldOf(navigation)
	const cow = world.spawn('cow', PLAYER, { x: 30, z: 40 })
	const kinsman = world.spawn('kinsman', PLAYER, { x: 50, z: 40 })
	world.step()
	order(world, [cow], { type: 'move', point: { x: 50, z: 40 } })
	order(world, [kinsman], { type: 'move', point: { x: 30, z: 40 } })
	const seen = watch(world, [cow, kinsman], 30 * world.tickRate)
	const left = { cow: Math.hypot(cow.pos.x - 50, cow.pos.z - 40), kinsman: Math.hypot(kinsman.pos.x - 30, kinsman.pos.z - 40) }
	world.dispose()
	return { ...seen, ...left }
}

/** A cow walks through where a kinsman stands */
async function pastStanding(navigation?: Rules['navigation']): Promise<Overlap & { cow: number }> {
	const world = await worldOf(navigation)
	const cow = world.spawn('cow', PLAYER, { x: 30, z: 40 })
	const kinsman = world.spawn('kinsman', PLAYER, { x: 40, z: 40 })
	world.step()
	order(world, [cow], { type: 'move', point: { x: 50, z: 40 } })
	const seen = watch(world, [cow, kinsman], 30 * world.tickRate)
	const left = { cow: Math.hypot(cow.pos.x - 50, cow.pos.z - 40) }
	world.dispose()
	return { ...seen, ...left }
}

/** Six cows and twelve kinsmen, two columns through each other: the farthest any is left from where it was sent */
async function columns(navigation?: Rules['navigation']): Promise<Overlap & { farthest: number }> {
	const world = await worldOf(navigation)
	const cows = Array.from({ length: 6 }, (_, i) => world.spawn('cow', PLAYER, { x: 25, z: 34 + i * 2 }))
	const kinsmen = Array.from({ length: 12 }, (_, i) => world.spawn('kinsman', PLAYER, { x: 55, z: 34 + i }))
	world.step()
	cows.forEach((cow, i) => order(world, [cow], { type: 'move', point: { x: 55, z: 34 + i * 2 } }))
	kinsmen.forEach((kinsman, i) => order(world, [kinsman], { type: 'move', point: { x: 25, z: 34 + i } }))
	const seen = watch(world, [...cows, ...kinsmen], 40 * world.tickRate)
	const farthest = Math.max(
		...cows.map((cow, i) => Math.hypot(cow.pos.x - 55, cow.pos.z - (34 + i * 2))),
		...kinsmen.map((kinsman, i) => Math.hypot(kinsman.pos.x - 25, kinsman.pos.z - (34 + i)))
	)
	world.dispose()
	return { ...seen, farthest }
}

/** A world with a fight of both sizes in the middle of it, for checking it plays out the same twice and from a save */
async function crossing(): Promise<World> {
	const world = await worldOf()
	const cows = Array.from({ length: 8 }, (_, i) => world.spawn('cow', PLAYER, { x: 28, z: 32 + i * 2 }))
	const kinsmen = Array.from({ length: 12 }, (_, i) => world.spawn('kinsman', PLAYER, { x: 52, z: 32 + i }))
	world.step()
	cows.forEach((cow, i) => order(world, [cow], { type: 'move', point: { x: 52, z: 32 + i * 2 } }))
	kinsmen.forEach((kinsman, i) => order(world, [kinsman], { type: 'move', point: { x: 28, z: 32 + i } }))
	return world
}

const say = (name: string, seen: object) =>
	process.stdout.write(
		`B11 ${name}: ${Object.entries(seen)
			.map(([key, value]) => `${key} ${(value as number).toFixed(3)}`)
			.join(', ')}\n`
	)

describe('a big and a small unit on navigations of their own', () => {
	it('go round each other, head on, as on one navigation', async () => {
		const own = await headOn()
		const one = await headOn({ radii: false })
		say('head on, auto', own)
		say('head on, false', one)
		expect(own.most).toBeLessThan(0.1)
		expect(one.most).toBeLessThan(0.1)
		expect(own.ticks).toBe(0)
		// and each gets where it was sent
		expect(Math.max(own.cow, own.kinsman)).toBeLessThan(0.5)
	})

	it('go round, or move, one standing in the way', async () => {
		const own = await pastStanding()
		const one = await pastStanding({ radii: false })
		say('past a standing one, auto', own)
		say('past a standing one, false', one)
		expect(own.most).toBeLessThan(0.1)
		expect(own.cow).toBeLessThan(0.5)
	})

	it('cross as columns no more overlapped, and no more jammed, than on one navigation', async () => {
		const own = await columns()
		const one = await columns({ radii: false })
		say('columns, auto', own)
		say('columns, false', one)
		expect(own.most).toBeLessThanOrEqual(one.most + 0.1)
		expect(own.ticks).toBe(0)
		expect(own.farthest).toBeLessThan(one.farthest * 1.25)
	})

	it('take the other size for standing in the way', async () => {
		const world = await worldOf()
		const cow = world.spawn('cow', PLAYER, { x: 30, z: 40 })
		const kinsman = world.spawn('kinsman', PLAYER, { x: 34, z: 40 })
		world.step()
		expect(world.nav.sameCrowd?.(cow.id, kinsman.id)).toBe(true)
		world.dispose()
	})

	it('walk round one anchored, which does not move', async () => {
		const world = await worldOf()
		const cow = world.spawn('cow', PLAYER, { x: 30, z: 40 })
		const kinsman = world.spawn('kinsman', PLAYER, { x: 40, z: 40 })
		world.step()
		setAnchored(world, kinsman, true)
		order(world, [cow], { type: 'move', point: { x: 50, z: 40 } })
		const seen = watch(world, [cow, kinsman], 20 * world.tickRate)
		expect(seen.most).toBeLessThan(0.1)
		expect(kinsman.pos).toMatchObject({ x: 40, z: 40 })
		expect(Math.hypot(cow.pos.x - 50, cow.pos.z - 40)).toBeLessThan(0.5)
		world.dispose()
	})

	it('are not pushed out of their ground: a small one against a wall, a big one leaning on it', async () => {
		const world = await worldOf()
		for (let z = 30; z < 50; z++) world.spawn('tree', 0, { x: 40.5, z: z + 0.5 })
		const kinsman = world.spawn('kinsman', PLAYER, { x: 39.4, z: 40 })
		const cow = world.spawn('cow', PLAYER, { x: 30, z: 40 })
		world.step()
		order(world, [cow], { type: 'move', point: { x: 39, z: 40 } })
		for (let tick = 0; tick < 15 * world.tickRate; tick++) {
			world.step()
			// the tree's cell starts at x 40, and a unit's middle keeps a radius from it
			expect(kinsman.pos.x).toBeLessThanOrEqual(40 - 0.4 + 0.05)
			expect(cow.pos.x).toBeLessThanOrEqual(40 - 0.7 + 0.05)
		}
		world.dispose()
	})

	it('a ghost goes past the other size just as it goes past one on its own navigation', async () => {
		const swerve = async (navigation?: Rules['navigation']) => {
			const world = await worldOf(navigation)
			const kinsman = world.spawn('kinsman', PLAYER, { x: 30, z: 40 })
			world.spawn('cow', PLAYER, { x: 40, z: 40 })
			world.step()
			setGhost(world, kinsman, true)
			const line = kinsman.pos.z
			order(world, [kinsman], { type: 'move', point: { x: 50, z: line } })
			let most = 0
			for (let tick = 0; tick < 20 * world.tickRate; tick++) {
				world.step()
				most = Math.max(most, Math.abs(kinsman.pos.z - line))
			}
			const left = Math.hypot(kinsman.pos.x - 50, kinsman.pos.z - line)
			world.dispose()
			return { most, left }
		}
		const own = await swerve()
		const one = await swerve({ radii: false })
		say('a ghost past a cow, auto', own)
		say('a ghost past a cow, false', one)
		expect(own.most).toBeCloseTo(one.most, 2)
		expect(own.left).toBeLessThan(0.5)
	})

	it('one teleported into the way is told to the other crowd at once', async () => {
		const world = await worldOf()
		const cow = world.spawn('cow', PLAYER, { x: 30, z: 40 })
		const kinsman = world.spawn('kinsman', PLAYER, { x: 70, z: 70 })
		world.step()
		world.nav.teleport(kinsman.id, { x: 40, z: 40 })
		order(world, [cow], { type: 'move', point: { x: 50, z: 40 } })
		expect(watch(world, [cow, kinsman], 20 * world.tickRate).most).toBeLessThan(0.1)
		world.dispose()
	})

	it('one taken off leaves no mirror to go round', async () => {
		const world = await worldOf()
		const cow = world.spawn('cow', PLAYER, { x: 30, z: 40 })
		const gone = world.spawn('kinsman', PLAYER, { x: 40, z: 40 })
		world.step()
		const line = cow.pos.z
		world.nav.removeAgent(gone.id)
		order(world, [cow], { type: 'move', point: { x: 50, z: line } })
		let most = 0
		for (let tick = 0; tick < 20 * world.tickRate; tick++) {
			world.step()
			most = Math.max(most, Math.abs(cow.pos.z - line))
		}
		expect(most).toBeLessThan(0.01)
		world.dispose()
	})

	it('keep apart in a crowd grown past the room it started with, whose mirrors go with it', async () => {
		const game = mixed({ maxAgents: 16 })
		const world = await createWorld({ terrain: flatTerrain(80), rules: game, seed: 7, players: TEST_PLAYERS.map((player) => ({ ...player })) })
		// more than the room it has at first, in each crowd
		for (let i = 0; i < 12; i++) world.spawn('kinsman', PLAYER, { x: 5 + i, z: 5 })
		for (let i = 0; i < 12; i++) world.spawn('cow', PLAYER, { x: 5 + i * 2, z: 75 })
		const cow = world.spawn('cow', PLAYER, { x: 30, z: 40 })
		const kinsman = world.spawn('kinsman', PLAYER, { x: 50, z: 40 })
		world.step()
		const sizes = (ground(world) as SizedNavigation).sizes
		expect(sizes.every(({ navigation }) => (navigation as unknown as { capacity: number }).capacity > 16)).toBe(true)
		order(world, [cow], { type: 'move', point: { x: 50, z: 40 } })
		order(world, [kinsman], { type: 'move', point: { x: 30, z: 40 } })
		const seen = watch(world, [cow, kinsman], 20 * world.tickRate)
		expect(seen.most).toBeLessThan(0.1)
		world.dispose()
	})

	it('plays out the same twice, and from a save in the middle of it', async () => {
		const report = await checkDeterminism(crossing, { ticks: 400, from: 100, rules: mixed() })
		expect(report.twice).toBeNull()
		expect(report.fromSave).toBeNull()
	})

	it('what has one size only pays for no mirrors, and has the same game as with `false`', async () => {
		const play = async (navigation?: Rules['navigation']) => {
			const fixture = mixed(navigation)
			const game = { ...fixture, units: fixture.units.filter((def) => def.id !== 'cow') }
			const world = await createWorld({ terrain: flatTerrain(80), rules: game, seed: 7, players: TEST_PLAYERS.map((player) => ({ ...player })) })
			const units = Array.from({ length: 8 }, (_, i) => world.spawn('kinsman', PLAYER, { x: 30, z: 36 + i }))
			world.step()
			order(world, units, { type: 'move', point: { x: 50, z: 40 } })
			for (let tick = 0; tick < 200; tick++) world.step()
			const at = units.map((unit) => [unit.pos.x, unit.pos.z])
			world.dispose()
			return at
		}
		expect(await play()).toEqual(await play({ radii: false }))
	})
})
