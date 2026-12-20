/**
 * The director (campaign plan CI1): a cinematic's say over the game, for any player's units, taken only while a
 * cinematic plays on the sender's screen in a game that has the pack, counted when it is not, and the same on every
 * machine and in a replay
 */
import {
	commandRejected,
	directing,
	directorInvulnerable,
	type Rules,
	recordCommands,
	runReplay,
	type UnitTypeDef,
	directorPack
} from '@v12-engine/engine'
import { run, testWorld } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'
import { worldFingerprint } from '#engine/determinism'

const rider: UnitTypeDef = {
	id: 'rider',
	name: 'Rider',
	kind: 'unit',
	radius: 0.5,
	stats: { health: 100, moveSpeed: 5, attackDamage: 30, attackRange: 1.5, attackSpeed: 1 },
	sight: 8,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 6 }]
}
const game: Rules = { id: 'film', name: 'Film', units: [rider], packs: [directorPack()] }

async function filmed() {
	const world = await testWorld(game)
	const rejected: string[] = []
	world.events.on(commandRejected, ({ kind, reason }) => rejected.push(`${kind}: ${reason}`))
	const direct = (fields: Record<string, unknown>) => world.issue({ type: 'director', player: 1, cinematic: 'intro', ...fields } as never)
	const playing = (on: boolean) => world.issue({ type: 'cinematicPlaying', player: 1, cinematic: 'intro', playing: on } as never)
	return { world, rejected, direct, playing }
}
const riders = (world: Awaited<ReturnType<typeof testWorld>>) =>
	[...world.entities.values()].filter((entity) => entity.def.id === 'rider' && entity.alive)

describe('the director', () => {
	it('is turned away and counted with no cinematic playing on the sender’s screen, or another one', async () => {
		const { world, rejected, direct, playing } = await filmed()
		direct({ action: 'spawn', unitType: 'rider', owner: 2, at: { x: 10, z: 10 } })
		world.step()
		expect(riders(world)).toHaveLength(0)
		expect(rejected).toEqual(['notDirecting: no cinematic plays on their screen'])
		playing(true)
		world.step()
		expect(world.state(directing)).toEqual({ 1: 'intro' })
		world.issue({ type: 'director', player: 1, cinematic: 'outro', action: 'kill', unit: 1 } as never)
		world.step()
		expect(rejected[1]).toBe('notDirecting: the cinematic playing is "intro", not "outro"')
		// and over once it ends
		playing(false)
		world.step()
		expect(world.state(directing)).toEqual({})
		world.dispose()
	})

	it('puts down, names, turns, sizes, moves, gives and orders any player’s units while it plays', async () => {
		const { world, direct, playing } = await filmed()
		playing(true)
		direct({ action: 'spawn', unitType: 'rider', owner: 2, at: { x: 10, z: 10 }, facing: 1.5, name: 'captain' })
		world.step()
		const captain = world.named('captain')!
		expect(captain).toMatchObject({ owner: 2, facing: 1.5 })
		direct({ action: 'scale', unit: captain.id, scale: 1.4 })
		direct({ action: 'facing', unit: captain.id, facing: 0.5 })
		direct({ action: 'teleport', unit: captain.id, at: { x: 20, z: 12 } })
		direct({ action: 'owner', unit: captain.id, owner: 1 })
		world.step()
		expect(captain).toMatchObject({ scale: 1.4, facing: 0.5, owner: 1 })
		expect(captain.pos.x).toBeCloseTo(20, 1)
		direct({ action: 'order', unit: captain.id, order: 'move', at: { x: 30, z: 12 } })
		run(world, 3)
		expect(captain.pos.x).toBeGreaterThan(25)
		direct({ action: 'remove', unit: captain.id })
		world.step()
		expect(captain.alive).toBe(false)
		world.dispose()
	})

	it('stops a unit it ordered, as the stop command does, and holds one', async () => {
		const { world, direct, playing } = await filmed()
		const rider = world.spawn('rider', 1, { x: 10, z: 10 })
		playing(true)
		direct({ action: 'order', unit: rider.id, order: 'move', at: { x: 40, z: 10 } })
		run(world, 1)
		const moved = rider.pos.x
		expect(moved).toBeGreaterThan(10)
		direct({ action: 'order', unit: rider.id, order: 'stop' })
		expect(() => run(world, 3)).not.toThrow()
		const stopped = rider.pos.x
		run(world, 2)
		expect(rider.pos.x).toBeCloseTo(stopped, 1)
		direct({ action: 'order', unit: rider.id, order: 'hold' })
		expect(() => run(world, 2)).not.toThrow()
		world.dispose()
	})

	it('makes a unit invulnerable and kills one, of anyone’s', async () => {
		const { world, direct, playing } = await filmed()
		const hero = world.spawn('rider', 1, { x: 10, z: 10 })
		const foe = world.spawn('rider', 2, { x: 11, z: 10 })
		playing(true)
		direct({ action: 'invulnerable', unit: hero.id, on: true })
		world.step()
		expect(hero.has(directorInvulnerable)).toBe(true)
		world.damage(hero, 500)
		expect(hero.alive).toBe(true)
		expect(hero.health).toBe(hero.maxHealth)
		direct({ action: 'invulnerable', unit: hero.id, on: false })
		direct({ action: 'kill', unit: foe.id })
		world.step()
		expect(hero.has(directorInvulnerable)).toBe(false)
		expect(foe.alive).toBe(false)
		world.dispose()
	})

	it('is in a replay, which comes out the same world', async () => {
		const { world, direct, playing } = await filmed()
		world.step()
		const recorder = recordCommands(world, { player: 1, every: 30 })
		playing(true)
		direct({ action: 'spawn', unitType: 'rider', owner: 2, at: { x: 10, z: 10 }, name: 'captain' })
		run(world, 1)
		direct({ action: 'order', unit: world.named('captain')!.id, order: 'move', at: { x: 30, z: 20 } })
		run(world, 2)
		playing(false)
		run(world, 1)
		const replay = recorder.stop()
		const played = await runReplay(replay, { rules: game })
		expect(played.apart).toBeNull()
		expect(worldFingerprint(played.world)).toBe(worldFingerprint(world))
		expect(riders(played.world)).toHaveLength(1)
		played.world.dispose()
		world.dispose()
	})

	it('plays only in the cinematics the game names, where it names them', async () => {
		const world = await testWorld({ ...game, packs: [directorPack({ cinematics: ['intro'] })] })
		const rejected: string[] = []
		world.events.on(commandRejected, ({ reason }) => rejected.push(reason))
		world.issue({ type: 'cinematicPlaying', player: 1, cinematic: 'madeUp', playing: true } as never)
		world.issue({ type: 'cinematicPlaying', player: 2, cinematic: 'intro', playing: true } as never)
		world.step()
		expect(world.state(directing)).toEqual({ 2: 'intro' })
		expect(rejected).toEqual(['"madeUp" is no cinematic the director plays in (directorPack\'s cinematics)'])
		// but a debug seat's screen may say any (the editor's preview of a cinematic being made, Play here with cheats)
		world.debugPlayers.add(1)
		world.issue({ type: 'cinematicPlaying', player: 1, cinematic: 'madeUp', playing: true } as never)
		world.step()
		expect(world.state(directing)).toEqual({ 1: 'madeUp', 2: 'intro' })
		expect(rejected).toHaveLength(1)
		world.dispose()
	})

	it('is no command at all in a game without the pack', async () => {
		const plain = await testWorld({ ...game, packs: [] })
		const rejected: string[] = []
		plain.events.on(commandRejected, ({ kind }) => rejected.push(kind))
		plain.issue({ type: 'director', player: 1, cinematic: 'intro', action: 'kill', unit: 1 } as never)
		plain.step()
		expect(rejected).toEqual(['unknownType'])
		plain.dispose()
	})
})
