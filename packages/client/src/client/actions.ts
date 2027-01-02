import { type Accessor, createSignal } from 'solid-js'
import { inputDevice, isPadCode, padButtonName, padButtonOf } from './pad/device'

/*
 * Actions: what the player's keys and pointer buttons do, by name. An action has the keys it comes with (`default`),
 * and the player's own in their place once they chose some. A key is said by where it is on the keyboard (`KeyQ` is the
 * key right of Tab, whatever the keyboard prints on it), so that a layout moves no key, and shown as the character the
 * player's keyboard makes there.
 *
 * Nothing here knows of a game: `Actions` is made from a list of definitions, fed the events by whoever listens, and
 * asked. A controller's buttons are keys like the others (`Pad:X`), kept and asked apart: an action has those it comes with
 * (`pad`) beside its keys, and the player changes either without the other. The client's own are in `gameActions.ts`; a map editor's are its own list.
 */

/**
 * The keys held with a key or a button
 *
 * @beta
 */
export interface Chord {
	/** Whether Ctrl must be held */
	ctrl?: boolean
	/** Whether Alt (Option) must be held */
	alt?: boolean
	/** Whether Shift must be held */
	shift?: boolean
	/** Whether Meta (Command, the Windows key) must be held */
	meta?: boolean
	/** The button of a controller that must be held, as a code (`Pad:LB`): for a binding of a controller's alone */
	pad?: string
}

/**
 * A key, by where it is on the keyboard (`KeyboardEvent.code`: `KeyQ`, `F8`, `Space`, `ArrowLeft`)
 *
 * @beta
 */
export interface KeyBinding extends Chord {
	/** The key's `KeyboardEvent.code`, naming its place on the keyboard; or a button of a controller (`Pad:X`, see `PAD_BUTTONS`) */
	code: string
}

/**
 * A button of the pointer: 0 the main one (left), 1 the middle one, 2 the other (right), 3 and 4 those on the side
 *
 * @beta
 */
export interface PointerBinding extends Chord {
	/** The pointer button's number: 0 left, 1 middle, 2 right, 3 and 4 the side ones */
	button: number
}

/**
 * What an action is on: a key by its place or a button of the pointer, with the keys held with it
 *
 * @beta
 */
export type Binding = KeyBinding | PointerBinding

/**
 * A binding as it is written: itself, or in words, `'Ctrl+Shift+KeyQ'`, `'F8'`, `'Alt+MouseLeft'`. A letter, a digit or
 * a sign alone is the key that makes it on a QWERTY keyboard (`'Q'` is `KeyQ`, `'Esc'` is `Escape`). A controller's
 * button is `'Pad:X'`, with another held `'Pad:LB+Pad:X'`
 *
 * @beta
 */
export type BindingLike = Binding | string

export const isPointer = (binding: Binding): binding is PointerBinding => 'button' in binding

/**
 * Whether a binding is a button of a controller
 *
 * @beta
 */
export const isPad = (from: BindingLike): boolean => {
	const made = binding(from)
	return !isPointer(made) && isPadCode(made.code)
}

const MOUSE = ['MouseLeft', 'MouseMiddle', 'MouseRight', 'Mouse4', 'Mouse5']

/** The keys of a QWERTY keyboard that make a sign, by the sign */
const SIGNS: Record<string, string> = {
	'`': 'Backquote',
	'-': 'Minus',
	'=': 'Equal',
	'[': 'BracketLeft',
	']': 'BracketRight',
	'\\': 'Backslash',
	';': 'Semicolon',
	"'": 'Quote',
	',': 'Comma',
	'.': 'Period',
	'/': 'Slash',
	' ': 'Space'
}

/** Other names a key goes by */
const NAMED: Record<string, string> = { esc: 'Escape', del: 'Delete', ins: 'Insert', return: 'Enter', spacebar: 'Space' }

/**
 * Where a key written as a letter, a digit, a sign or a name is: its `code`
 *
 * @beta
 */
export function codeOf(key: string): string {
	if (key.length === 1) {
		if (/[a-z]/i.test(key)) return `Key${key.toUpperCase()}`
		if (/\d/.test(key)) return `Digit${key}`
		return SIGNS[key] ?? key
	}
	return NAMED[key.toLowerCase()] ?? key
}

/**
 * A binding from how it is written. One made already is given back as it is
 *
 * @beta
 */
export function binding(from: BindingLike): Binding {
	if (typeof from !== 'string') return from
	const parts = from.length > 1 ? from.split('+').map((part) => part.trim()) : [from]
	const last = parts.pop() || '+'
	const chord: Chord = {}
	for (const part of parts) {
		const held = part.toLowerCase()
		if (held === 'ctrl' || held === 'control') chord.ctrl = true
		else if (held === 'alt' || held === 'option') chord.alt = true
		else if (held === 'shift') chord.shift = true
		else if (held === 'meta' || held === 'cmd' || held === 'win') chord.meta = true
		else if (isPadCode(part)) chord.pad = part
	}
	const button = MOUSE.indexOf(last)
	return button >= 0 ? { ...chord, button } : { ...chord, code: codeOf(last) }
}

/**
 * A binding in words, the one way for each: how it is kept, and how two are told to be the same
 *
 * @internal
 */
export function bindingText(from: BindingLike): string {
	const made = binding(from)
	const key = isPointer(made) ? (MOUSE[made.button] ?? `Mouse${made.button + 1}`) : made.code
	return `${made.pad ? `${made.pad}+` : ''}${made.ctrl ? 'Ctrl+' : ''}${made.alt ? 'Alt+' : ''}${made.shift ? 'Shift+' : ''}${made.meta ? 'Meta+' : ''}${key}`
}

/**
 * Whether two bindings are the same key or button with the same keys held, compared by their text
 *
 * @internal
 */
export const sameBinding = (a: BindingLike, b: BindingLike): boolean => bindingText(a) === bindingText(b)

/** Keys that are held with others: pressed as a key of their own, they are not also held with themselves */
const HELD_KEYS: Record<string, keyof Chord> = {
	ControlLeft: 'ctrl',
	ControlRight: 'ctrl',
	AltLeft: 'alt',
	AltRight: 'alt',
	ShiftLeft: 'shift',
	ShiftRight: 'shift',
	MetaLeft: 'meta',
	MetaRight: 'meta'
}

/** Whether a key is one held with others (Ctrl, Alt, Shift, ⌘): alone, it is a key like any other */
export const isHeldKey = (code: string): boolean => code in HELD_KEYS

/** What an event of the keyboard or the pointer has */
type Pressed = Pick<KeyboardEvent, 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'> & { code?: string; button?: number }

/**
 * What was pressed, as a binding: the key of a keyboard's event, the button of a pointer's, with what was held
 *
 * @beta
 */
export function pressed(event: Pressed): Binding {
	const chord: Chord = {}
	if (event.ctrlKey) chord.ctrl = true
	if (event.altKey) chord.alt = true
	if (event.shiftKey) chord.shift = true
	if (event.metaKey) chord.meta = true
	if (event.code === undefined) return { ...chord, button: event.button ?? 0 }
	const own = HELD_KEYS[event.code]
	if (own) delete chord[own]
	return { ...chord, code: event.code }
}

// ---- how a key is shown

/** What the keys of the player's keyboard make, by their place: as the browser says, or as the keys pressed showed */
const [layout, setLayout] = createSignal<ReadonlyMap<string, string>>(new Map())
/** What the keys of the player's keyboard make, by their place, as far as it is known: another map each time more is */
export const keyboardLayout = layout
let layoutAsked = false
/** Whether the browser told the layout: what it says is not learnt over */
let layoutKnown = false

/**
 * Asks the browser what the player's keyboard makes at each place (`navigator.keyboard.getLayoutMap`, where there is
 * one), once. Where there is none, the keys pressed show it (`learnKey`), each as it is first pressed
 */
export function readLayout(): void {
	if (layoutAsked || typeof navigator === 'undefined') return
	layoutAsked = true
	const keyboard = (navigator as Navigator & { keyboard?: { getLayoutMap?: () => Promise<Iterable<[string, string]>> } }).keyboard
	keyboard
		?.getLayoutMap?.()
		.then((map) => {
			layoutKnown = true
			setLayout(new Map(map))
		})
		// not allowed in this frame, or not there: the keys are shown as a QWERTY keyboard has them
		.catch(() => {})
}

/** A key pressed says what its place makes on this keyboard, where the browser does not tell (see `readLayout`) */
export function learnKey(event: KeyboardEvent): void {
	if (layoutKnown || event.key.length !== 1 || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return
	if (!/^(Key|Digit|Backquote|Minus|Equal|Bracket|Backslash|Semicolon|Quote|Comma|Period|Slash|IntlBackslash)/.test(event.code)) return
	if (event.getModifierState?.('AltGraph')) return
	if (layout().get(event.code) === event.key) return
	setLayout(new Map(layout()).set(event.code, event.key))
}

/**
 * The keyboard as a test or a tool says it is: what each place makes. Nothing given puts it back to unknown
 *
 * @internal
 */
export function setLayoutMap(map?: Iterable<[string, string]>): void {
	layoutKnown = !!map
	layoutAsked = !!map
	setLayout(new Map(map ?? []))
}

const apple = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform ?? '')

/** Keys shown by other words than their `code` */
const KEY_NAMES: Record<string, string> = {
	Escape: 'Esc',
	ArrowLeft: '←',
	ArrowRight: '→',
	ArrowUp: '↑',
	ArrowDown: '↓',
	Backquote: '`',
	Minus: '-',
	Equal: '=',
	BracketLeft: '[',
	BracketRight: ']',
	Backslash: '\\',
	Semicolon: ';',
	Quote: "'",
	Comma: ',',
	Period: '.',
	Slash: '/',
	ControlLeft: 'Ctrl',
	ControlRight: 'Right Ctrl',
	AltLeft: 'Alt',
	AltRight: 'Right Alt',
	ShiftLeft: 'Shift',
	ShiftRight: 'Right Shift',
	Delete: 'Del',
	PageUp: 'Page Up',
	PageDown: 'Page Down'
}

const BUTTON_NAMES = ['Left click', 'Middle click', 'Right click']

/**
 * How a key is shown, by its place: the character the player's keyboard makes there (`KeyQ` is A on a French one),
 * or what a QWERTY keyboard has there until that is known. Read in a component, it follows the layout as it is learnt
 *
 * @beta
 */
export function keyName(code: string): string {
	const pad = padButtonOf(code)
	if (pad) return padButtonName(pad)
	const made = layout().get(code)
	if (made && made.trim()) return made.length === 1 ? made.toUpperCase() : made
	if (code.startsWith('Key') && code.length === 4) return code.slice(3)
	if (code.startsWith('Digit')) return code.slice(5)
	if (code.startsWith('Numpad')) return `Num ${code.slice(6)}`
	if (code === 'MetaLeft' || code === 'MetaRight') return `${code === 'MetaRight' ? 'Right ' : ''}${apple() ? '⌘' : 'Win'}`
	return KEY_NAMES[code] ?? code
}

/**
 * How a binding is shown to the player: `Ctrl + A`, `Alt + Left click`, `LB + X`
 *
 * @beta
 */
export function showBinding(from: BindingLike): string {
	const made = binding(from)
	const key = isPointer(made) ? (BUTTON_NAMES[made.button] ?? `Mouse ${made.button + 1}`) : keyName(made.code)
	return `${made.pad ? `${keyName(made.pad)} + ` : ''}${made.ctrl ? 'Ctrl + ' : ''}${made.alt ? 'Alt + ' : ''}${made.shift ? 'Shift + ' : ''}${made.meta ? (apple() ? '⌘ + ' : 'Win + ') : ''}${key}`
}

// ---- actions

/**
 * An action pressed, or let go of
 *
 * @beta
 */
export interface ActionPress {
	/** The action */
	id: string
	/** Pressed, or (an action that is held, `ActionDef.held`) let go of */
	down: boolean
	/** Whether Shift was held with it, for an action Shift means something to (`ActionDef.shift`) */
	shift: boolean
	/** Which of its bindings it was. None when it was pressed in code (`press`) */
	binding?: Binding
	/** The event, when a key or a button did it */
	event?: KeyboardEvent | PointerEvent | MouseEvent
}

/**
 * Something the keys or the pointer do, by name, with the keys it comes with
 *
 * @beta
 */
export interface ActionDef<C = unknown> {
	/** Its name: `camera.left`, `worker.idle`, `td.sell`. A game's own are best said with the game's name before them */
	id: string
	/** What it is called, on the screen of the keys and the list of what they do */
	label: string
	/** More of what it does, for the list of what the keys do */
	hint?: string
	/** More words it is found by in a search (the editor's Ctrl+K), not shown: what else it might be called */
	words?: string
	/** What it is listed with: `camera`, `selection`, `orders`, `heroes`, `groups`, `interface`, or a heading of the game's own */
	group: string
	/** The keys it comes with. The player's own take their place, all of them */
	default: readonly BindingLike[]
	/** The buttons of a controller it comes with (`'Pad:X'`, `'Pad:LB+Pad:X'`), the player's own in their place */
	pad?: readonly BindingLike[]
	/** It goes on for as long as its key is down (scrolling the view): told when pressed and when let go of, and asked with `held` */
	held?: boolean
	/**
	 * It is done again for as long as its key is held down, as the keyboard repeats it: a step taken back, a brush made
	 * bigger. Once a press, when left out. Not for one that is `held`, which is told when it is let go of
	 */
	repeat?: boolean
	/** It is on a button of the pointer and not on a key: what a click on the map does */
	pointer?: boolean
	/**
	 * What Shift held with it means, in words, for an action it means something to (`after what is already ordered`).
	 * Shift is then no part of its keys: with or without, the action is the same one, and is told (`press.shift`)
	 */
	shift?: string
	/**
	 * When it counts, where that is not always: `hero` (one is selected), `card` (its button is on the command card), or
	 * a word of the game's own. Two actions on one key that count at different times are not in each other's way
	 */
	when?: string
	/** Actions that are one of several (the ten control groups): those next to each other with the same words here are one line of the list of keys */
	family?: string
	/**
	 * What it does, where the client does not already (its own do). False when it is not this action's to do now: the
	 * next action on the same key is asked. For one that is held, called again as it is let go of (`press.down`)
	 */
	run?: (context: C, press: ActionPress) => boolean | void
}

/**
 * What a game says of the actions (`GameView.input.keys.actions`)
 *
 * @beta
 */
export interface GameActions<C = unknown> {
	/** Actions of the game's own, asked before the client's */
	add?: ActionDef<C>[]
	/** The client's it leaves out, by id: a game with no chat, or no control groups (`'group.*'` for all that start so) */
	hide?: string[]
	/** What it changes of the client's, by id: other keys to come with, other words, something else to do */
	change?: Record<string, Partial<ActionDef<C>>>
}

/**
 * The lists put together: the game's own first, then the client's as the game changes them, without those it hides
 *
 * @beta
 */
export function withGameActions<C>(own: readonly ActionDef<C>[], game: GameActions<C> | undefined): ActionDef<C>[] {
	if (!game) return [...own]
	const hidden = (id: string) => !!game.hide?.some((each) => (each.endsWith('*') ? id.startsWith(each.slice(0, -1)) : each === id))
	const added = new Set(game.add?.map((def) => def.id))
	return [
		...(game.add ?? []),
		...own.filter((def) => !hidden(def.id) && !added.has(def.id)).map((def) => (game.change?.[def.id] ? { ...def, ...game.change[def.id] } : def))
	]
}

/**
 * Another action on a key of an action's
 *
 * @beta
 */
export interface SharedKey<C = unknown> {
	/** The other action that has a binding on the same key */
	action: ActionDef<C>
	/** The binding of that action which is the same key */
	binding: Binding
	/** Both count at the same time, so that one of them never gets the key. Otherwise each has it in its own time */
	clash: boolean
}

/**
 * The player's own keys, by action, as they are kept: each binding in words (`bindingText`). Those of a controller are
 * kept beside them, under the action's id and `@pad`, so that changing the one leaves the other as it comes
 *
 * @beta
 */
export type KeptBindings = Record<string, string[]>

const NONE: readonly Binding[] = []
/** What the controller's buttons of an action are kept under */
const ofPad = (id: string) => `${id}@pad`

/**
 * Whether a binding is what was pressed: the same key or button, with the same keys held. Shift aside where it is free
 * (`freeShift`: it means something to the action, or the action is held), and a key that is itself held with others
 * (Alt alone) whatever else is down
 *
 * @internal
 */
export function bindingMatches(bound: Binding, press: Binding, freeShift = false): boolean {
	if (isPointer(bound) ? !isPointer(press) || bound.button !== press.button : isPointer(press) || bound.code !== press.code) return false
	if (!isPointer(bound) && HELD_KEYS[bound.code] && !bound.ctrl && !bound.alt && !bound.shift && !bound.meta) return true
	if (bound.pad !== press.pad) return false
	if (!!bound.ctrl !== !!press.ctrl || !!bound.alt !== !!press.alt || !!bound.meta !== !!press.meta) return false
	return !!bound.shift === !!press.shift || (freeShift && !bound.shift)
}

/** What a button of a controller is, as bindings, in the order they are asked: with each of the others held, then alone */
export const padPresses = (code: string, held: readonly string[]): KeyBinding[] => [...held.map((pad) => ({ code, pad })), { code }]

/** Whether Shift is no part of an action's keys: it means something to it, or it is held (Shift then makes no difference) */
const freeShift = (def: ActionDef<never> | undefined): boolean => !!def && (!!def.shift || !!def.held)

/**
 * The actions of a game (`client.keys`) or a tool: what each is on now, the player's own keys in the place of those
 * it comes with, and which of them an event is. Whoever listens to the keyboard feeds it (`keyDown`, `keyUp`,
 * `release`); the rest asks it (`is`, `held`) or is told (`on`, `ActionDef.run`).
 *
 * What is read (`bindings`, `list`, `key`) are signals: a component that reads one follows it, and other code does
 * with the client's `watch`
 *
 * @beta
 */
export class Actions<C = unknown> {
	private readonly defs = new Map<string, ActionDef<C>>()
	private readonly ordered: ActionDef<C>[] = []
	/** What each action comes with, by what it is kept under: its keys by its id, its controller's buttons by `ofPad` */
	private readonly usual = new Map<string, readonly Binding[]>()
	/** The player's own, as kept */
	private readonly own = createSignal<KeptBindings>({})
	/** Their bindings made, for the ids asked for since they last changed */
	private made = new Map<string, readonly Binding[]>()
	private readonly listeners = new Map<string, Set<(press: ActionPress) => boolean | void>>()
	private readonly changeListeners = new Set<(kept: KeptBindings) => void>()
	/** The held actions that are down, by the key or button that holds each */
	private readonly down = new Map<string, Set<string>>()
	private readonly heldNow = new Set<string>()
	/** What the actions act on (`ActionDef.run`): the client, for a game's. Set by whoever makes it */
	context?: C

	/** Goes up as an action is defined or forgotten, for the list to be read again */
	private readonly defined = createSignal(0)

	/** Every action there is, in the order they are asked */
	readonly list: Accessor<readonly ActionDef<C>[]> = () => (this.defined[0](), this.ordered)

	constructor(defs: readonly ActionDef<C>[]) {
		for (const def of defs) {
			if (this.defs.has(def.id)) continue
			this.defs.set(def.id, def)
			this.ordered.push(def)
			this.comesWith(def)
		}
	}

	private comesWith(def: ActionDef<C>): void {
		this.usual.set(def.id, def.default.map(binding))
		if (def.pad) this.usual.set(ofPad(def.id), def.pad.map(binding))
		else this.usual.delete(ofPad(def.id))
	}

	/** An action, as it is defined */
	def(id: string): ActionDef<C> | undefined {
		return this.defs.get(id)
	}

	/**
	 * One more action, as the game or the tool goes: asked after those there are, or before the one named (`before`).
	 * One of the same id takes that one's place, where it was. The keys the player gave that id are its own again
	 */
	define(def: ActionDef<C>, options: { before?: string } = {}): void {
		const at = this.ordered.findIndex((each) => each.id === def.id)
		if (at >= 0) this.ordered[at] = def
		else {
			const before = options.before === undefined ? -1 : this.ordered.findIndex((each) => each.id === options.before)
			if (before >= 0) this.ordered.splice(before, 0, def)
			else this.ordered.push(def)
		}
		this.defs.set(def.id, def)
		this.comesWith(def)
		this.defined[1]((count) => count + 1)
	}

	/** Takes an action away: its keys do nothing of it any more. The keys the player gave it are kept, should it come back */
	forget(id: string): void {
		const at = this.ordered.findIndex((each) => each.id === id)
		if (at < 0) return
		// what it held is let go of first, while it can still be told
		for (const [by, ids] of [...this.down]) if (ids.has(id)) this.letGo(by)
		this.ordered.splice(at, 1)
		this.defs.delete(id)
		this.usual.delete(id)
		this.usual.delete(ofPad(id))
		this.defined[1]((count) => count + 1)
	}

	/** The keys an action comes with */
	defaults(id: string): readonly Binding[] {
		return this.usual.get(id) ?? NONE
	}

	/**
	 * The keys an action is on now: the player's own, or those it comes with. Also for a name that is no action here but
	 * has keys of the player's (a button of the command card, `card:<its id>`): none until they are set
	 */
	bindings(id: string): readonly Binding[] {
		const own = this.own[0]()[id]
		if (!own) return this.usual.get(id) ?? NONE
		let made = this.made.get(id)
		if (!made) this.made.set(id, (made = own.map(binding)))
		return made
	}

	/** The buttons of a controller an action is on now: the player's own, or those it comes with (`ActionDef.pad`) */
	padBindings(id: string): readonly Binding[] {
		return this.bindings(ofPad(id))
	}

	/** Every key and button an action is on, of the keyboard, the pointer and a controller */
	private all(id: string): readonly Binding[] {
		const pad = this.padBindings(id)
		return pad.length ? [...this.bindings(id), ...pad] : this.bindings(id)
	}

	/** Whether the player set keys of their own for an action, or (no id) for any */
	changed(id?: string): boolean {
		const own = this.own[0]()
		return id === undefined ? Object.keys(own).length > 0 : own[id] !== undefined || own[ofPad(id)] !== undefined
	}

	/**
	 * Puts an action on these keys, in the place of all it was on. None is no key at all. The buttons of a controller stay
	 * as they are: `bindPad` is theirs
	 */
	bind(id: string, bindings: readonly BindingLike[]): void {
		const texts = [...new Set(bindings.map(bindingText))]
		const usual = this.usual.get(id)
		// the same as it comes with: nothing of the player's to keep
		const same = !!usual && usual.length === texts.length && usual.every((each, index) => bindingText(each) === texts[index])
		const own = { ...this.own[0]() }
		if (same) delete own[id]
		else own[id] = texts
		this.set(own, true)
	}

	/** Puts an action on these buttons of a controller, in the place of all it was on. Its keys stay as they are */
	bindPad(id: string, bindings: readonly BindingLike[]): void {
		// (one that comes with none, and has none: nothing to keep)
		if (!bindings.length && !this.usual.has(ofPad(id))) return this.reset(ofPad(id))
		this.bind(ofPad(id), bindings)
	}

	/** One more key for an action, or one more button of a controller */
	add(id: string, added: BindingLike): void {
		if (isPad(added)) this.bindPad(id, [...this.padBindings(id), added])
		else this.bind(id, [...this.bindings(id), added])
	}

	/** One key of an action's less, or one button of a controller */
	remove(id: string, removed: BindingLike): void {
		const left = (all: readonly Binding[]) => all.filter((each) => !sameBinding(each, removed))
		if (isPad(removed)) this.bindPad(id, left(this.padBindings(id)))
		else this.bind(id, left(this.bindings(id)))
	}

	/** Puts an action, or every one, back on the keys it comes with */
	reset(id?: string): void {
		if (id === undefined) return this.set({}, true)
		const own = { ...this.own[0]() }
		delete own[id]
		delete own[ofPad(id)]
		this.set(own, true)
	}

	/** The player's own keys, as plain data: what is kept, and what `load` takes */
	kept(): KeptBindings {
		return this.own[0]()
	}

	/** Puts the player's keys as they were kept. Not told to `onChange`: it is what was kept already */
	load(kept: KeptBindings | undefined): void {
		const own: KeptBindings = {}
		for (const [id, texts] of Object.entries(kept ?? {})) if (Array.isArray(texts)) own[id] = texts.filter((text) => typeof text === 'string')
		this.set(own, false)
	}

	private set(own: KeptBindings, tell: boolean): void {
		this.made = new Map()
		this.own[1](own)
		// a key that held something may be another action's now
		this.release()
		if (tell) for (const listener of this.changeListeners) listener(own)
	}

	/** Told each time the player's keys change, with all of them. Gives back what stops it */
	onChange(listener: (kept: KeptBindings) => void): () => void {
		this.changeListeners.add(listener)
		return () => this.changeListeners.delete(listener)
	}

	/** How a binding is shown to the player */
	show(shown: BindingLike): string {
		return showBinding(shown)
	}

	/** What an action is on, of what the player holds now: the controller's buttons while it was used last, else the keys */
	private shown(id: string): readonly Binding[] {
		return inputDevice() === 'gamepad' ? this.padBindings(id) : this.bindings(id)
	}

	/**
	 * The first key of an action, as shown: for a tooltip, a key cap. Nothing when it has none. While the player holds
	 * a controller (`inputDevice`), its button and not the key
	 */
	key(id: string): string {
		const [first] = this.shown(id)
		return first ? showBinding(first) : ''
	}

	/** Every key of an action, as shown; the controller's buttons while the player holds one */
	keys(id: string): string[] {
		return this.shown(id).map(showBinding)
	}

	/**
	 * The other actions on a key of an action's. `clash` where both count at the same time (see `ActionDef.when`), so
	 * that the one asked first always has the key; the others have it each in its own time, which is said and no fault
	 */
	sharing(id: string): SharedKey<C>[] {
		const def = this.defs.get(id)
		const found: SharedKey<C>[] = []
		if (!def) return found
		for (const mine of this.all(id)) {
			for (const other of this.ordered) {
				if (other.id === id) continue
				// two buttons of the card are on different cards as far as anyone can tell
				if (def.when === 'card' && other.when === 'card') continue
				const overlaps = this.all(other.id).some(
					(theirs) => bindingMatches(mine, theirs, freeShift(def)) || bindingMatches(theirs, mine, freeShift(other))
				)
				if (overlaps) found.push({ action: other, binding: mine, clash: def.when === other.when })
			}
		}
		return found
	}

	/**
	 * What an event pressed, and for a button the same without the keys held that are down as actions of their own (Alt
	 * or ⌘ showing the health bars): a button pressed meanwhile is the button alone, where nothing is on it with that key
	 */
	private presses(event: Pressed): Binding[] {
		const press = pressed(event)
		if (event.code !== undefined) return [press]
		let bare: Binding | undefined
		for (const code of this.down.keys()) {
			const held = HELD_KEYS[code]
			if (!held || !press[held]) continue
			bare ??= { ...press }
			delete bare[held]
		}
		return bare ? [press, bare] : [press]
	}

	/** The actions a press is, of the keyboard or of the pointer */
	private bound(press: Binding, pointer: boolean): ActionDef<C>[] {
		return this.ordered.filter(
			(def) => !!def.pointer === pointer && this.bindings(def.id).some((bound) => bindingMatches(bound, press, freeShift(def)))
		)
	}

	/** Whether an event is an action: its key or button pressed, with what is held as the action has it */
	is(id: string, event: Pressed): boolean {
		const free = freeShift(this.defs.get(id))
		const pointer = event.code === undefined
		for (const press of this.presses(event)) {
			if (this.bindings(id).some((bound) => bindingMatches(bound, press, free))) return true
			// another action's, with the key held: not this one's without it
			if (this.bound(press, pointer).length > 0) return false
		}
		return false
	}

	/** The actions an event is, in the order they are asked */
	match(event: Pressed, pointer = event.code === undefined): ActionDef<C>[] {
		for (const press of this.presses(event)) {
			const found = this.bound(press, pointer)
			if (found.length > 0) return found
		}
		return []
	}

	/** Told when an action is pressed (and let go of, for one that is held). True takes it: the action does nothing else. Gives back what stops it */
	on(id: string, listener: (press: ActionPress) => boolean | void): () => void {
		let listeners = this.listeners.get(id)
		if (!listeners) this.listeners.set(id, (listeners = new Set()))
		listeners.add(listener)
		return () => listeners.delete(listener)
	}

	/** Does an action: who listens is told, then what it does itself. False when it was not its to do now */
	run(def: ActionDef<C>, press: ActionPress): boolean {
		for (const listener of this.listeners.get(def.id) ?? []) if (listener(press) === true) return true
		if (!def.run) return !!this.listeners.get(def.id)?.size
		return def.run(this.context as C, press) !== false
	}

	/** Does an action in code, as its key would: a button of the game's own for it */
	press(id: string, options: { shift?: boolean } = {}): boolean {
		const def = this.defs.get(id)
		return !!def && this.run(def, { id, down: true, shift: !!options.shift })
	}

	/**
	 * A button of a controller pressed (`Pad:X`), with the others held, the last one first: an action on it with one of them
	 * (`Pad:LB+Pad:X`) before one on it alone. True when one took it. `repeat`: it is held, and this is one more of it
	 */
	padDown(code: string, held: readonly string[] = [], repeat = false): boolean {
		for (const press of padPresses(code, held)) {
			const found = this.ordered.filter((def) => this.padBindings(def.id).some((bound) => bindingMatches(bound, press)))
			if (!found.length) continue
			if (repeat) return found.some((def) => def.repeat && !def.held && this.run(def, { id: def.id, down: true, shift: false, binding: press }))
			for (const def of found) {
				const taken = { id: def.id, down: true, shift: false, binding: press }
				if (def.held) {
					if (def.run && def.run(this.context as C, taken) === false) continue
					for (const listener of this.listeners.get(def.id) ?? []) listener(taken)
					this.hold(code, def.id)
					return true
				}
				if (this.run(def, taken)) return true
			}
			// (an action's with what is held: not another's without it)
			return false
		}
		return false
	}

	/** A button of a controller let go of: what it held is over. True when it held something */
	padUp(code: string): boolean {
		return this.letGo(code)
	}

	/**
	 * What a button of a controller is with the others held, as a binding: with one of them where an action is on the two
	 * (the last one pressed first), else alone
	 */
	padPress(code: string, held: readonly string[] = []): KeyBinding {
		const all = padPresses(code, held)
		return all.find((press) => this.ordered.some((def) => this.padBindings(def.id).some((bound) => bindingMatches(bound, press)))) ?? { code }
	}

	/** Whether a button of a controller, with the others held, is an action */
	isPadAction(id: string, code: string, held: readonly string[] = []): boolean {
		const press = this.padPress(code, held)
		return this.padBindings(id).some((bound) => bindingMatches(bound, press))
	}

	/** Whether an action that is held is down now */
	held(id: string): boolean {
		return this.heldNow.has(id)
	}

	/**
	 * A key pressed: the first action it is that takes it does it. True when one did (the key is then the game's, not the
	 * page's). A key held down that repeats does nothing again but what says it repeats (`ActionDef.repeat`), and stays
	 * the game's. `among` asks only the actions it says yes to: for one who asks some of them before something else
	 * has the key, and the rest after
	 */
	keyDown(event: KeyboardEvent, among?: (def: ActionDef<C>) => boolean): boolean {
		learnKey(event)
		const matched = this.match(event, false)
		const found = among ? matched.filter(among) : matched
		const press = pressed(event)
		if (event.repeat) {
			for (const def of found) {
				if (def.repeat && !def.held && this.run(def, { id: def.id, down: true, shift: event.shiftKey, binding: press, event })) return true
			}
			return found.length > 0
		}
		for (const def of found) {
			const taken = { id: def.id, down: true, shift: event.shiftKey, binding: press, event }
			if (def.held) {
				if (def.run && def.run(this.context as C, taken) === false) continue
				for (const listener of this.listeners.get(def.id) ?? []) listener(taken)
				this.hold(event.code, def.id)
				return true
			}
			if (this.run(def, taken)) return true
		}
		return false
	}

	/** A key let go of: what it held is over. True when it held something */
	keyUp(event: KeyboardEvent): boolean {
		return this.letGo(event.code, event)
	}

	/** Marks a held action as down, by the key or button that holds it: what its own listener does for a pointer's button */
	hold(by: string, id: string): void {
		let ids = this.down.get(by)
		if (!ids) this.down.set(by, (ids = new Set()))
		ids.add(id)
		this.heldNow.add(id)
	}

	/** What a key or button held is over */
	letGo(by: string, event?: KeyboardEvent | PointerEvent): boolean {
		const ids = this.down.get(by)
		if (!ids) return false
		this.down.delete(by)
		for (const id of ids) {
			// still held by another of its keys
			if ([...this.down.values()].some((others) => others.has(id))) continue
			this.heldNow.delete(id)
			const def = this.defs.get(id)
			const press = { id, down: false, shift: !!event?.shiftKey, event }
			def?.run?.(this.context as C, press)
			for (const listener of this.listeners.get(id) ?? []) listener(press)
		}
		return true
	}

	/** Everything held is let go of: the window lost the keyboard, the player's hands were taken off */
	release(): void {
		for (const by of [...this.down.keys()]) this.letGo(by)
	}
}
