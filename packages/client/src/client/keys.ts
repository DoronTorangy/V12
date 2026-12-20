/**
 * Whose a key pressed is. A game takes the keyboard from the window, as it must (the canvas rarely has the focus), but
 * the page it is in has keys of its own: a text field of the page, a game next to it, the browser's own (F5, Ctrl+R).
 */

/**
 * Whether the key goes into something being typed in: a text field, a text area, a list to pick from, or anything
 * editable (`contenteditable`). A game's keys are letters too, and are not taken from there
 *
 * @beta
 */
export function isTyping(target: EventTarget | null): boolean {
	if (!(target instanceof HTMLElement)) return false
	if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true
	if (target instanceof HTMLInputElement) return !NOT_TYPED.has(target.type)
	return target.isContentEditable
}

/** Inputs that take no text: a key on them is not typing */
const NOT_TYPED = new Set(['button', 'checkbox', 'radio', 'range', 'color', 'file', 'image', 'reset', 'submit'])

/**
 * Whether a key is for what is in `root` (a game, the map editor): pressed with the focus inside it, or with the focus
 * nowhere in particular (the page itself). With the focus on something else of the page, it is that one's; and on
 * something marked `data-own-keys` (a view of its own: a panel's stage), it is that one's too
 *
 * @beta
 */
export function keyIsFor(event: Event, root: Element): boolean {
	const { target } = event
	if (!(target instanceof Node)) return true
	if (target === document.body || target === document.documentElement || target === document) return true
	// a view of its own inside it (a panel's 3D stage) has its keys to itself: its arrows turn its camera, not the root's
	if (target instanceof Element && target.closest('[data-own-keys]')) return false
	return root.contains(target)
}

/**
 * Whether a key is the map editor's: pressed anywhere in its element (the `data-vg` one around its scene: its panels,
 * the Inspector's buttons, the scene) or with the focus nowhere in particular, and not typed into a field, where undo
 * and the rest are the field's own
 */
export function keyIsForEditor(event: KeyboardEvent, scene: Element): boolean {
	return !isTyping(event.target) && keyIsFor(event, scene.closest('[data-vg]') ?? scene.parentElement ?? scene)
}

/**
 * Whether a key is one the browser or the system keeps for itself: with Ctrl or ⌘ (reload, copy, a new tab), or a
 * function key the browser has a use for (reload, full screen, its tools). A game that holds the keyboard for a while
 * (a cinematic, the layout of its HUD being edited) lets these through
 *
 * @internal
 */
export const isBrowserKey = (event: KeyboardEvent): boolean => event.ctrlKey || event.metaKey || BROWSER_KEYS.has(event.key)

const BROWSER_KEYS = new Set(['F5', 'F11', 'F12'])
