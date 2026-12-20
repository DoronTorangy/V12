/**
 * The game the launch page plays (`launch.ts`, and its worker `game.worker.ts`): melee on the dev sandbox's world,
 * against the computer. Made in code, so the page's thread and a worker make the same one
 */
import type { Rules, PlayerId, World } from '@v12-engine/engine'
import { sandboxWorld } from '#example/scenes/sandboxWorld'

/** Who plays: the sandbox's player, whose base is the one its torches lead out of */
export const PLAYER: PlayerId = 1

/** The sandbox's world, its other side played by the computer: remembered with it, so a save of it plays on against it */
export async function sandboxGame(rules: Rules): Promise<World> {
	const { world, base, enemy } = await sandboxWorld(rules)
	if (enemy !== undefined) world.computers.seat(enemy, { enemyBases: [base], settings: { army: { firstAttack: 300, waveSize: 6 } } })
	return world
}
