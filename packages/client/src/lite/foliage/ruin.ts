/**
 * Ruined grass on the screen (`FoliageLook.ruined`; the client's `foliageRuin.ts` less Babylon), drawn from the state
 * texture (`FoliageStateTexture`) by a piece of the grass's vertex shader of its own (`wgsl.ts`: `ruinWgsl`). What each
 * state the rules say looks like (`FOLIAGE_STATE`): flattened (laid over, browned), cut (stubble), burnt (black, short,
 * ragged), growing (its height easing up over the time the rules said, worked out in the shader from when it started:
 * the texel's `time` and `spare`), burning (charred from the tip down over the time its style burns, the edge
 * glowing). Nothing is sent a frame: a cell whose time is up on this screen has its `spare` set to 0.
 *
 * How each style looks ruined is in two rows of the style table (`writeRuinRows`), read only by copies whose cell is
 * ruined. Under what is cut and what is burnt the ground is painted as the look says (`RuinPaints`: ash under the
 * burnt where it says nothing, fading as it grows back, as dark as `fire.scorch` says).
 */
import { FOLIAGE_STATE } from '@v12-engine/engine'
import { type FoliageRuined, opacityOf } from '#client/client/foliageLook'
import type { Rgb } from '#client/client/render/kit'
import type { CellLayerContext, CellLayerFrame, CellLayerView } from './context'
import { groundPaint, type GroundPaintLook } from './groundPaint'
import { FOLIAGE_STATE_CHANNEL, FOLIAGE_STYLE_ROW, type FoliageStateTexture, type FoliageStyleTable } from './textures'

/** How tall cut grass stands, of its height, where the look does not say (`FoliageRuined.stubble`) */
const STUBBLE = 0.15
/** The colour crushed grass turns towards: a dry brown */
const CRUSHED: Rgb = [0.5, 0.42, 0.22]
/** The colour of what is burnt: near black */
const BURNT: Rgb = [0.05, 0.045, 0.04]
/** Seconds a cell first seen growing is taken to grow over, half of it gone already: the rules' own is not told then */
const SEEN_GROWING = 10
/** The shader's clock goes round in so many seconds: a whole number of every length of a step of growing (`growUnit`) */
const CLOCK_ROUND = 32768
/**
 * Milliseconds past its time a burning cell is marked burnt out on this screen: by then the rules have said it is
 * burnt where the player sees it (nothing written), and only one out of sight is marked
 */
const BURN_SLACK = 1500

/**
 * Seconds a cell of a style burns where the rules say nothing (`FoliageStyleDef.burns`)
 */
export const BURNS = 6

/**
 * How long a cell takes to grow, as the step of it a texel's byte holds (`spare`): 1 to 255, each a sixteenth of a
 * doubling over a quarter of a second (255: about four and a half hours). 0 is kept for grown
 */
export const growStep = (seconds: number): number => Math.max(1, Math.min(255, Math.round(16 * Math.log2(Math.max(seconds, 0.25) / 0.25))))

/**
 * The seconds a step of growing is (`growStep`)
 */
export const growOver = (step: number): number => 0.25 * 2 ** (step / 16)

/**
 * How long a step of the clock is for a cell growing over a step (`growStep`), in seconds: a power of two that a 64th
 * to a 128th of the time is, so that 256 of them are at least twice the time, and every one goes into `CLOCK_ROUND`
 */
export const growUnit = (step: number): number => 2 ** (Math.floor((step + 15) / 16) - 9)

/** The clock as the shader reads it, of the part's milliseconds */
const clockOf = (ms: number): number => (ms / 1000) % CLOCK_ROUND

/** The step of the shader's clock something began at, `gone` seconds before `ms`, in its steps (`unit` seconds): 0 to 255 */
const stampOf = (ms: number, gone: number, unit: number): number => (((Math.floor((clockOf(ms) - gone) / unit) % 256) + 256) % 256) | 0

/**
 * What the screen keeps of ruined grass besides the state texture: the clock and the look the shader is handed
 * (`uniforms`), and the cells growing, by when they are done on this screen (to be shown grown from then)
 */
export class FoliageRuinView {
	/** The shader's: the clock (seconds, round `CLOCK_ROUND`), then the glow of the burning edge (red, green, blue, times how bright) */
	readonly uniforms = new Float32Array(8)
	/** The cells growing, in the order they are done (milliseconds of the part's clock), with what their texel says (`time | spare << 8`) */
	private ends: number[] = []
	private cells: number[] = []
	private marks: number[] = []
	private head = 0

	constructor(private readonly state: FoliageStateTexture) {}

	/**
	 * Cells' states told (`layState`): those growing stamped with when they started and how long they take, `over`
	 * seconds as the rules said, or half of a default for what was not said (first seen, or as the part is made); those
	 * burning with when they caught and how long their style burns (`burns`, by the cell: the rules' `burns`), half of it
	 * gone where they came into sight burning (`seen`) or as the part is made (all of them told)
	 */
	told(
		changed: readonly number[] | undefined,
		states: Uint8Array | undefined,
		over: number | undefined,
		ms: number,
		seen = false,
		burns?: (cell: number) => number
	): void {
		if (!states) return
		const { state } = this
		const { growing, burning } = FOLIAGE_STATE
		const step = growStep(over ?? SEEN_GROWING)
		const unit = growUnit(step)
		const seconds = growOver(step)
		// what was not said is shown half grown
		const gone = over === undefined ? seconds / 2 : 0
		const stamp = stampOf(ms, gone, unit)
		const end = ms + (seconds - gone) * 1000
		// a fire's start is not said where it was not seen to start
		const late = seen || !changed
		let burnSeconds = -1
		let burnStep = 0
		let burnStamp = 0
		let burnEnd = 0
		const count = changed ? changed.length : state.width * state.depth
		for (let i = 0; i < count; i++) {
			const cell = changed ? changed[i] : i
			const now = states[cell]
			if (now === growing) {
				state.set(cell, FOLIAGE_STATE_CHANNEL.time, stamp)
				state.set(cell, FOLIAGE_STATE_CHANNEL.spare, step)
				this.due(cell, end, stamp | (step << 8) | (growing << 16))
				continue
			}
			if (now !== burning) continue
			// (worked out again only where the style burns for another time than the cell before)
			const burnFor = burns?.(cell) ?? BURNS
			if (burnFor !== burnSeconds) {
				burnSeconds = burnFor
				burnStep = growStep(burnFor)
				const length = growOver(burnStep)
				const burnt = late ? length / 2 : 0
				burnStamp = stampOf(ms, burnt, growUnit(burnStep))
				burnEnd = ms + (length - burnt) * 1000 + BURN_SLACK
			}
			state.set(cell, FOLIAGE_STATE_CHANNEL.time, burnStamp)
			state.set(cell, FOLIAGE_STATE_CHANNEL.spare, burnStep)
			this.due(cell, burnEnd, burnStamp | (burnStep << 8) | (burning << 16))
		}
	}

	/** A cell to be shown grown at `end`, if its texel still says what it says now (`mark`) */
	private due(cell: number, end: number, mark: number): void {
		const { ends } = this
		let at = ends.length
		// mostly after all that waits: else in its place
		if (at > this.head && ends[at - 1] > end) {
			let low = this.head
			let high = at
			while (low < high) {
				const middle = (low + high) >> 1
				if (ends[middle] <= end) low = middle + 1
				else high = middle
			}
			at = low
			ends.splice(at, 0, end)
			this.cells.splice(at, 0, cell)
			this.marks.splice(at, 0, mark)
			return
		}
		ends.push(end)
		this.cells.push(cell)
		this.marks.push(mark)
	}

	/**
	 * A frame: the clock handed on, and the cells whose time is up shown grown, or burnt out where the rules have not
	 * said so yet (out of sight), if their texel still says what it was stamped with
	 */
	frame(ms: number): void {
		this.uniforms[0] = clockOf(ms)
		const { ends, state } = this
		if (this.head >= ends.length || ends[this.head] > ms) return
		while (this.head < ends.length && ends[this.head] <= ms) {
			const cell = this.cells[this.head]
			const mark = this.marks[this.head]
			this.head++
			const said =
				state.get(cell, FOLIAGE_STATE_CHANNEL.time) |
				(state.get(cell, FOLIAGE_STATE_CHANNEL.spare) << 8) |
				(state.get(cell, FOLIAGE_STATE_CHANNEL.state) << 16)
			if (said !== mark) continue
			state.set(cell, FOLIAGE_STATE_CHANNEL.spare, 0)
		}
		if (this.head >= ends.length) {
			ends.length = this.cells.length = this.marks.length = 0
			this.head = 0
		} else if (this.head > 1024 && this.head * 2 > ends.length) {
			ends.splice(0, this.head)
			this.cells.splice(0, this.head)
			this.marks.splice(0, this.head)
			this.head = 0
		}
		state.upload()
	}

	/** How many cells are growing or burning on this screen, not yet shown grown or burnt out */
	get growing(): number {
		return this.ends.length - this.head
	}

	/** The glow of the burning edge (`FoliageFireLook.color`), times how bright: black for none */
	glow(color: Readonly<Rgb> | undefined, bright: number): void {
		const { uniforms } = this
		uniforms[4] = (color?.[0] ?? 0) * bright
		uniforms[5] = (color?.[1] ?? 0) * bright
		uniforms[6] = (color?.[2] ?? 0) * bright
	}
}

/**
 * What a style says of how it looks ruined (`FoliageRuined`, the layer's under the style's), into its column of the
 * style table (`FOLIAGE_STYLE_ROW.ruin` and the row after): the crushed colour and the stubble's share, the burnt
 * colour; how much of each is seen (`FOLIAGE_STYLE_ROW.opacity`). What it does not say is the ruin's own
 */
export function writeRuinRows(table: FoliageStyleTable, style: number, ruined: FoliageRuined | undefined): void {
	const row = FOLIAGE_STYLE_ROW.ruin
	const crushed = ruined?.crushed ?? CRUSHED
	const burnt = ruined?.burnt ?? BURNT
	const byte = (value: number) => Math.min(1, Math.max(0, value)) * 255
	for (let channel = 0; channel < 3; channel++) {
		table.set(style, row, channel, byte(crushed[channel]))
		table.set(style, row + 1, channel, byte(burnt[channel]))
	}
	table.set(style, row, 3, byte(ruined?.stubble ?? STUBBLE))
	table.set(style, row + 1, 3, 255)
	// how much of the burnt and of the crushed is not seen (`FoliageColor`'s fourth, turned about: 0 all of it seen)
	table.set(style, FOLIAGE_STYLE_ROW.opacity, 3, byte(1 - opacityOf(ruined?.burnt)))
	table.set(style, FOLIAGE_STYLE_ROW.opacity + 1, 2, byte(1 - opacityOf(ruined?.crushed)))
}

/**
 * The ready-made paints under ruined grass (`FoliageRuined.paint`), by name: ash (a dark grey, the ground showing through
 * it in places), and mown stripes
 */
const RUIN_PAINTS: Readonly<Record<string, GroundPaintLook>> = {
	ash: { color: [0.17, 0.155, 0.14], opacity: 0.62, rough: 0.8, soft: 1.2, fade: 1.5, every: 0.25, detail: 2 },
	mown: { texture: mownStripes, size: 64, scale: 3, color: [0.62, 0.68, 0.4], opacity: 0.5, rough: 0.15, soft: 0.8, fade: 0.8 }
}

/** How much ash a cell shows (a byte, 255 all of it): burnt, and once it grows back (until it stands whole) */
const ASH = 255
const ASH_GROWING = 90

/** Mown stripes, made in code: light and dark bands, as a mower leaves them */
function mownStripes(size: number): Uint8Array {
	const pixels = new Uint8Array(size * size * 4)
	for (let z = 0; z < size; z++)
		for (let x = 0; x < size; x++) {
			const at = (z * size + x) * 4
			const light = Math.floor((x * 2) / size) % 2 ? 255 : 178
			pixels[at] = pixels[at + 1] = pixels[at + 2] = light
			pixels[at + 3] = 255
		}
	return pixels
}

/**
 * The paint a name says (`FoliageRuined.paint`): a ready-made one (`ash`, `mown`), else a picture of the game's by its
 * path, tiled
 */
export const ruinPaintOf = (name: string): GroundPaintLook => RUIN_PAINTS[name] ?? { texture: name, scale: 6, opacity: 0.9, rough: 0.6, fade: 1.2 }

/**
 * Paint on the ground under a layer's ruined grass (`FoliageRuined.paint`): under what is cut and under what is burnt,
 * each a part of the ground's paint (`groundPaint`), made the first time a cell of it is told (a layer never ruined
 * paints nothing and holds no mask), and made again as the look names another. The cut's over the state layer; the
 * burnt's over the ash each cell shows (`ash`): all of it burnt, less once it grows back, none once it stands whole, as
 * dark as the fire's look says (`FoliageFireLook.scorch`)
 */
export class RuinPaints {
	private said: FoliageRuined['paint'] | null = null
	private readonly parts: { state: number; name: string | false; view?: CellLayerView }[] = []
	/** How much ash each cell shows, a byte (`ASH`), as the burnt's paint reads it */
	readonly ash: Uint8Array
	/** How dark the ash is, of the paint's own: `FoliageFireLook.scorch` */
	private scorch = 1

	constructor(
		private readonly context: CellLayerContext,
		/** The state of the layer's cells, a value a cell: its state layer's (`foliageStateLayer`), or what is shown in its place (`FoliageLayer.showState`) */
		private readonly states: () => Uint8Array | undefined
	) {
		this.ash = new Uint8Array(context.terrain.width * context.terrain.depth)
	}

	/** How many paints are laid into the ground now: one for each state that has a cell of it, and a name */
	get laid(): number {
		return this.parts.filter((part) => part.view).length
	}

	/**
	 * The paints the look names now: made again where a name changed. Under the burnt, ash where it says nothing, as dark
	 * as `scorch` (0 to 1 of the paint's own; `false` for none)
	 */
	look(paint: FoliageRuined['paint'] | undefined, scorch: number | false = 1): void {
		const strength = scorch === false ? 0 : Math.max(0, Math.min(1, scorch))
		if (paint === this.said && strength === this.scorch) return
		const darker = strength !== this.scorch
		this.said = paint
		this.scorch = strength
		const names = [
			{ state: FOLIAGE_STATE.cut, name: paint?.cut ?? false },
			{ state: FOLIAGE_STATE.burnt, name: scorch === false ? false : (paint?.burnt ?? 'ash') }
		]
		let changed = false
		for (let i = 0; i < names.length; i++) {
			const had = this.parts[i]
			if (had && had.name === names[i].name) continue
			had?.view?.dispose?.()
			this.parts[i] = { ...names[i] }
			changed = true
		}
		// what is ruined already, under the paints made again; the ash as dark as it is now
		if (changed) this.lay()
		else if (darker) this.parts[1]?.view?.lay()
	}

	/** The state's cells changed (these, or all): each paint told, made where a cell of its state comes */
	lay(changed?: readonly number[]): void {
		const states = this.states()
		if (!states) return
		this.layAsh(states, changed)
		const { ash } = this
		for (const part of this.parts) {
			if (!part.name) continue
			if (part.view) {
				part.view.lay(changed)
				continue
			}
			const burnt = part.state === FOLIAGE_STATE.burnt
			let any = false
			const count = changed ? changed.length : states.length
			for (let i = 0; i < count && !any; i++) {
				const cell = changed ? changed[i] : i
				any = burnt ? ash[cell] > 0 : states[cell] === part.state
			}
			if (!any) continue
			const { state } = part
			const look: GroundPaintLook = burnt
				? { ...ruinPaintOf(part.name), strength: (value: number) => (value / ASH) * this.scorch }
				: { ...ruinPaintOf(part.name), strength: (value: number) => (value === state ? 1 : 0) }
			const cells = burnt ? () => ash : this.states
			part.view = groundPaint(look)({ ...this.context, cells })
			part.view.lay()
		}
	}

	/** Each changed cell's ash: all of it burnt, less growing back after it burnt, none whole or ruined otherwise; kept as it burns */
	private layAsh(states: Uint8Array, changed: readonly number[] | undefined): void {
		const { ash } = this
		const { burnt, growing, burning } = FOLIAGE_STATE
		const count = changed ? changed.length : states.length
		for (let i = 0; i < count; i++) {
			const cell = changed ? changed[i] : i
			const state = states[cell]
			if (state === burnt) ash[cell] = ASH
			else if (state === growing) ash[cell] = ash[cell] > 0 ? ASH_GROWING : 0
			else if (state !== burning) ash[cell] = 0
		}
	}

	/** A frame of each paint */
	frame(frame: CellLayerFrame): void {
		// (by index: no iterator made a frame)
		for (let i = 0; i < this.parts.length; i++) this.parts[i].view?.frame?.(frame)
	}

	/** Its paints let go of */
	dispose(): void {
		for (const part of this.parts) part.view?.dispose?.()
		this.parts.length = 0
	}
}
