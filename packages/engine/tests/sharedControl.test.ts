/**
 * Shared control (master plan FI3): a command on an ally's unit is carried out when its owner shares control (a
 * force's `sharedControl`, or `world.share` while the game runs) and turned away when not; the snapshot says which of
 * another's units a player may command; the sharing is kept in a save; the rules may say otherwise
 */
import { commandRejected } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { createMap, createWorldFromMap, type Rules, loadWorld, LocalSession, saveWorld, type UnitTypeDef, type World } from '@v12-engine/engine'
import { run } from '@v12-engine/engine/testing'

const scout: UnitTypeDef = { id: 'scout', name: 'Scout', kind: 'unit', radius: 0.4, stats: { health: 100, moveSpeed: 5 }, sight: 10 }
const game: Rules = { id: 'shared', name: 'Shared', units: [scout] }

/** Three players: two allies in a force, and a third against them; the force shares control when asked */
async function worldOf(sharedControl: boolean, changes: Partial<Rules> = {}): Promise<World> {
	const map = createMap({ name: 'Shared', width: 48, depth: 48, players: 3, game: 'shared' })
	map.players[0].team = 1
	map.players[1].team = 1
	map.players[2].team = 2
	for (const [i, player] of map.players.entries()) player.start = { x: 10 + i * 12, z: 24 }
	map.forces = [
		{ name: 'The allies', team: 1, sharedControl },
		{ name: 'The other side', team: 2 }
	]
	return createWorldFromMap({ map, rules: { ...game, ...changes }, seed: 1 })
}

const rejections = (world: World) => {
	const reasons: string[] = []
	world.events.on(commandRejected, ({ reason }) => reasons.push(reason))
	return reasons
}

describe('shared control', () => {
	it('lets a player command an ally’s units when their force shares control, and turns it away when not', async () => {
		const shared = await worldOf(true)
		const ally = shared.spawn('scout', 2, { x: 20, z: 20 })
		const foe = shared.spawn('scout', 3, { x: 30, z: 20 })
		const refused = rejections(shared)
		expect(shared.mayCommand(1, ally)).toBe(true)
		expect(shared.mayCommand(1, foe)).toBe(false)
		shared.issue({ type: 'order', player: 1, entities: [ally.id, foe.id], order: { type: 'move', point: { x: 20, z: 30 } } })
		run(shared, 3)
		expect(ally.pos.z).toBeGreaterThan(27)
		expect(foe.pos.z).toBe(20)
		expect(refused).toEqual([`unit ${foe.id} is not theirs`])
		shared.dispose()

		const own = await worldOf(false)
		const theirs = own.spawn('scout', 2, { x: 20, z: 20 })
		const turned = rejections(own)
		own.issue({ type: 'order', player: 1, entities: [theirs.id], order: { type: 'move', point: { x: 20, z: 30 } } })
		run(own, 2)
		expect(theirs.pos.z).toBe(20)
		expect(turned).toHaveLength(1)
		own.dispose()
	})

	it('is given and taken back while the game runs, and kept in a save', async () => {
		const world = await worldOf(false)
		const theirs = world.spawn('scout', 2, { x: 20, z: 20 })
		world.sides.share(2, 1, { control: true })
		expect(world.sides.controlOf(2)).toEqual([1])
		expect(world.mayCommand(1, theirs)).toBe(true)
		// one way: the other may not command the first's
		const mine = world.spawn('scout', 1, { x: 12, z: 20 })
		expect(world.mayCommand(2, mine)).toBe(false)
		const loaded = await loadWorld(saveWorld(world), { rules: game })
		expect(loaded.mayCommand(1, loaded.get(theirs.id)!)).toBe(true)
		loaded.dispose()
		world.sides.share(2, 1, { control: false })
		expect(world.mayCommand(1, theirs)).toBe(false)
		world.dispose()
	})

	it('tells a player which of another’s units they may command, and nothing of their own or an enemy’s', async () => {
		const world = await worldOf(true)
		const mine = world.spawn('scout', 1, { x: 12, z: 20 })
		const allys = world.spawn('scout', 2, { x: 20, z: 20 })
		const foes = world.spawn('scout', 3, { x: 14, z: 20 })
		run(world, 0.2)
		const seen = new LocalSession(world, 1).snapshot().entities
		const of = (id: number) => seen.find((entity) => entity.id === id)!
		expect(of(mine.id).own?.shared).toBeUndefined()
		expect(of(allys.id).own?.shared).toBe(true)
		expect(of(foes.id).own).toBeUndefined()
		// the ally is told nothing of the kind of the first's: control goes one way unless both share
		const theirs = new LocalSession(world, 2).snapshot().entities.find((entity) => entity.id === mine.id)!
		expect(theirs.own?.shared).toBe(true)
		world.dispose()
	})

	it('is the rules’ to widen: a game may let anyone command the neutral player’s', async () => {
		const world = await worldOf(false, { settings: { mayCommand: (_world, player, entity) => entity.owner === player || entity.owner === 0 } })
		const stray = world.spawn('scout', 0, { x: 24, z: 24 })
		world.issue({ type: 'order', player: 3, entities: [stray.id], order: { type: 'move', point: { x: 24, z: 34 } } })
		run(world, 3)
		expect(stray.pos.z).toBeGreaterThan(31)
		world.dispose()
	})
})
