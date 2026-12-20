/**
 * The example sandbox's own debug commands: a wave of footmen, a base destroyed (the engine's debug commands are its own
 * tests', `packages/engine/tests/debugCommands.test.ts`)
 */
import { describe, expect, it } from 'vitest'
import { composeGame, fighting, LocalSession } from '@v12-engine/engine'
import { melee } from '#example/games/melee/index'
import { sandboxWorld } from '#example/scenes/sandboxWorld'
import { destroyBaseCommand, sandboxTools, targetsCommand, waveCommand } from '#example/scenes/sandboxCommands'
import { run } from './helpers'

describe('the sandbox’s own commands', () => {
	it('send a wave, and destroy a base', async () => {
		const ground = await sandboxWorld(composeGame(melee, [sandboxTools]))
		const { world, human, enemy, base, enemyBase } = ground
		const session = new LocalSession(world, human, { debug: true })
		const footmen = () => world.find({ owner: enemy, type: 'footman' }).length
		const before = footmen()
		session.send(waveCommand.make({ owner: enemy!, from: enemyBase!, to: base }))
		session.send(destroyBaseCommand.make({ owner: enemy! }))
		run(world, 0.2)
		expect(footmen()).toBe(before + 6)
		expect(world.find({ owner: enemy }).filter((entity) => entity.isBuilding)).toHaveLength(0)
	})

	it('put practice targets down that stand and do not fight, and leave the sender’s army to fight', async () => {
		const { world, human, enemy, base } = await sandboxWorld(composeGame(melee, [sandboxTools]))
		const session = new LocalSession(world, human, { debug: true })
		const targets = () => world.find({ owner: enemy, type: 'footman' })
		const before = new Set(targets().map((entity) => entity.id))
		session.send(targetsCommand.make({ owner: enemy!, at: { x: base.x + 10, z: base.z + 8 } }))
		run(world, 0.2)
		const fresh = targets().filter((entity) => !before.has(entity.id))
		expect(fresh).toHaveLength(4)
		for (const target of fresh) expect(target.get(fighting)!.passive).toBe(true)
		const army = world.find({ owner: human }).filter((entity) => entity.get(fighting))
		expect(army.length).toBeGreaterThan(0)
		for (const unit of army) expect(unit.get(fighting)!.passive).toBe(false)
	})
})
