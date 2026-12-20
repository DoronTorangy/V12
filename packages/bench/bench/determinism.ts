/**
 * What `scripts/benchDeterminism.mjs` runs in Node and in each browser: the fight (`fight.ts`) run and hashed every 300
 * ticks (`worldHash`), to see that the simulation comes out the same in all of them (determinism D3); the same fight
 * recorded as commands in Node and played back in each (D4); and a fire burning across the meadow in a wind
 * (`foliageFireWorld`), hashed every 150 ticks
 */
import { type CommandReplay, recordGame, runReplay, saveWorld } from '@v12-engine/engine'
import { setDebugChecks } from '@v12-engine/engine/debug'
import { worldHash } from '@v12-engine/engine/testing'
import { melee } from 'example/src/games/melee'
import { fight } from './fight'
import { foliageFireWorld } from '../src/foliageScenes'

export async function fightHashes(ticks = 1800): Promise<string[]> {
	setDebugChecks(false)
	const world = await fight()
	const hashes: string[] = []
	for (let i = 1; i <= ticks; i++) {
		world.step()
		if (i % 300 === 0) hashes.push(`${world.tick}:${worldHash(world)}`)
	}
	world.dispose()
	return hashes
}

/**
 * A fire burning across the meadow (the `fire` scene, eight teams, with damage) run and hashed every 150 ticks: the
 * world's numbers drawn for each cell a fire tries, its wind's way worked out with `exactMath`, the same everywhere
 */
export async function fireHashes(ticks = 900): Promise<string[]> {
	setDebugChecks(false)
	const world = await foliageFireWorld({ fire: { damage: 10, jump: 0.4 } })
	const hashes: string[] = []
	for (let i = 1; i <= ticks; i++) {
		world.step()
		if (i % 150 === 0) hashes.push(`${world.tick}:${worldHash(world)}`)
	}
	world.dispose()
	return hashes
}

/**
 * The fight recorded as commands (determinism D4): `ticks` of it, the player sending their heroes about now and then
 * and saving halfway, as a page would. Gives the replay and the world's hash at its end
 */
export async function recordFight(ticks = 9000): Promise<{ replay: CommandReplay; hash: string }> {
	setDebugChecks(false)
	const world = await fight()
	const recorder = recordGame(world, { player: 1 })
	const heroes = () => [...world.entities.values()].filter((entity) => entity.alive && entity.def.hero && entity.owner === 1)
	for (let tick = 1; tick <= ticks; tick++) {
		if (tick % 450 === 0) {
			const ids = heroes().map((hero) => hero.id)
			const point = tick % 900 === 0 ? { x: 30, z: 30 } : { x: 90, z: 90 }
			if (ids.length) world.issue({ type: 'order', player: 1, entities: ids, order: { type: 'attackMove', point } })
		}
		if (tick === ticks / 2) saveWorld(world)
		world.step()
	}
	const replay = recorder.stop() as CommandReplay
	const hash = worldHash(world)
	world.dispose()
	return { replay, hash }
}

/** A replay of `recordFight` played back with no screen: where it came apart, if it did, and the hash at its end */
export async function playFight(replay: CommandReplay): Promise<{ apart: number | null; hash: string }> {
	setDebugChecks(false)
	const { world, apart } = await runReplay(replay, { rules: melee })
	const hash = worldHash(world)
	world.dispose()
	return { apart, hash }
}
