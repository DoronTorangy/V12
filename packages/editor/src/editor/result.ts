/*
 * How the editor's operations end (design review D16): what one made, or why it did not, in words for the person
 * using the editor (`EditorResult`); a mistake of the code that calls it is thrown (`EditorError`). An operation does
 * not write its refusal on the status line itself: what the person asked through (a panel, a menu, a key) says it
 * (`EditorClient.said`), and code reads `why`.
 */

/**
 * What an operation of the editor gives back: what it made (`value`), or why it did not (`why`: words for the person
 * using the editor, "There is a prefab gate already")
 *
 * @beta
 */
export type EditorResult<T = undefined> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly why: string }

/**
 * An operation done, with what it made
 *
 * @beta
 */
export function done(): EditorResult
/**
 * Gives back a done operation with the value it made (`ok: true`)
 *
 * @beta
 */
export function done<T>(value: T): EditorResult<T>
export function done<T>(value?: T): EditorResult<T | undefined> {
	return { ok: true, value }
}

/**
 * An operation not done, and why, in words for the person using the editor
 *
 * @beta
 */
export const refused = (why: string): { readonly ok: false; readonly why: string } => ({ ok: false, why })

/**
 * Why something thrown was, in words: its message
 *
 * @internal
 */
export const whyOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))

/**
 * A mistake of the code that calls the editor, not of the person using it: a target that is not on the map, a prefab
 * that was never read. Thrown, where a refusal is given back (`EditorResult`)
 *
 * @beta
 */
export class EditorError extends Error {
	/** The error's name, `EditorError` */
	override name = 'EditorError'
}
