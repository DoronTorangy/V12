import { DIFFICULTIES } from '@v12-engine/engine/ai'

/**
 * The campaign's three difficulties (`campaign.md` 3.5): Kinsman (easy), Warden (normal) and Ledger (hard), by the
 * names the campaign's menu offers and each mission is given (`MissionContext.difficulty`). The computers play each as
 * the engine's easy, normal and hard; what else a mission changes by it is the mission's (`atDifficulty`)
 */
export const DIFFICULTY = { kinsman: 'kinsman', warden: 'warden', ledger: 'ledger' } as const
export type Difficulty = (typeof DIFFICULTY)[keyof typeof DIFFICULTY]

/** The computers' profiles of the three, for `Rules.ai.difficulties` */
export const difficulties = { kinsman: DIFFICULTIES.easy, warden: DIFFICULTIES.normal, ledger: DIFFICULTIES.hard }

/** A difficulty by the name the campaign gives, Warden for any other (a free game, the editor's Play here) */
export const difficultyOf = (name: string | undefined): Difficulty => (name === 'kinsman' || name === 'ledger' ? name : 'warden')

/** A mission's number by difficulty: Warden's, and Kinsman's and Ledger's where the design names them */
export function atDifficulty<T>(difficulty: string | undefined, values: { warden: T; kinsman?: T; ledger?: T }): T {
	const which = difficultyOf(difficulty)
	return values[which] ?? values.warden
}
