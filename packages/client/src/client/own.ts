import type { JSX } from 'solid-js'

/*
 * A piece of the interface of the game's own, in the place of the client's. Every piece of the interface (a part of the
 * HUD, a screen, what floats) has four ways, from the least work to the most control:
 *
 * - **declared**: a field of the game's view (its words, its colours, what is hidden)
 * - **in code**: a function, a hook or an API that decides the same, as the game runs
 * - **a component** in the place of the client's (Solid, on the kit or not), which can wrap the client's own
 * - **an element** of the game's own (`mount(element, …)`): any HTML, any framework
 *
 * The last two are what this file is about: they are said the same way wherever a piece takes them.
 */

/**
 * Draws a piece into `element` with whatever the game likes to draw with, given what the piece is about (the same
 * that a component in its place is given). Returns what takes it away again, or nothing
 *
 * @beta
 */
export type OwnMount<Props> = (element: HTMLElement, props: Props) => (() => void) | void

/**
 * A piece of the game's own: a component in the place of the client's, or an element it draws into (`mount`), which
 * wins when both are said. Both are given the same: what the piece is about
 *
 * @beta
 */
export interface Own<Props> {
	/** A component in its place: given what the client's own is given, so that it can wrap it or stand for it */
	component?: (props: Props) => JSX.Element
	/** Draws it into an element of its own: any HTML, any framework */
	mount?: OwnMount<Props>
}
