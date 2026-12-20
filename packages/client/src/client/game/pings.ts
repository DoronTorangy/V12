import type { ChatAudience } from '@v12-engine/engine'
import type { PlayerId, PlayerPingKind } from '@v12-engine/engine'

/**
 * A ping a player of the side made (see the engine's `ping`), as the screen is told of it
 *
 * @beta
 */
export interface PlayerPing {
	/** The player who pinged */
	player: PlayerId
	/** Where the ping was, x in cells */
	x: number
	/** Where the ping was, z in cells */
	z: number
	/** The kind of ping, as `GameView.pings.kinds` names them */
	kind: PlayerPingKind
	/** Who it was for: the side, everyone, or who watches alone (one who watches pinged it) */
	to: ChatAudience
	/** The name of who watches, for one of theirs */
	by?: string
}

/**
 * A colour of `#rrggbb` as numbers from 0 to 1, for what is drawn in the world
 *
 * @beta
 */
export function rgbOf(css: string): [number, number, number] | undefined {
	const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(css)
	return match ? ([1, 2, 3].map((i) => parseInt(match[i], 16) / 255) as [number, number, number]) : undefined
}

/**
 * Numbers from 0 to 1 as a CSS colour, for the minimap
 *
 * @internal
 */
export const cssOf = (rgb: readonly number[]) => `rgb(${rgb.map((c) => Math.round(c * 255)).join(' ')})`
