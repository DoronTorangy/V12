/**
 * The box that is the whole frame, where there are no bars: in a file of its own, so that what keeps the HUD's state
 * (`ui.ts`) reads it without the screen's pass (`screen.ts`) and what draws it
 *
 * @beta
 */
export const WHOLE_SCREEN = { x: 0, y: 0, w: 1, h: 1 }
