/**
 * What easy, normal and hard change in a mission. The computers of a mission play by the campaign's difficulty of themselves
 * (`folk`: `difficulties`); this is for the rest: how many come, how soon, what the player begins with. The campaign has put it in the
 * world before a mission starts, and a save keeps it, so anything may ask at any time:
 *
 *     countdown(world, { id: 'lamp', seconds: byDifficulty(world, { easy: 240, normal: 180, hard: 150 }), label: 'quest.harbor.lamp' })
 *     if (difficultyOf(world) === 'hard') …
 *
 * What the helpers of `lib/` send for an enemy (`reinforce`, `wavesAlong`) is made more or fewer by `NUMBERS` without being asked
 */
import type { World } from '@v12-engine/engine'

export type Difficulty = 'easy' | 'normal' | 'hard'

/** Times the enemies a mission names, and times the seconds between their attacks */
export const NUMBERS: Record<Difficulty, { enemies: number; pause: number }> = {
	easy: { enemies: 0.7, pause: 1.35 },
	normal: { enemies: 1, pause: 1 },
	hard: { enemies: 1.4, pause: 0.85 }
}

/** The mission's difficulty (`merciless`, which only the computers know, is hard here): a game with no campaign round it (the editor's Play, a test) is normal */
export function difficultyOf(world: World): Difficulty {
	const { difficulty } = world.computers.defaults
	if (difficulty === 'merciless') return 'hard'
	return difficulty === 'easy' || difficulty === 'hard' ? difficulty : 'normal'
}

/** One of three, by the mission's difficulty; what is left out is as on normal */
export function byDifficulty<T>(world: World, values: { easy?: T; normal: T; hard?: T }): T {
	return values[difficultyOf(world)] ?? values.normal
}
