import type { TipPlacement } from '#client/client/overlays'

/*
 * Where what floats goes by what it belongs to. Ark places it (and turns it to the other side where there is no
 * room, and has it follow): these are the words for where, and a point of the screen as something to float by.
 */

export type { TipPlacement }

/**
 * A point on the screen, as something to float by: where a right click was, for a menu
 *
 * @beta
 */
export function pointAt(x: number, y: number): { getBoundingClientRect: () => DOMRect } {
	return { getBoundingClientRect: () => ({ x, y, left: x, top: y, right: x, bottom: y, width: 0, height: 0, toJSON: () => ({}) }) }
}
