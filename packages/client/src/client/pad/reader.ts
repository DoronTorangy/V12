import { type Accessor, createSignal } from 'solid-js'
import { inputDevice, PAD_BUTTONS, type PadButton, padCode, padKindOf, sayDevice, sayPadKind } from './device'
import { STICK_FEEL, type Stick, type StickFeel, stickOf } from './sticks'

/*
 * The controllers of the page, read through the browser's Gamepad API once a frame. The API has no events but for a
 * controller coming and going, so presses are found here by looking: what was up and is down now. There is one of these
 * for the page (`pads`), as there is one pair of hands: every game and menu of it hears the same one. With no controller
 * there is nothing of it but two listeners: no frame asks for anything.
 *
 * Who hears a press: whoever listens, in the order of `first`, until one takes it. Who took it is told of it let go of too,
 * and nobody else is: a button that closed a menu does not fire as it comes up again in the game.
 */

/**
 * A button of a controller pressed, held or let go of
 *
 * @beta
 */
export interface PadPress {
	/** Which */
	button: PadButton
	/** The same as the code of a key (`Pad:X`) */
	code: string
	/** Pressed, or let go of */
	down: boolean
	/** It is held, and this is one more of it, as a keyboard repeats a key */
	repeat: boolean
	/** The others that are down, as codes, the last one pressed first: what a chord is made of */
	held: readonly string[]
	/** How many seconds it has been down */
	seconds: number
}

/**
 * Hears the buttons. True takes the press: nobody after hears it, and this one is told of it let go of
 *
 * @beta
 */
export type PadListener = (press: PadPress) => boolean | void

/** Share of its way from which a trigger is a button pressed, and under which it is let go of: apart, so that it does not chatter */
const TRIGGER = { on: 0.4, off: 0.25 }
/** Seconds a button is held before it repeats, and between two repeats */
export const REPEATS = { after: 0.4, every: 0.11 }
/** How far a stick goes for the player to be taken as holding the controller: one that only drifts says nothing */
const MEANT = 0.45

interface Down {
	since: number
	repeated: number
	owner?: PadListener
	/** It was down before anyone could hear it pressed (the page had no focus): it is nobody's until it comes up */
	stale?: boolean
}

interface Listening {
	listener: PadListener
	first: number
}

/**
 * The controllers of the page (`pads`): the sticks and buttons as they are this frame, who hears them, and what was used last
 *
 * @beta
 */
export class Pads {
	/** The left stick, to the right and down: at rest 0, pushed all the way 1 long */
	readonly left: Stick = { x: 0, y: 0 }
	/** The right stick */
	readonly right: Stick = { x: 0, y: 0 }
	/** How the sticks are read: changed in place, for a player's own dead zone */
	readonly feel: StickFeel = { ...STICK_FEEL }
	/** Whether the controller may shake */
	shakes = true

	private readonly count = createSignal(0)
	/** Whether there is a controller. A signal */
	readonly connected: Accessor<boolean> = () => this.count[0]() > 0

	private readonly downs = new Map<PadButton, Down>()
	private listening: Listening[] = []
	private readonly frames = new Set<(dt: number) => void>()
	private users = 0
	private undo: (() => void)[] = []
	private loop = 0
	private last = -1
	/** The one used last, where there are several */
	private active = -1
	private away = false

	/**
	 * Has the page's controllers read for as long as somebody needs them: what it gives back says they do not any more.
	 * A game and an app of scenes do it themselves
	 */
	use(): () => void {
		if (this.users++ === 0) this.install()
		let done = false
		return () => {
			if (done) return
			done = true
			if (--this.users === 0) this.uninstall()
		}
	}

	private install(): void {
		if (typeof window === 'undefined') return
		const on = <K extends keyof WindowEventMap>(type: K, run: (event: WindowEventMap[K]) => void, options?: AddEventListenerOptions) => {
			window.addEventListener(type, run, options)
			this.undo.push(() => window.removeEventListener(type, run, options))
		}
		on('gamepadconnected', () => this.recount())
		on('gamepaddisconnected', () => this.recount())
		on('blur', () => {
			this.away = true
			this.release()
		})
		on('focus', () => (this.away = false))
		// the keyboard or the mouse used: the player put the controller down. (What the controller itself does on the page, as
		// the browser would for a hand, is no hand's: `acting`. And a mouse that lies still moves as the page does under it)
		const hands = (event: Event) => {
			if (this.acting || inputDevice() === 'keyboard') return
			if (event instanceof MouseEvent && event.type === 'pointermove' && Math.abs(event.movementX) + Math.abs(event.movementY) < 2) return
			sayDevice('keyboard')
		}
		for (const type of ['keydown', 'pointerdown', 'pointermove', 'wheel'] as const) on(type, hands, { capture: true, passive: true })
		this.recount()
	}

	private uninstall(): void {
		this.release()
		for (const undo of this.undo.splice(0)) undo()
		cancelAnimationFrame(this.loop)
		this.loop = 0
		this.count[1](0)
		sayDevice('keyboard')
	}

	/** What the browser has now. (It gives the same place for one that is gone: nothing in it) */
	private found(): Gamepad[] {
		// (not allowed in this frame: as if there were none)
		try {
			return [...(navigator.getGamepads?.() ?? [])].filter((pad): pad is Gamepad => !!pad?.connected)
		} catch {
			return []
		}
	}

	private recount(): void {
		const there = this.found()
		this.count[1](there.length)
		if (!there.some((pad) => pad.index === this.active)) {
			this.release()
			this.active = there[0]?.index ?? -1
			if (there[0]) sayPadKind(padKindOf(there[0].id))
		}
		if (!there.length) sayDevice('keyboard')
		else if (!this.loop) this.loop = requestAnimationFrame(this.turn)
	}

	/** The page's own turn, for its menus: a game's frame that read them already leaves this one nothing to do */
	private readonly turn = (at: number): void => {
		this.loop = this.count[0]() > 0 ? requestAnimationFrame(this.turn) : 0
		this.poll(at)
	}

	/**
	 * Reads the controllers and tells who listens, once for a frame: asked again with the same time, it does nothing. A
	 * game asks at the start of its frame, so that what is pressed is in this frame's orders
	 */
	poll(at: number = frameTime()): void {
		if (at === this.last || this.count[0]() === 0) return
		const dt = this.last < 0 ? 0 : Math.min((at - this.last) / 1000, 0.1)
		this.last = at
		if (this.away) return
		const there = this.found()
		const pad = this.pick(there)
		if (!pad) return this.recount()
		stickOf(pad.axes[0] ?? 0, pad.axes[1] ?? 0, this.feel, this.left)
		stickOf(pad.axes[2] ?? 0, pad.axes[3] ?? 0, this.feel, this.right)
		if (Math.hypot(this.left.x, this.left.y) > MEANT || Math.hypot(this.right.x, this.right.y) > MEANT) sayDevice('gamepad')
		for (let i = 0; i < PAD_BUTTONS.length; i++) {
			const button = PAD_BUTTONS[i]
			const was = this.downs.get(button)
			const now = isDown(pad.buttons[i], button === 'LT' || button === 'RT', !!was)
			if (now && !was) this.press(button, at)
			else if (!now && was) this.let(button, was, at)
			else if (was && !was.stale) this.again(button, was, at)
		}
		for (const frame of [...this.frames]) frame(dt)
	}

	/** The controller that is listened to: another one with a button down takes its place */
	private pick(there: readonly Gamepad[]): Gamepad | undefined {
		const now = there.find((pad) => pad.index === this.active)
		if (there.length < 2 || now?.buttons.some(({ pressed }) => pressed)) return now
		const other = there.find((pad) => pad !== now && pad.buttons.some(({ pressed }) => pressed))
		if (!other) return now
		this.release()
		this.active = other.index
		sayPadKind(padKindOf(other.id))
		return other
	}

	private press(button: PadButton, at: number): void {
		const held = this.heldBut(button)
		const down: Down = { since: at, repeated: at }
		this.downs.set(button, down)
		sayDevice('gamepad')
		const press: PadPress = { button, code: padCode(button), down: true, repeat: false, held, seconds: 0 }
		for (const { listener } of [...this.listening])
			if (listener(press)) {
				// (let go of by what it did: a game that ended, the page that lost the focus)
				if (this.downs.get(button) === down) down.owner = listener
				return
			}
	}

	private again(button: PadButton, down: Down, at: number): void {
		const first = down.repeated === down.since
		if (!down.owner || at - down.repeated < (first ? REPEATS.after : REPEATS.every) * 1000) return
		down.repeated = at
		down.owner({ button, code: padCode(button), down: true, repeat: true, held: this.heldBut(button), seconds: (at - down.since) / 1000 })
	}

	private let(button: PadButton, down: Down, at: number): void {
		this.downs.delete(button)
		down.owner?.({ button, code: padCode(button), down: false, repeat: false, held: this.heldBut(button), seconds: (at - down.since) / 1000 })
	}

	private heldBut(button: PadButton): string[] {
		return [...this.downs]
			.filter(([each, { stale }]) => each !== button && !stale)
			.map(([each]) => padCode(each))
			.reverse()
	}

	/** Whether a button is down now */
	down(button: PadButton): boolean {
		const down = this.downs.get(button)
		return !!down && !down.stale
	}

	/** Everything is let go of: the page lost the focus, the controller went. What is still down is heard again once it came up */
	release(): void {
		const at = this.last
		for (const [button, down] of [...this.downs]) {
			this.let(button, down, at)
			this.downs.set(button, { since: at, repeated: at, stale: true })
		}
		this.left.x = this.left.y = this.right.x = this.right.y = 0
	}

	/** Hears the buttons, before those with a smaller `first`. Gives back what stops it */
	listen(listener: PadListener, first = 0): () => void {
		const each = { listener, first }
		this.listening = [...this.listening, each].sort((a, b) => b.first - a.first)
		return () => (this.listening = this.listening.filter((other) => other !== each))
	}

	/** Called each time the controllers were read, with the seconds since the last: for the sticks. Gives back what stops it */
	onFrame(frame: (dt: number) => void): () => void {
		this.frames.add(frame)
		return () => this.frames.delete(frame)
	}

	/** Whether what happens on the page now is the controller's doing (a button it pressed), and no hand's on the mouse or the keys */
	acting = false

	/** Does something to the page for the controller: what comes of it is not taken for the mouse or the keyboard */
	act<T>(run: () => T): T {
		const was = this.acting
		this.acting = true
		try {
			return run()
		} finally {
			this.acting = was
		}
	}

	/**
	 * Shakes the controller, where it can and the player lets it: `strong` the heavy slow motor and `weak` the light
	 * quick one, 0 to 1, for so many seconds. Nothing while the keyboard is used
	 */
	rumble({ strong = 0, weak = 0, seconds = 0.15 }: { strong?: number; weak?: number; seconds?: number }): void {
		if (!this.shakes || inputDevice() !== 'gamepad') return
		const pad = this.found().find(({ index }) => index === this.active)
		void pad?.vibrationActuator
			?.playEffect?.('dual-rumble', { duration: seconds * 1000, strongMagnitude: Math.min(strong, 1), weakMagnitude: Math.min(weak, 1) })
			// (one that cannot says so)
			?.catch(() => {})
	}
}

/** The time of the frame under way, the same to all who ask in it */
const frameTime = (): number => Number(document.timeline?.currentTime ?? performance.now())

/** Whether a button is pressed: a trigger by how far it is pulled, with room between on and off */
function isDown(button: GamepadButton | undefined, trigger: boolean, was: boolean): boolean {
	if (!button) return false
	if (!trigger) return button.pressed
	// (some are told as a button alone, with no way between)
	return button.value > (was ? TRIGGER.off : TRIGGER.on) || (button.pressed && button.value === 0)
}

/**
 * The controllers of the page
 *
 * @beta
 */
export const pads = new Pads()
