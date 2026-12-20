import {
	FOLIAGE,
	FOLIAGE_STATE,
	type FoliageOptions,
	foliageLayers,
	foliageStateLayer,
	foliageStyle,
	type GamePack,
	type CellLayerDef,
	type World
} from '@v12-engine/engine'
import type { FoliageStats, GameClient } from '@v12-engine/client'
import { FoliageView } from '@v12-engine/client/lite-views'
import type { MapEditor } from './MapEditor'
import type { EditorFoliageStyles } from './foliageStyles'

/*
 * What the editor shows of grass and bushes as the rules have them, over the ground: what has happened to each cell
 * (View › Grass state: burning, burnt, cut, flattened, growing back) and each patch that hides who stands in it
 * outlined (View › Hiding patches), of the map as it is edited, and of the game played here as it plays; and what the
 * grass costs on the screen and how much of it burns, for Metrics
 */

/**
 * The overlays of grass and bushes as the rules have them: what has happened to each cell, the patches that hide
 *
 * @beta
 */
export type FoliageOverlay = 'grassState' | 'hiding'

/**
 * A layer of grass or bushes as an overlay reads it: its styles by cell, what happened to each cell (`<layer>.state`),
 * and which styles hide (by value, 1 where it does)
 *
 * @beta
 */
export interface FoliageOverlayLayer {
	/** The layer's id */
	id: string
	/** Its cells, a style a cell (0 none): none where nothing is painted */
	cells: Uint8Array | undefined
	/** What happened to each cell (`FOLIAGE_STATE`): none where nothing did */
	states: Uint8Array | undefined
	/** Which styles hide who stands in them, by value: 1 where one does */
	conceals: Uint8Array
}

/**
 * The cells an overlay of grass is worked out of: the map's size and its layers of grass and bushes
 *
 * @beta
 */
export interface FoliageOverlaySource {
	/** The map's width, in cells */
	width: number
	/** The map's depth, in cells */
	depth: number
	/** Its layers of grass and bushes */
	layers: readonly FoliageOverlayLayer[]
}

/**
 * How many cells of grass an overlay found in each state, the patches that hide and the cells they hold
 *
 * @beta
 */
export interface FoliageOverlayCounts {
	/** Cells of grass burning */
	burning: number
	/** Cells of grass burnt */
	burnt: number
	/** Cells of grass cut to stubble */
	cut: number
	/** Cells of grass crushed flat */
	flattened: number
	/** Cells of grass growing back */
	growing: number
	/** The patches of cells that hide, each counted once, over every layer */
	patches: number
	/** The cells that hide now (a style that conceals, whole or growing back) */
	hiding: number
}

/**
 * The colour of each state a cell of grass is in, on the Grass state overlay (RGB 0 to 255): whole is not shown
 *
 * @beta
 */
export const GRASS_STATE_COLORS: Readonly<Record<'flattened' | 'cut' | 'burning' | 'burnt' | 'growing', readonly [number, number, number]>> = {
	flattened: [176, 132, 72],
	cut: [228, 206, 92],
	burning: [255, 84, 16],
	burnt: [36, 28, 24],
	growing: [128, 236, 128]
}

/** The name of a state by its value, of those shown */
const SHOWN_STATES: Partial<Record<number, keyof typeof GRASS_STATE_COLORS>> = {
	[FOLIAGE_STATE.flattened]: 'flattened',
	[FOLIAGE_STATE.cut]: 'cut',
	[FOLIAGE_STATE.burning]: 'burning',
	[FOLIAGE_STATE.burnt]: 'burnt',
	[FOLIAGE_STATE.growing]: 'growing'
}

/** A colour of its own for a patch, by its number: round the wheel by the golden angle */
function patchColor(patch: number): [number, number, number] {
	const hue = (patch * 137.508) % 360
	const k = (n: number) => (n + hue / 60) % 6
	const f = (n: number) => 1 - Math.max(0, Math.min(k(n), 4 - k(n), 1))
	return [Math.round(f(5) * 255), Math.round(f(3) * 255), Math.round(f(1) * 255)]
}

/**
 * Which cells of a layer hide now (a style that conceals, its cell whole or growing back), and the patch each is in:
 * the cells that hide and touch, sides and corners, as the rules' patches are (`patchAt`). 0 for a cell in none
 *
 * @beta
 */
export function hidingPatches(width: number, depth: number, layer: FoliageOverlayLayer, first = 1): { of: Int32Array; next: number } {
	const of = new Int32Array(width * depth)
	const { cells, states, conceals } = layer
	let next = first - 1
	if (!cells) return { of, next }
	const hides = (c: number) => {
		if (!conceals[cells[c]]) return false
		const state = states?.[c] ?? FOLIAGE_STATE.whole
		return state === FOLIAGE_STATE.whole || state === FOLIAGE_STATE.growing
	}
	const stack: number[] = []
	for (let start = 0; start < cells.length; start++) {
		if (of[start] || !cells[start] || !hides(start)) continue
		of[start] = ++next
		stack.push(start)
		while (stack.length) {
			const c = stack.pop()!
			const x = c % width
			const z = (c - x) / width
			for (let dz = -1; dz <= 1; dz++)
				for (let dx = -1; dx <= 1; dx++) {
					const nx = x + dx
					const nz = z + dz
					if ((!dx && !dz) || nx < 0 || nz < 0 || nx >= width || nz >= depth) continue
					const n = nz * width + nx
					if (of[n] || !cells[n] || !hides(n)) continue
					of[n] = next
					stack.push(n)
				}
		}
	}
	return { of, next }
}

/**
 * The colours of the overlays of grass asked for (`FoliageOverlay`), RGBA a cell (as `TerrainView.setOverlay` takes
 * them), with what they found. Hiding patches: each in a colour of its own, its edge (a cell beside one not of it)
 * strong, its inside light; the grass's state over them, its colour (`GRASS_STATE_COLORS`), the patches' edges kept
 *
 * @beta
 */
export function foliageOverlayPixels(
	kinds: ReadonlySet<FoliageOverlay>,
	source: FoliageOverlaySource,
	pixels = new Uint8Array(source.width * source.depth * 4)
): { pixels: Uint8Array; counts: FoliageOverlayCounts } {
	const { width, depth } = source
	const counts: FoliageOverlayCounts = { burning: 0, burnt: 0, cut: 0, flattened: 0, growing: 0, patches: 0, hiding: 0 }
	const edge = new Uint8Array(width * depth)
	let next = 1
	for (const layer of source.layers) {
		if (kinds.has('hiding')) {
			const found = hidingPatches(width, depth, layer, next)
			counts.patches += found.next - next + 1
			next = found.next + 1
			const { of } = found
			for (let c = 0; c < of.length; c++) {
				const patch = of[c]
				if (!patch) continue
				counts.hiding++
				const x = c % width
				const z = (c - x) / width
				const rim =
					x === 0 || z === 0 || x === width - 1 || z === depth - 1 || of[c - 1] !== patch || of[c + 1] !== patch || of[c - width] !== patch || of[c + width] !== patch
				const [r, g, b] = patchColor(patch)
				pixels.set([r, g, b, rim ? 230 : 70], c * 4)
				if (rim) edge[c] = 1
			}
		}
		if (kinds.has('grassState') && layer.states) {
			const { states, cells } = layer
			for (let c = 0; c < states.length; c++) {
				const name = SHOWN_STATES[states[c]]
				if (!name || !cells?.[c]) continue
				counts[name]++
				if (edge[c]) continue
				const [r, g, b] = GRASS_STATE_COLORS[name]
				pixels.set([r, g, b, 170], c * 4)
			}
		}
	}
	return { pixels, counts }
}

/** Which values of a layer hide, by value, as a game's layers and packs have them (`foliageStyle`) */
function concealsOf(game: { cellLayers: readonly CellLayerDef[]; packs?: readonly GamePack[] }, layer: string): Uint8Array {
	const out = new Uint8Array(256)
	for (let value = 1; value < 256; value++) out[value] = foliageStyle(game, layer, value)?.conceals ? 1 : 0
	return out
}

/**
 * The map being edited as an overlay of grass reads it: its layers of grass and bushes (`styles.isFoliage`), their
 * cells and what happened to them as the map has them (a map that starts with a field burnt), and which styles hide as
 * they are on this map (`styles.styleRules`)
 *
 * @beta
 */
export function mapFoliageSource(doc: MapEditor, styles: EditorFoliageStyles): FoliageOverlaySource {
	const { map } = doc
	const layers = styles.layers().filter((def) => styles.isFoliage(def.id))
	return {
		width: map.width,
		depth: map.depth,
		layers: layers.map((def) => {
			const conceals = new Uint8Array(256)
			for (let value = 1; value < 256; value++) conceals[value] = styles.styleRules(def.id, value).conceals ? 1 : 0
			return { id: def.id, cells: map.cells?.[def.id], states: map.cells?.[foliageStateLayer(def.id)], conceals }
		})
	}
}

/**
 * The layers of a game's foliage pack, by id, from its packs: none without the pack
 *
 * @beta
 */
export function foliagePackLayers(packs: readonly GamePack[] | undefined): string[] {
	const pack = packs?.find((each) => each.id === FOLIAGE)
	return pack ? foliageLayers(pack.options as FoliageOptions).map((each) => each.layer) : []
}

/**
 * A world as an overlay of grass reads it: the layers of its foliage pack, their cells and what happened to them as
 * the rules have them now, which styles hide as its game has them (its data and the map's definitions laid)
 *
 * @beta
 */
export function worldFoliageSource(world: World): FoliageOverlaySource {
	const { registry, terrain } = world
	const packs = registry.assembly?.rules.packs
	const game = { cellLayers: registry.cellLayers, packs }
	return {
		width: terrain.width,
		depth: terrain.depth,
		layers: foliagePackLayers(packs).map((id) => ({
			id,
			cells: terrain.cells[id],
			states: terrain.cells[foliageStateLayer(id)],
			conceals: concealsOf(game, id)
		}))
	}
}

/**
 * What the grass and bushes of a layer cost on the screen and how much of it burns, for Metrics: its stats
 * (`FoliageStats`) and how many of its cells burn now
 *
 * @beta
 */
export interface FoliageMetric extends FoliageStats {
	/** The layer's id */
	layer: string
	/** Its cells burning now, as the rules have them (the game played here) or the map does */
	burning: number
}

/** How many cells of a layer of state hold one value */
const countOf = (cells: Uint8Array | undefined, value: number) => {
	let n = 0
	if (cells) for (let c = 0; c < cells.length; c++) if (cells[c] === value) n++
	return n
}

/** The stats of the parts of a layer that draw grass or bushes, added up: none where none does */
function statsOf(parts: readonly unknown[]): FoliageStats | undefined {
	const layers = parts.filter((part): part is FoliageView => part instanceof FoliageView)
	if (!layers.length) return undefined
	const out: FoliageStats = { chunks: 0, chunksDrawn: 0, instances: 0, instancesDrawn: 0, layMs: 0, frameMs: 0 }
	for (const layer of layers) {
		const stats = layer.stats
		for (const key of Object.keys(out) as (keyof FoliageStats)[]) out[key] += stats[key]
	}
	return out
}

/**
 * What Metrics shows of grass and bushes, a row a layer drawn as grass or bushes: of the game played here, while it is
 * shown (its screen's `client.foliage(layer).stats`, its world's burning cells), else of the editor's own view and the
 * map
 *
 * @beta
 */
export function foliageMetrics(editor: {
	played?: GameClient
	plays: { mapShown: boolean }
	doc: MapEditor
	styles: EditorFoliageStyles
	drawing: { cellLayers: { of(layer: string): readonly unknown[] } }
}): FoliageMetric[] {
	const game = editor.played && !editor.plays.mapShown ? editor.played : undefined
	const world = game?.debug?.world
	const out: FoliageMetric[] = []
	for (const def of editor.styles.layers()) {
		const stats = game ? game.foliage(def.id)?.stats : statsOf(editor.drawing.cellLayers.of(def.id))
		if (!stats) continue
		const states = world ? world.terrain.cells[foliageStateLayer(def.id)] : editor.doc.map.cells?.[foliageStateLayer(def.id)]
		out.push({ layer: def.id, ...stats, burning: countOf(states, FOLIAGE_STATE.burning) })
	}
	return out
}

/** How often the overlays of grass are laid again over a game played here, in milliseconds */
const PLAYED_EVERY = 250

/**
 * The overlays of grass (`FoliageOverlay`) over the ground of the game played here, as its rules have it now: laid
 * again four times a second while one is on and the game is played in this page; taken off as they are turned off or
 * the game stops
 *
 * @beta
 */
export class PlayedFoliageOverlay {
	private timer: ReturnType<typeof setInterval> | undefined
	private shownOn: GameClient | undefined
	/** What the overlays found last, of the game played here: none while they are not laid there */
	counts: FoliageOverlayCounts | undefined

	constructor(private readonly host: { readonly played?: GameClient; readonly overlays: ReadonlySet<string> }) {}

	private kinds(): Set<FoliageOverlay> {
		const kinds = new Set<FoliageOverlay>()
		for (const kind of ['grassState', 'hiding'] as const) if (this.host.overlays.has(kind)) kinds.add(kind)
		return kinds
	}

	/** Starts or stops laying them, as the overlays on and the game played say: after either changed */
	update(): void {
		const game = this.host.played
		const on = !!game?.debug?.world && this.kinds().size > 0
		if (this.shownOn && this.shownOn !== game) this.takeOff()
		if (!on) {
			this.takeOff()
			return
		}
		this.lay()
		this.timer ??= setInterval(() => this.lay(), PLAYED_EVERY)
	}

	/** Lays them over the game's ground once, as its world is now */
	lay(): void {
		const game = this.host.played
		const world = game?.debug?.world
		const kinds = this.kinds()
		if (!game || !world || !kinds.size) return this.takeOff()
		const { pixels, counts } = foliageOverlayPixels(kinds, worldFoliageSource(world))
		game.world.terrainView.setOverlay(pixels)
		this.shownOn = game
		this.counts = counts
	}

	/** Takes them off the game's ground, and stops */
	takeOff(): void {
		if (this.timer) clearInterval(this.timer)
		this.timer = undefined
		try {
			this.shownOn?.world.terrainView.setOverlay(null)
		} catch {
			// a game stopped already: its ground is gone with it
		}
		this.shownOn = undefined
		this.counts = undefined
	}
}
