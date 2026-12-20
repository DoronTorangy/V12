import { FOLIAGE_STATE, foliageStateLayer, type FoliageStyleDef, type Vec2 } from '@v12-engine/engine'
import type { CellWalker } from '@v12-engine/client'
import type { FoliageView, LiteWorldView } from '@v12-engine/client/lite-views'

/*
 * What the Grass and bushes fold shows of a look in the editor's view for a moment, and nothing else (the Preview
 * group): a walker crossing a patch, the pointer walking, a patch lit and burning, cut, crushed, scorched and growing
 * back, a gust, the patch drawn as from further off. Each is the screen's alone: the map, its history and its files are
 * never touched, and everything is put back as it stops (another preview, Restore, the fold closed, another style
 * picked). What the editor has no rules for (no world runs a fire here) is played out here on a copy of the cells'
 * state, timed by the style's own rules (`burns`, `grows`, `flammable`, `trample`); what it looks like is drawn by the
 * client as play draws it (`FoliageView.showState`, the world's walkers, `LiteWorldView.gust`, `FoliageView.showAway`)
 */

/**
 * A preview running in the editor's view (`EditorFoliagePreview`): a walker crossing (`walk`), the pointer walking
 * (`pointer`), a fire (`fire`), a patch cut, crushed, scorched or growing back (`cut`, `crush`, `scorch`, `grow`), the
 * patch drawn as from mid or far off (`mid`, `far`)
 *
 * @beta
 */
export type FoliagePreviewKind = 'walk' | 'pointer' | 'fire' | 'cut' | 'crush' | 'scorch' | 'grow' | 'mid' | 'far'

/**
 * The cells a preview plays over (`EditorFoliagePreview.area`): the Patch tool's selection on the layer, else the
 * patch of the style (or the layer) nearest where the camera looks, a few cells about; with its middle and how far it reaches
 *
 * @beta
 */
export interface FoliagePreviewArea {
	/** The layer of cells, by its id */
	readonly layer: string
	/** Its cells, by index (`z * width + x`) */
	readonly cells: readonly number[]
	/** Its middle, in cells */
	readonly middle: Vec2
	/** How far from its middle its farthest cell is, in cells */
	readonly reach: number
}

/**
 * What the previews reach of the editor: its view's world, where the camera looks, the ground under the pointer, the
 * Patch tool's selection, its frames
 *
 * @beta
 */
export interface FoliagePreviewHost {
	/** What draws the map: its world, whose layers of cells, walkers and wind the previews use */
	readonly drawing: { readonly world: FoliageWorld }
	/** Where the camera looks */
	readonly camera: { readonly focus: Vec2 }
	/** The ground under the pointer: none off the map */
	readonly hovered: Vec2 | null
	/** The styles of grass and bushes: the Patch tool's selection */
	readonly styles: { readonly selection: { readonly layer: string | undefined; readonly size: number; cells(): number[] } }
	/** Something to do before each frame the editor draws; what stops it */
	onFrame(run: (dt: number) => void): () => void
	/** Draws the view again, as a change does */
	redraw(): void
}

/**
 * The world of the editor's view as the previews use it: its layers of cells, its walkers, its wind, its ground
 *
 * @beta
 */
export type FoliageWorld = Pick<LiteWorldView, 'walkers' | 'gust' | 'terrain'> & {
	readonly cellLayers: { of(layer: string): Iterable<unknown> }
}

/** How far about where the camera looks a patch is taken, in cells; the most cells a preview plays over */
const AROUND = 5
const MOST = 900
/** How fast the walker goes, in cells a second, and how long it waits off the patch between crossings */
const PACE = 2.4
const REST = 3
/** How fast a fire spreads over the patch, in cells a second; how long the ash shows before it is put back */
const SPREAD = 1.6
const ASH_HOLD = 5
/** How long a style burns, and grows back, where its rules say nothing (`FoliageStyleDef.burns`, `grows`) */
const BURNS = 6
const GROWS = 10
/** The walker's id: no entity has it */
const WALKER = -23

/**
 * What a preview draws through (`EditorFoliagePreview.part`): the part of the client that draws a layer's grass and
 * bushes (the lite client's `FoliageView`), as far as the previews ask it
 *
 * @beta
 */
export type FoliagePreviewPart = Pick<FoliageView, 'showState' | 'showAway' | 'flatten' | 'drawnLook'>

/** Whether a part of a layer draws grass and bushes the previews can show through (the lite `FoliageView`) */
function isPreviewPart(part: unknown): part is FoliagePreviewPart {
	const each = part as Partial<Record<keyof FoliagePreviewPart, unknown>> | undefined
	return !!each && typeof each.showState === 'function' && typeof each.showAway === 'function' && typeof each.flatten === 'function' && 'drawnLook' in each
}

/** What a running preview puts back as it stops */
interface Running {
	readonly kind: FoliagePreviewKind
	readonly layer: string
	stop(): void
}

/**
 * The previews of a look of grass and bushes in the editor's view (`editor.screen.foliage`): one at a time, each put
 * back as another starts or `stop` is called. Nothing of the map changes, nothing is a step of the history, nothing is
 * saved
 *
 * @beta
 */
export class EditorFoliagePreview {
	private running: Running | undefined
	private readonly listeners = new Set<() => void>()
	/** The state shown in the place of the rules' while a fire or a ruin plays, kept from one ruin to the next */
	private shown: { layer: string; part: FoliagePreviewPart; cells: Uint8Array } | undefined

	constructor(private readonly host: FoliagePreviewHost) {}

	/** The preview running now, and on which layer: none while none does */
	get now(): { kind: FoliagePreviewKind; layer: string } | undefined {
		const running = this.running
		return running && { kind: running.kind, layer: running.layer }
	}

	/** Told as a preview starts or stops. Gives back what stops it */
	onChange(listener: () => void): () => void {
		this.listeners.add(listener)
		return () => this.listeners.delete(listener)
	}

	private tell(): void {
		for (const listener of [...this.listeners]) listener()
	}

	private get world(): FoliageWorld {
		return this.host.drawing.world
	}

	/**
	 * The part that draws a layer's grass and bushes in the editor's view: the lite client's `FoliageView` (`showState`,
	 * `showAway`, `flatten`, its look drawn); none where it draws none
	 */
	part(layer: string): FoliagePreviewPart | undefined {
		// (only it has these calls: no other part of the client shows a state or draws as from afar)
		for (const each of this.world.cellLayers.of(layer)) if (isPreviewPart(each)) return each
		return undefined
	}

	/**
	 * The cells a preview plays over: the Patch tool's selection where it is on the layer, else the cells of the style
	 * (`value`; any of the layer's when left out) within a few cells of the nearest of them to where the camera looks.
	 * None where the layer has no such cell
	 */
	area(layer: string, value?: number): FoliagePreviewArea | undefined {
		const { terrain } = this.world
		const cells = terrain.cells[layer]
		if (!cells) return undefined
		const { width } = terrain
		const of = (c: number) => (value === undefined ? cells[c] > 0 : cells[c] === value)
		const selection = this.host.styles.selection
		let picked: number[] = []
		if (selection.layer === layer && selection.size) picked = selection.cells().filter(of).slice(0, MOST)
		if (!picked.length) {
			// the nearest such cell to where the camera looks, and those of it about it
			const focus = this.host.camera.focus
			let nearest = -1
			let best = Infinity
			for (let c = 0; c < cells.length; c++) {
				if (!of(c)) continue
				const d = ((c % width) + 0.5 - focus.x) ** 2 + (Math.floor(c / width) + 0.5 - focus.z) ** 2
				if (d < best) {
					best = d
					nearest = c
				}
			}
			if (nearest < 0) return undefined
			const cx = nearest % width
			const cz = Math.floor(nearest / width)
			for (let z = Math.max(0, cz - AROUND); z <= Math.min(terrain.depth - 1, cz + AROUND); z++)
				for (let x = Math.max(0, cx - AROUND); x <= Math.min(width - 1, cx + AROUND); x++) {
					const c = z * width + x
					if ((x - cx) ** 2 + (z - cz) ** 2 <= AROUND * AROUND && of(c)) picked.push(c)
				}
		}
		let sx = 0
		let sz = 0
		for (const c of picked) {
			sx += (c % width) + 0.5
			sz += Math.floor(c / width) + 0.5
		}
		const middle = { x: sx / picked.length, z: sz / picked.length }
		let reach = 0
		for (const c of picked) reach = Math.max(reach, Math.hypot((c % width) + 0.5 - middle.x, Math.floor(c / width) + 0.5 - middle.z))
		return { layer, cells: picked, middle, reach: Math.max(reach, 1) }
	}

	/** Puts back whatever preview runs: the walkers, the state, the levels as they were */
	stop(): void {
		const running = this.running
		this.running = undefined
		running?.stop()
		if (this.shown) {
			this.shown.part.showState(undefined)
			this.shown = undefined
		}
		if (running) {
			this.host.redraw()
			this.tell()
		}
	}

	/** Starts a preview, the one before put back; stops itself where the world it plays in is made anew */
	private start(kind: FoliagePreviewKind, layer: string, frame: ((dt: number) => boolean | void) | undefined, undo: () => void): void {
		// the state shown stays from one ruin to the next (cut, then grow back), else goes with the preview
		const keepState = isRuin(kind) && this.running && isRuin(this.running.kind) && this.running.layer === layer
		const shown = this.shown
		if (keepState) this.shown = undefined
		this.stop()
		if (keepState) this.shown = shown
		const world = this.world
		const off = frame
			? this.host.onFrame((dt) => {
					// the map was opened again, or another: what played is gone with its world
					if (this.world !== world) return this.stop()
					this.host.redraw()
					if (frame(dt) === false) this.stop()
				})
			: undefined
		this.running = {
			kind,
			layer,
			stop: () => {
				off?.()
				undo()
			}
		}
		this.host.redraw()
		this.tell()
	}

	/**
	 * A walker crossing the patch and back, a little aside each time, waiting off it between: the grass bent, pushed
	 * about, laid down and left to stand again as its look says (`FoliageWalked`), drawn as in play (the world's
	 * walkers). Where the style's rules crush what is walked (`trample: 'crush'`), the cells it crosses are shown crushed
	 * too, as the rules would make them
	 */
	walk(area: FoliagePreviewArea, rules?: (value: number) => FoliageStyleDef): void {
		const part = this.part(area.layer)
		const own = this.ownWalker(part)
		const walker: CellWalker = { id: WALKER, x: area.middle.x, z: area.middle.z, moving: true, own, radius: 0.5 }
		const span = area.reach + 2
		// across, then back on a line beside it, and so on
		let leg = 0
		let along = -span
		let rest = 0
		const crush = this.crusher(area.layer, part, rules)
		this.withWalker(walker, 'walk', area.layer, part, (dt) => {
			if (rest > 0) {
				rest -= dt
				walker.moving = false
				return
			}
			walker.moving = true
			along += PACE * dt
			if (along > span) {
				along = -span
				leg++
				rest = REST
			}
			const way = leg % 2 ? -1 : 1
			const aside = (((leg >> 1) % 3) - 1) * 1.2
			walker.x = area.middle.x + along * way
			walker.z = area.middle.z + aside
			crush?.(walker.x, walker.z)
		})
	}

	/** The pointer as a walker while on: the grass under it bent and laid down as one walking would */
	pointer(layer: string, rules?: (value: number) => FoliageStyleDef): void {
		const part = this.part(layer)
		const walker: CellWalker = { id: WALKER, x: -100, z: -100, moving: false, own: this.ownWalker(part), radius: 0.5 }
		const crush = this.crusher(layer, part, rules)
		this.withWalker(walker, 'pointer', layer, part, () => {
			const at = this.host.hovered
			const x = at ? at.x : -100
			const z = at ? at.z : -100
			walker.moving = Math.abs(x - walker.x) + Math.abs(z - walker.z) > 0.001
			walker.x = x
			walker.z = z
			if (at && walker.moving) crush?.(x, z)
		})
	}

	/** Whether the walker is the player's own: where the look moves for friends alone, so that it does (and is seen through) */
	private ownWalker(part: FoliagePreviewPart | undefined): boolean {
		const walked = part?.drawnLook.walked
		return !!walked && walked.who === 'friends'
	}

	/**
	 * The world's walkers given the preview's besides (none in the editor's), each frame moved; put back as it stops,
	 * the grass it laid down stood up again at once (a look that never stands it up again, `recover: 0`, would keep it)
	 */
	private withWalker(walker: CellWalker, kind: FoliagePreviewKind, layer: string, part: FoliagePreviewPart | undefined, move: (dt: number) => void): void {
		const world = this.world
		const before = world.walkers
		const list = [walker]
		this.start(
			kind,
			layer,
			(dt) => {
				move(dt)
			},
			() => {
				world.walkers = before
				const cells = world.terrain.cells[layer]
				if (!part || !cells) return
				const laid: number[] = []
				for (let c = 0; c < cells.length; c++) if (cells[c]) laid.push(c)
				part.flatten(laid, 0)
			}
		)
		world.walkers = (alpha) => {
			const others = before(alpha)
			return others.length ? [...others, walker] : list
		}
	}

	/** Where the rules crush what is walked (`trample: 'crush'`): a cell crossed shown crushed, as the rules would make it */
	private crusher(layer: string, part: FoliagePreviewPart | undefined, rules: ((value: number) => FoliageStyleDef) | undefined) {
		if (!part || !rules) return undefined
		const { terrain } = this.world
		const values = terrain.cells[layer]
		if (!values) return undefined
		return (x: number, z: number) => {
			if (x < 0 || z < 0 || x >= terrain.width || z >= terrain.depth) return
			const cell = Math.floor(z) * terrain.width + Math.floor(x)
			const value = values[cell]
			if (!value || rules(value).trample !== 'crush') return
			const shown = this.showing(layer, part)
			if (shown.cells[cell] === FOLIAGE_STATE.flattened) return
			shown.cells[cell] = FOLIAGE_STATE.flattened
			part.showState(shown.cells, { changed: [cell] })
		}
	}

	/** The state shown in the place of the rules' (`FoliageView.showState`): a copy of what the rules' layer says, first shown as it is */
	private showing(layer: string, part: FoliagePreviewPart): { cells: Uint8Array } {
		if (this.shown?.layer === layer && this.shown.part === part) return this.shown
		if (this.shown) this.shown.part.showState(undefined)
		const { terrain } = this.world
		const now = terrain.cells[foliageStateLayer(layer)]
		const cells = now ? now.slice() : new Uint8Array(terrain.width * terrain.depth)
		this.shown = { layer, part, cells }
		part.showState(cells)
		return this.shown
	}

	/**
	 * The patch lit at its middle: the fire spreads out over it, each cell burning for as long as its style burns
	 * (`burns`), charred and gone to ash, as play draws it (flames, smoke, embers, the glow, the ash on the ground); a
	 * style that does not burn (`flammable` 0) is left. The ash shows a few seconds, and all is put back. Whether
	 * anything of it burns
	 */
	fire(area: FoliagePreviewArea, rules: (value: number) => FoliageStyleDef): boolean {
		const part = this.part(area.layer)
		const values = this.world.terrain.cells[area.layer]
		if (!part || !values) return false
		const { width } = this.world.terrain
		const burnsOf = (value: number) => rules(value).burns ?? BURNS
		// when each cell catches, by how far it is from the middle, a little each its own
		const catches: { cell: number; at: number; out: number }[] = []
		for (const cell of area.cells) {
			const value = values[cell]
			if (!value || (rules(value).flammable ?? 1) <= 0) continue
			const d = Math.hypot((cell % width) + 0.5 - area.middle.x, Math.floor(cell / width) + 0.5 - area.middle.z)
			const at = d / SPREAD + ((cell * 0.618034) % 1) * 0.4
			catches.push({ cell, at, out: at + burnsOf(value) })
		}
		if (!catches.length) return false
		catches.sort((a, b) => a.at - b.at)
		const end = Math.max(...catches.map((each) => each.out))
		let time = 0
		let lit = 0
		const burning: number[] = []
		this.start(
			'fire',
			area.layer,
			(dt) => {
				time += dt
				const shown = this.showing(area.layer, part)
				const changed: number[] = []
				for (; lit < catches.length && catches[lit].at <= time; lit++) {
					shown.cells[catches[lit].cell] = FOLIAGE_STATE.burning
					changed.push(catches[lit].cell)
					burning.push(lit)
				}
				for (let i = burning.length - 1; i >= 0; i--) {
					const each = catches[burning[i]]
					if (each.out > time) continue
					shown.cells[each.cell] = FOLIAGE_STATE.burnt
					changed.push(each.cell)
					burning.splice(i, 1)
				}
				if (changed.length) part.showState(shown.cells, { changed, burns: burnsOf })
				// the ash a few seconds, then all put back
				return time < end + ASH_HOLD
			},
			() => undefined
		)
		return true
	}

	/**
	 * The patch ruined as the rules ruin it, shown until put back: cut to stubble (`cut`), crushed flat (`crush`), or
	 * scorched black (`scorch`); or what is ruined of it (the patch where nothing is) growing back over the time its
	 * style grows (`grow`: `FoliageStyleDef.grows`), whole once grown
	 */
	ruin(area: FoliagePreviewArea, how: 'cut' | 'crush' | 'scorch' | 'grow', rules?: (value: number) => FoliageStyleDef): void {
		const part = this.part(area.layer)
		const values = this.world.terrain.cells[area.layer]
		if (!part || !values) return
		const kind: FoliagePreviewKind = how
		this.start(kind, area.layer, undefined, () => undefined)
		const shown = this.showing(area.layer, part)
		if (how !== 'grow') {
			const state = how === 'cut' ? FOLIAGE_STATE.cut : how === 'crush' ? FOLIAGE_STATE.flattened : FOLIAGE_STATE.burnt
			for (const cell of area.cells) shown.cells[cell] = state
			part.showState(shown.cells, { changed: area.cells })
			return
		}
		// grows back over the style's time: what is ruined of the patch, or the whole of it shown from the ground
		const ruined = area.cells.filter((cell) => shown.cells[cell] !== FOLIAGE_STATE.whole)
		const growing = ruined.length ? ruined : area.cells
		const over = Math.max(1, ...growing.map((cell) => rules?.(values[cell]).grows ?? GROWS))
		for (const cell of growing) shown.cells[cell] = FOLIAGE_STATE.growing
		part.showState(shown.cells, { changed: growing, over })
		// whole once grown: the screen shows it grown at its time, the rules' cells say so then
		let time = 0
		let off = () => {}
		const was = this.running!
		const running: Running = { ...was, stop: () => (off(), was.stop()) }
		this.running = running
		off = this.host.onFrame((dt) => {
			time += dt
			this.host.redraw()
			if (time < over + 0.25) return
			off()
			if (this.running !== running || this.shown?.cells !== shown.cells) return
			for (const cell of growing) shown.cells[cell] = FOLIAGE_STATE.whole
			part.showState(shown.cells, { changed: growing })
		})
	}

	/** A gust of wind over the patch, blowing out from its middle: no preview stopped, nothing to put back */
	gust(area: FoliagePreviewArea, strength = 1.5): void {
		this.world.gust(area.middle, { radius: Math.max(4, area.reach * 1.5), strength })
		this.host.redraw()
	}

	/**
	 * The layer drawn as the camera would from its mid or far level's distance (`FoliageLevels`), the camera left where it
	 * is: which tufts are thinned out there and which lighter meshes drawn (`FoliageView.showAway`)
	 */
	away(layer: string, level: 'mid' | 'far'): void {
		const part = this.part(layer)
		if (!part) return
		const levels = part.drawnLook.levels
		const fade = levels?.fade ?? 4
		const mid = levels?.mid ?? 24
		const far = levels?.far ?? Math.max(mid * 2, mid + 16)
		const distance = level === 'mid' ? (mid + far) / 2 : far + fade * 2
		this.start(
			level,
			layer,
			() => undefined,
			() => part.showAway(undefined)
		)
		part.showAway(distance)
	}
}

/** Whether a preview shows the patch ruined, the state kept from one to the next */
const isRuin = (kind: FoliagePreviewKind) => kind === 'cut' || kind === 'crush' || kind === 'scorch' || kind === 'grow'
