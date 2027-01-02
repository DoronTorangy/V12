import { type Accessor, createSignal, untrack } from 'solid-js'

/*
 * What a controller's buttons are called and how they are shown, and which device the player used last. Names alone: what
 * reads the controllers is `reader.ts`. The buttons are the browser's standard ones (the Gamepad API's `standard` mapping), named as
 * an Xbox controller has them, by their place: `Pad:A` is the lowest of the four whatever is printed on it.
 */

/**
 * The buttons of a controller by name, in the order the browser counts them
 *
 * @beta
 */
export const PAD_BUTTONS = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'LS', 'RS', 'Up', 'Down', 'Left', 'Right', 'Guide'] as const

/**
 * A button of a controller: the four by their place (`A` the lowest, `B` the right, `X` the left, `Y` the upper), the
 * shoulders (`LB`, `RB`) and the triggers under them (`LT`, `RT`), the two small ones, the sticks pressed, the cross
 *
 * @beta
 */
export type PadButton = (typeof PAD_BUTTONS)[number]

/** How a button of a controller is written as a key (`KeyBinding.code`): `Pad:X` */
const PREFIX = 'Pad:'

/**
 * A button of a controller as the code of a key: what a binding of it has (`Pad:X`)
 *
 * @beta
 */
export const padCode = (button: PadButton): string => PREFIX + button

/**
 * Whether the code of a key is a button of a controller
 *
 * @beta
 */
export const isPadCode = (code: string): boolean => code.startsWith(PREFIX)

/** The button a code is of. Nothing for a key of the keyboard */
export const padButtonOf = (code: string): PadButton | undefined => (isPadCode(code) ? (code.slice(PREFIX.length) as PadButton) : undefined)

/**
 * What the player holds: the keyboard and the mouse, or a controller
 *
 * @beta
 */
export type InputDevice = 'keyboard' | 'gamepad'

/**
 * Whose signs a controller's buttons are shown with: an Xbox one's, a PlayStation one's, or plain ones
 *
 * @beta
 */
export type PadKind = 'xbox' | 'playstation' | 'generic'

const [device, setDevice] = createSignal<InputDevice>('keyboard')
/**
 * What the player used last. A signal: what shows keys shows the controller's while it is that
 *
 * @beta
 */
export const inputDevice: Accessor<InputDevice> = device
const hearing = new Set<(device: InputDevice) => void>()
/** Says what was used last: who listens is told where it is another */
export function sayDevice(now: InputDevice): void {
	if (now === untrack(device)) return
	setDevice(now)
	for (const listener of [...hearing]) listener(now)
}
/**
 * Called each time the player goes from the keyboard to the controller, or back. Gives back what stops it
 *
 * @beta
 */
export function onInputDevice(listener: (device: InputDevice) => void): () => void {
	hearing.add(listener)
	return () => hearing.delete(listener)
}

const [found, setFound] = createSignal<PadKind>('xbox')
const [asked, setAsked] = createSignal<PadKind | 'auto'>('auto')
/**
 * Whose signs the buttons are shown with now: the controller's own, or what the player chose (the setting `padSigns`)
 *
 * @beta
 */
export const padKind: Accessor<PadKind> = () => (asked() === 'auto' ? found() : (asked() as PadKind))
export const sayPadKind = (kind: PadKind): void => void setFound(kind)
/** The player's own choice of signs, in the place of the controller's */
export const choosePadKind = (kind: PadKind | 'auto'): void => void setAsked(kind)

/** Whose a controller is, by what it calls itself (`Gamepad.id`): its maker's number, or its name */
export function padKindOf(id: string): PadKind {
	if (/054c|playstation|dualshock|dualsense|^wireless controller/i.test(id)) return 'playstation'
	if (/045e|xbox|xinput/i.test(id)) return 'xbox'
	return 'generic'
}

/** What is written on the buttons, where it is not the name they go by here */
const WORDS: Record<PadKind, Partial<Record<PadButton, string>>> = {
	xbox: { Back: 'View', Start: 'Menu' },
	playstation: {
		...{ A: '✕', B: '○', X: '□', Y: '△', LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2', LS: 'L3', RS: 'R3' },
		...{ Back: 'Create', Start: 'Options', Guide: 'PS' }
	},
	generic: { Back: 'Select' }
}
const CROSS: Partial<Record<PadButton, string>> = { Up: '✚↑', Down: '✚↓', Left: '✚←', Right: '✚→' }

/**
 * How a button is written to the player, by the controller they hold: `X`, `□`, `✚↑`
 *
 * @beta
 */
export const padButtonName = (button: PadButton, kind: PadKind = padKind()): string => CROSS[button] ?? WORDS[kind][button] ?? button
