import type { JSX } from 'solid-js'
import type { Own } from './own'

/*
 * What floats over a game or the page, as data: a tooltip, a toast, a dialog, a menu. The kit shows them
 * (`ui/kit/overlays.ts`, `OverlayRoot`); a game's view says how they look where it wants its own (`GameView.hud.overlays`).
 */

type Side = 'top' | 'bottom' | 'left' | 'right'

/**
 * Where by what it belongs to: a side, and which end of it
 *
 * @beta
 */
export type TipPlacement = Side | `${Side}-start` | `${Side}-end`

/**
 * What a tooltip shows: words, or a function that makes what to show as it shows (so it is up to date): words, an
 * element, or anything Solid draws (`() => <AbilityTip ... />`), which lives while the tooltip does
 *
 * @beta
 */
export type TipContent = string | (() => JSX.Element)

/**
 * How a tooltip shows: a key with it, where by its element, how long the pointer rests first, and with room for more than words
 *
 * @beta
 */
export interface TipOptions {
	/** Key of the tip, shown beside its words: the key that does the same thing */
	key?: string
	/** Where the tip sits by its element, see `TipPlacement` */
	placement?: TipPlacement
	/** Seconds the pointer rests on it first: a third of one when left out */
	delay?: number
	/** With the room and the look of a panel, for a title, costs and a description: a line of words without */
	rich?: boolean
}

/**
 * A tooltip that shows: of what, what it says, and where by it
 *
 * @beta
 */
export interface ShownTip {
	/** The element the tip is for; it is placed by this element */
	target: HTMLElement
	/** What the tip says: words, or an element built by a function */
	content: TipContent
	/** A key to show with it */
	key?: string
	/** Where the tip sits by its target */
	placement: TipPlacement
	/** Whether it is a rich tip, with the room and the look of a panel */
	rich: boolean
}

/**
 * The tones a toast may have: the usual, a good outcome or a bad one
 *
 * @beta
 */
export type Tone = 'default' | 'success' | 'danger'

/**
 * A short message on the screen that goes by itself after a while
 *
 * @beta
 */
export interface Toast {
	/** Unique id of the toast, used to take it away */
	id: string
	/** The words the toast says */
	message: string
	/** How the toast looks: `default`, `success` or `danger` */
	tone: Tone
	/** A button with it, and what it does */
	action?: { label: string; run: () => void }
}

/**
 * A button of a dialog: its label, what pressing it answers and how it looks
 *
 * @beta
 */
export interface DialogButton {
	/** The words on the button */
	label: string
	/** What the dialog's promise gives when this closes it */
	value: string
	/** How the button looks: the usual, the main choice (`primary`) or a risky one (`danger`). `default` when left out */
	variant?: 'default' | 'primary' | 'danger'
}

/**
 * A dialog that is open: its title, words, buttons and the way to answer it
 *
 * @beta
 */
export interface OpenDialog {
	/** Unique id of the open dialog */
	id: number
	/** The dialog's heading */
	title: string
	/** Words shown under the title, above any `body` */
	message?: string
	/** Built into the dialog's body, under the message */
	body?: () => Node
	/** The dialog's buttons, left to right */
	buttons: DialogButton[]
	/** Closes the dialog and answers it with the `value` of the button pressed, or undefined when it was dismissed */
	close: (value: string | undefined) => void
}

/**
 * One line of a menu: its words and what choosing it does
 *
 * @beta
 */
export interface MenuItem {
	/** The words of the line */
	label: string
	/** More of what it does: a tooltip beside it as the pointer rests on it */
	hint?: string
	/** A key it is also on, shown with it */
	key?: string
	/** Does what the line does when it is chosen; nothing when left out */
	run?: () => void
	/** Whether the line is shown but cannot be chosen */
	disabled?: boolean
	/** Whether the line is a risky one, drawn in the danger colour */
	danger?: boolean
	/** A line before it */
	separator?: boolean
	/** A line that is on or off, or the one picked of several: a tick before it while it is, room for one while it is not */
	checked?: boolean
}

/**
 * A menu that is open: where it is, how it is placed and its lines
 *
 * @beta
 */
export interface OpenMenu {
	/** Unique id of the open menu */
	id: number
	/** Where: by an element, or at a point of the screen */
	at: Element | { x: number; y: number }
	/** Where the menu sits by the element or point it is opened at */
	placement: TipPlacement
	/** The menu's lines, top to bottom */
	items: MenuItem[]
}

/**
 * What a tooltip of the game's own is given: the one that shows
 *
 * @beta
 */
export interface OwnTipProps {
	/** The tip that is shown */
	tip: ShownTip
}

/**
 * What a toast of the game's own is given: the one it is, and what takes it away before its time
 *
 * @beta
 */
export interface OwnToastProps {
	/** The toast that is shown */
	toast: Toast
	/** Takes the toast away before its time */
	close: () => void
}

/**
 * What a dialog of the game's own is given: the one that is open (`dialog.close(value)` answers it)
 *
 * @beta
 */
export interface OwnDialogProps {
	/** The dialog that is open, answered with `dialog.close(value)` */
	dialog: OpenDialog
}

/**
 * What a menu of the game's own is given: the one that is open, and what closes it
 *
 * @beta
 */
export interface OwnMenuProps {
	/** The menu that is open */
	menu: OpenMenu
	/** Closes the menu */
	close: () => void
}

/**
 * What floats, as the game draws it (`GameView.hud.overlays`, an app's `overlays`): each kind takes a component or an
 * element of the game's own (`Own`) for its box. Where and when it shows stays the client's: placed by what it is of,
 * the keyboard kept in a dialog, a toast timed. The kit's own look where a kind is left out
 *
 * @beta
 */
export interface OverlayLooks {
	/** The game's own box for tooltips, in place of the kit's */
	tooltip?: Own<OwnTipProps>
	/** The game's own box for toasts, in place of the kit's */
	toast?: Own<OwnToastProps>
	/** The game's own box for dialogs, in place of the kit's */
	dialog?: Own<OwnDialogProps>
	/** The game's own box for menus, in place of the kit's */
	menu?: Own<OwnMenuProps>
}
