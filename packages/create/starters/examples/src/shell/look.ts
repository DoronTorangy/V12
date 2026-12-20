/**
 * What an example is on the client's side (`ExampleLook`): how it changes the game's look, the controls listed beside
 * it, and what it does once its game is drawn. A category's `looks.ts` gives them by the example's id. Types alone of
 * the client here: this file is part of the list's page, which carries none of the client's code
 */
import type { GameClientApi, GameView } from '@v12-engine/client'

/**
 * A control beside an example: a button, an on and off, a slider or a choice. Each runs with the example's client, and
 * says what it does (`hint`): shown under the controls while the pointer is over it, and as its tooltip
 */
export type ExampleControl =
	| { kind: 'button'; label: string; hint: string; run: (client: GameClientApi) => void }
	| { kind: 'toggle'; label: string; hint: string; value: boolean; set: (client: GameClientApi, on: boolean) => void }
	| {
			kind: 'slider'
			label: string
			hint: string
			min: number
			max: number
			step?: number
			value: number
			set: (client: GameClientApi, value: number) => void
	  }
	| { kind: 'select'; label: string; hint: string; options: readonly string[]; value: string; set: (client: GameClientApi, value: string) => void }
	| { kind: 'text'; label: string; hint?: string; text: (client: GameClientApi) => string }

/** An example's own on the client's side */
export interface ExampleLook {
	/** The game's look for this example: units, abilities, the HUD, renderers of its own over the game's */
	view?: (view: GameView<any>) => GameView<any>
	/** Its controls, listed under its summary */
	controls?: readonly ExampleControl[]
	/**
	 * Called once its game is drawn, with the client: the camera put where it should look, a unit selected, a light
	 * added. Returns what undoes it as the example is left, when anything needs to be
	 */
	ready?: (client: GameClientApi) => void | (() => void)
}

/** What a category's `looks.ts` gives: its examples' looks by id, and what its examples all need of the game's look */
export interface CategoryLooks {
	looks?: Readonly<Record<string, ExampleLook>>
	/** Laid over the whole game's look once (its units', abilities' and effects' looks), before any example's own */
	view?: (view: GameView<any>) => GameView<any>
}

/** A button, and what pressing it does */
export const button = (label: string, run: (client: GameClientApi) => void, hint: string): ExampleControl => ({ kind: 'button', label, run, hint })
/** An on and off, `value` at first, and what it turns on */
export const toggle = (label: string, value: boolean, set: (client: GameClientApi, on: boolean) => void, hint: string): ExampleControl => ({
	kind: 'toggle',
	label,
	value,
	set,
	hint
})
/** A slider from `min` to `max`, `value` at first */
export const slider = (
	label: string,
	range: { min: number; max: number; step?: number; value: number },
	set: (client: GameClientApi, value: number) => void,
	hint: string
): ExampleControl => ({ kind: 'slider', label, ...range, set, hint })
/** A choice of `options`, `value` at first */
export const select = (
	label: string,
	options: readonly string[],
	value: string,
	set: (client: GameClientApi, value: string) => void,
	hint: string
): ExampleControl => ({ kind: 'select', label, options, value, set, hint })
/** A line of text kept up to date (twice a second), and what it counts when that is not plain from its label */
export const readout = (label: string, text: (client: GameClientApi) => string, hint?: string): ExampleControl => ({
	kind: 'text',
	label,
	text,
	...(hint && { hint })
})
