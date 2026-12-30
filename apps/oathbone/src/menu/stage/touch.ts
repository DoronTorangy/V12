/**
 * What a thing that can be pressed keeps of the pointer and the keys: whether the pointer is over it, a button is held on it,
 * the keys are on it; how lit it is for that and how far pressed in, eased; and its sounds. Its copies hear the pointer
 * through the client's kit (`KitCopy.on`); the page's list of plain buttons reaches it through the stage
 */
import type { KitCopy, KitHit } from '@v12-engine/client'
import { ease } from './motion'
import type { Stage } from './stage'

/** What a thing is made of, as its press sounds */
export type Stuff = 'wood' | 'stone' | 'iron' | 'page'
const PRESS: Record<Stuff, string> = { wood: 'press-wood', stone: 'press-stone', iron: 'press-iron', page: 'page' }

export interface TouchOptions {
	stuff?: Stuff
	/** Seconds its press is played before its control runs: the knock seen before the menu goes */
	delay?: number
	/** The pointer came over it, or the keys' focus on it */
	lit?(): void
	/** It was pressed: with the hit where the pointer pressed it, without from the keys */
	pressed?(hit?: KitHit): void
	/** A button held on it is dragged: for a thing that is slid or turned. With it, letting go runs nothing by itself */
	dragged?(hit: KitHit, event: PointerEvent): void
}

export class Touch {
	over = false
	held = false
	focused = false
	/** How lit it is, 0 to 1 */
	glow = 0
	/** How far pressed in, 0 to 1 */
	sink = 0
	private waiting: number | undefined

	constructor(
		private readonly stage: Stage,
		readonly id: string,
		private readonly options: TouchOptions = {}
	) {}

	/** Whether it can be pressed now */
	get can(): boolean {
		return this.stage.can(this.id)
	}

	/** Whether the pointer or the keys are on it, and it can be pressed */
	get lit(): boolean {
		return (this.over || this.focused) && this.can
	}

	/** A copy of the thing hears the pointer for it */
	listen(copy: KitCopy): void {
		const { options } = this
		copy.on({
			cursor: 'var(--vg-cursor-press)',
			enter: () => {
				this.over = true
				if (this.can) this.light()
			},
			leave: () => {
				this.over = false
				// (what is slid is held until the button is let go, wherever the hand is by then)
				if (!options.dragged) this.held = false
			},
			down: (hit, event) => {
				if (!this.can) return
				this.held = true
				options.dragged?.(hit, event)
			},
			move: (hit, event) => {
				if (this.held) options.dragged?.(hit, event)
			},
			up: () => void (this.held = false),
			click: (hit) => {
				if (!options.dragged) this.press(hit)
			}
		})
	}

	private light(): void {
		this.stage.sound('hover', 0.7)
		this.options.lit?.()
	}

	focus(on: boolean): void {
		if (on && !this.focused && this.can) this.light()
		this.focused = on
	}

	/** Pressed: its sound, its own move, and after that its control */
	press(hit?: KitHit): void {
		if (!this.can || this.waiting !== undefined) return
		this.stage.sound(PRESS[this.options.stuff ?? 'wood'])
		this.options.pressed?.(hit)
		const delay = this.stage.still ? 0 : (this.options.delay ?? 0)
		this.waiting = this.stage.time + delay
	}

	frame(dt: number): void {
		this.glow = ease(this.glow, this.lit ? 1 : 0, 9, dt)
		this.sink = ease(this.sink, this.held ? 1 : 0, this.held ? 26 : 12, dt)
		if (this.waiting !== undefined && this.stage.time >= this.waiting) {
			this.waiting = undefined
			this.stage.run(this.id)
		}
	}
}
