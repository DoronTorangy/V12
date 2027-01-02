/**
 * How far a stick is pushed, 0 to 1 long
 *
 * @beta
 */
export interface Stick {
	/** To the right, and to the left below 0 */
	x: number
	/** Down, and up below 0 */
	y: number
}

/**
 * How a stick is read: under `dead` it is at rest (none rests at its exact middle), from `full` on it is pushed all the
 * way, and between them by `curve`: over 1, a small push does less, for a fine aim
 *
 * @beta
 */
export interface StickFeel {
	/** Share of the way within which it is at rest: 0.18 */
	dead: number
	/** Share of the way from which it is pushed all the way: 0.95 */
	full: number
	/** The power a push between the two is raised to: 1.6 */
	curve: number
}

/** How sticks are read where nobody says otherwise @beta */
export const STICK_FEEL: Readonly<StickFeel> = { dead: 0.18, full: 0.95, curve: 1.6 }

/**
 * A stick as a game has use for it, from what the browser says of its two axes: the way it points kept, and how far by
 * the feel (`StickFeel`), a circle and not a square. Into `out`, where given
 *
 * @beta
 */
export function stickOf(x: number, y: number, feel: Readonly<StickFeel> = STICK_FEEL, out: Stick = { x: 0, y: 0 }): Stick {
	const far = Math.hypot(x, y)
	if (!(far > feel.dead)) {
		out.x = out.y = 0
		return out
	}
	const share = Math.min((far - feel.dead) / Math.max(feel.full - feel.dead, 1e-6), 1) ** feel.curve / far
	out.x = x * share
	out.y = y * share
	return out
}
