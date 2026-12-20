import type { PlayerState } from '@v12-engine/engine'
import type { Rgb } from './render/kit'

/*
 * Colours anyone can tell apart (S14). The players' colours are the map's or the game's, painted into the models: a
 * player who cannot tell red from green cannot tell two sides apart. So the colours are the player's to choose too: as
 * the game says, a set chosen to be told apart with any colour vision (Okabe and Ito's), or by side, whatever the map
 * says (you, your allies, your enemies). And marks by side that do not lean on colour at all (`sideMarks`).
 */

/**
 * The players' colours: as the game says, a set told apart by anyone, by side, or the game's own in code
 *
 * @beta
 */
export type TeamColors = 'game' | 'distinct' | 'sides' | TeamColorFn

/**
 * A player's colour decided in code: their state, and their place among the players who play. The map's when nothing
 *
 * @beta
 */
export type TeamColorFn = (player: PlayerState, index: number) => Rgb | undefined

/**
 * Okabe and Ito's colours, which every kind of colour vision tells apart, darkest last
 *
 * @internal
 */
export const DISTINCT: readonly Rgb[] = [
	[0, 0.447, 0.698],
	[0.902, 0.624, 0],
	[0, 0.62, 0.451],
	[0.8, 0.475, 0.655],
	[0.337, 0.706, 0.914],
	[0.835, 0.369, 0],
	[0.941, 0.894, 0.259],
	[0.6, 0.6, 0.6]
]

/**
 * By side: the player blue, allies sky blue, enemies orange, the three of Okabe and Ito's furthest apart
 *
 * @beta
 */
export const SIDES: Readonly<Record<'self' | 'ally' | 'enemy', Rgb>> = {
	self: [0, 0.447, 0.698],
	ally: [0.337, 0.706, 0.914],
	enemy: [0.902, 0.624, 0]
}

/**
 * The colour of a player under a choice of colours: undefined keeps the one the game gave them
 *
 * @internal
 */
export function teamColorFn(colors: TeamColors): TeamColorFn | undefined {
	if (typeof colors === 'function') return colors
	if (colors === 'distinct') return (_player, index) => DISTINCT[index % DISTINCT.length]
	if (colors === 'sides') return (player) => (player.relation === 'neutral' ? undefined : SIDES[player.relation])
	return undefined
}

/** Who a player's colour goes by: those who play, not the neutral nor the creeps */
export const plays = (player: PlayerState): boolean => !player.neutral && !player.creeps
