/**
 * What is drawn of the map (`EditorDrawing`): the world as a game draws it (`LiteWorldView`), kept in line with the map
 * (`refresh`), the map as a snapshot, the overlay's colours of the cells and what is heard; the editor's own marks are
 * the ground's rings and copies of solids (`marks.ts`); the entity renderer's kit, the picture, the glow, the lights'
 * quality and the debug views as far as the renderer has them, said once where it has not.
 */
import { cliffCells } from '@v12-engine/client/common'
import { CLIFF_LOOKS_LAYER, Lifetime, SHADOW_MAPS } from '@v12-engine/client/common'
import { cliffLookColor } from '#editor/editor/map/look'
import { styleColor } from '#editor/editor/foliageStyles'
import { foliageOverlayPixels, mapFoliageSource } from '#editor/editor/foliageOverlays'
import type { EditorGraphics } from '#editor/editor/prefs'
import type { SoundDef } from '@v12-engine/client'
import { SoundPlayer } from '@v12-engine/client/common'
import type { PrefabModel } from '#editor/editor/parts/prefabGhost'
import {
	baseStats,
	campLayout,
	type EntityState,
	type FogState,
	MAP_CREEPS,
	MAP_NEUTRAL,
	mapCells,
	BuildGrid,
	type MapDoodad,
	type MapEnvironment,
	type MapObject,
	type PlayerId,
	type PlayerState,
	type Snapshot,
	type Vec2,
	BLOCKS_WALK
} from '@v12-engine/engine'
import type { DrawOp, EntityView, FxDef, MapWind, PicturePass, Rgb } from '@v12-engine/client'
import type { GroundLooks } from '@v12-engine/client/common'
import type { DebugViewKind, ModelInfo } from '@v12-engine/client/lite-views'
import { FrameList, GameState, Overlay, tileColors, layMapTiles } from '@v12-engine/client/common'
import { clientLog, GROUND_RINGS } from '@v12-engine/client/common'
import type { DrawingHost, DrawnPart, EditorDrawing } from '#editor/editor/parts/drawing'
import {
	backdropOf,
	createLiteWorldView,
	createWorldFx,
	FARTHEST_ZOOM,
	LiteCellLayers,
	type LiteLayerFactories,
	type LiteWorldView,
	ModelPreviews,
	notYetPart,
	PortraitStage,
	type Renderer,
	RtsCamera,
	type UnitsView,
	type UnitVisual,
	unitFigures,
	type WorldFx
} from './client'
import { EditorMarks } from './marks'
import { guardedMapTextures } from './mapTextures'
import { faceOf } from './notices'

/** How far the editor's view goes, in cells: from there it has some 320 cells across and 220 deep in it */
const EDITOR_FARTHEST = 300

/** The editor shows no bars, only the selection box and the names of what has one */
const NO_BARS = new FrameList<DrawOp>()

/** A colour for each cliff level, from the lowest up */
/** What is kept off cells by hand, while its brush is picked: no building there, and nothing walks there */
const PATHING_NO_BUILD = [240, 200, 40]
const PATHING_WALL = [200, 30, 200]

const LEVEL_COLORS: [number, number, number][] = [
	[40, 90, 200],
	[40, 170, 90],
	[220, 200, 50],
	[230, 120, 40],
	[200, 50, 50],
	[160, 60, 190]
]

/** Render ids of camp members start here, so they never meet the ids of objects (`parts/drawing.ts`: the same numbers) */
const CAMP_IDS = 1_000_000
const CAMP_SLOTS = 32
const NEUTRAL_COLOR: [number, number, number] = [0.8, 0.75, 0.4]
const CREEP_COLOR: [number, number, number] = [0.42, 0.36, 0.3]
/** How many of the ground's circles the selection's rings take at most: the rest are the brush's and the tools' */
const SELECTION_RINGS = 10
const SELECT_RING: [number, number, number] = [0.45, 0.75, 1]
const BRUSH_RING: [number, number, number] = [1, 1, 1]

/** What the stage hands the drawing: the renderer, and what says once that something is not on this path yet */
export interface LiteDrawingParts {
	renderer: Renderer
	notYet(what: string): void
	/** Writes on a panel's canvas that what it would show is not on this path yet (`EditorLiteStage.noStage`) */
	noStage?(canvas: HTMLCanvasElement, what: string): true
	/** What makes the world and its effects, in the place of the client's own: a test's, which draws nothing */
	world?: typeof createLiteWorldView
	fx?: typeof createWorldFx
}

/**
 * What is drawn of the map: the world as a game draws it on the renderer (`LiteWorldView`: its light, ground, sky and
 * sounds, everything on the map through the views the game is drawn with), fed from the map instead of from a session
 * and kept in line with it after every change, and the editor's own over it: the lines and names, the mark of what is
 * being put down, the overlays.
 *
 * A part of `EditorClient` under `EditorDrawing`'s type (`asDrawing`): what each thing here that the editor has too
 * does is said there
 */
/**
 * A part of the drawing as the editor's files read it, by its members' names: what is not there yet does nothing and is
 * said once (`notYetPart`)
 */
export type DrawingFace = { readonly [member: string]: any } & { [member: string]: any }

/** The world as the editor's parts read it: the lite world's, with a scene's few members and the layers' */
export type DrawingWorld = LiteWorldView & { readonly scene: DrawingFace; readonly cellLayers: DrawingLayers; times?: unknown }

/** The layers of cells as the editor reads them: the parts that draw a layer (`of`), a look set, an area laid again */
export type DrawingLayers = DrawingFace & {
	of(layer: string): readonly unknown[]
	set(layer: string, look: unknown): void
	layArea(area: { x: number; z: number; width: number; depth: number } | 'all'): void
	readonly drawn: number
}

export class LiteEditorDrawing {
	/** The doodads as they were last drawn: the map's list is a new one whenever they change */
	private shownDoodads: readonly MapDoodad[] = []
	/** Plays the sounds of the map while editing, heard from where the camera looks. Made when first wanted */
	sounds?: SoundPlayer
	/** Plays a sound asked for by a click while the map's are not heard (`audition`): made the first time */
	private auditions?: SoundPlayer
	private previews?: ModelPreviews
	/** The world as a game draws it on the renderer, by the game's recipe */
	readonly lite: LiteWorldView
	/** The same under the client's world's type, for the editor's parts: with a scene's few members the editor reads */
	readonly world: DrawingWorld
	readonly overlay: Overlay
	/** What the map looks like as a game's state: what the world's units' view draws */
	readonly state: GameState
	/** Everything is in plain view in the editor; as big as the renderer's own map for as long as it lives */
	private readonly fogState: FogState
	/** The editor's own in the world: the flags at the starts, the boxes of things of no type, what is being put down */
	private readonly marks: EditorMarks
	/** The entity renderer as far as the editor's parts ask it: the selection's rings, the brush's, the kit's few */
	readonly renderer: DrawingFace
	/** The scene drawn to look into it (View › Debug view): the sun's share of each pixel is the one view there is */
	readonly debugView: { shown: DebugViewKind | null; show(kind: DebugViewKind | null): Promise<void>; frame(): void; dispose(): void }
	/** The effects, the sky, the weather and the map's own effects and decals, once their pictures are made */
	private fx?: WorldFx
	/** What the frame after a frame was drawn runs (`scene.onAfterRenderObservable`) */
	private readonly afterFrame = new Set<() => void>()
	/** The hour the map is shown at, to see it by night: not the map's, the editor's. Noon when not set */
	private previewHour?: number
	/** The wind the map is shown in, to judge how grass sways: not the map's, the editor's, never saved. The map's when not set */
	private previewWind?: MapWind
	/** What is on the map of a type the game does not have: kept, and shown as boxes, since there is no model for it */
	strangers: MapObject[] = []
	private readonly keys = new Map<number, string>()
	/** The map's versions as it was last drawn (`version`, `terrainVersion`) */
	private shownVersion = -1
	private shownTerrain = -1
	/** The map's `objectsVersion` as what stands on it was last drawn: a stroke on the ground alone leaves it (OD1) */
	private shownObjects = -1
	/** What is shown over the map (`layOverlay`) is to be worked out again as the stroke being made ends */
	private overlayLate = false
	/** The size of the ground as it was last drawn */
	private shownSize = { width: 0, depth: 0 }
	/** What was heard of the map when it was last played: its sounds and its music, as the look has them */
	private shownSounds?: readonly [unknown, unknown]
	/** What the map looked like when it was last drawn (`lookNow`) */
	private shownLook?: { look: MapEnvironment | undefined; regions: number }
	/** The borders of tiles the ground was last drawn with: the look's transitions, tiles and cliff */
	private shownTransitions?: readonly [unknown, unknown, unknown]
	/** The overlay of the cells as it was laid last, by what it was laid for */
	private laidOverlay = ''
	/** The values of the layers of cells the view was last told of: the game's with the map's own styles */
	private shownValues = ''
	/** The map's decals as they were last drawn, but what is hidden: nothing to draw them again */
	private shownDecals?: MapEnvironment['decals'] | null
	/** The map's decals as the game played here was last compared with */
	private pushedDecals: MapEnvironment['decals'] | null = null
	/** The ids the selection's rings were last laid for */
	private ringed: number[] = []

	/** What takes it apart: each part kept where it is made, the world first kept and last taken */
	private readonly life = new Lifetime("the editor's scene")
	/** The units' figures the live portraits stand (`portraitStage`), made with the first */
	private figures?: ReturnType<typeof unitFigures>
	/** Whether what stands on the map is drawn from a world running in the editor in the place of the map's objects */
	worldShown = false
	/** How far between the shown world's last two ticks the frame is (`showSnapshot`): the map's things stand still, 1 */
	private alpha = 1

	/** @internal */
	constructor(
		private readonly host: DrawingHost,
		private readonly parts: LiteDrawingParts
	) {
		const { registry, options } = host
		const { terrain } = host.doc
		const { map, canvas } = host
		const { renderer, notYet } = parts
		// what is made before something fails is taken apart again, as the editor itself is
		try {
			// everything is in plain view in the editor
			this.fogState = { width: map.width, depth: map.depth, version: 1, revealed: true, visible: new Uint8Array(0), explored: new Uint8Array(0) }
			this.state = new GameState(registry, MAP_NEUTRAL, -1)
			// the sky's dome, the weather, the map's effects and its decals are made in a promise (their pictures): the world
			// is given a slot and a list that fill as they are
			const environmentParts: NonNullable<Parameters<typeof createLiteWorldView>[0]['environmentParts']>[number][] = []
			let fxSlot: ReturnType<WorldFx['slot']> | undefined
			const visuals = (options.view as { lite?: { visuals?: Record<string, UnitVisual | undefined> } }).lite?.visuals
			if (!visuals) notYet("the units' looks on the renderer (GameView.lite.visuals): no unit is drawn, each is picked by its place on the ground")
			// the layers of cells (grass, bushes, paints) by the parts the game's view gives them for this renderer
			const ownLayers = (options.view as { lite?: { layers?: Record<string, LiteLayerFactories> } }).lite?.layers
			if (options.view.ground?.cellLayers && !ownLayers)
				notYet('the layers of cells drawn (GameView.ground.cellLayers: none under GameView.lite.layers)')
			if (options.view.renderers?.length) notYet("the game's own renderers")
			// the world as a game draws it, by the game's recipe: nothing of the game's own is played here, nobody walks about,
			// and the map is looked at from no side
			const lite = (this.lite = this.life.own(
				(parts.world ?? createLiteWorldView)({
					// (the renderer's fog of war and cloud mask are as big as the map it was made for: `mapTextures.ts`)
					renderer: guardedMapTextures(renderer, notYet),
					canvas,
					terrain,
					registry,
					view: options.view,
					assets: host.assets,
					works: host.runtime.ground,
					state: this.state,
					// the camera's keys are among the editor's actions, which hears the keyboard for it (`EditorInput`)
					// farther than any game's, to see a map whole
					camera: () =>
						new RtsCamera(
							canvas,
							terrain,
							{ maxDistance: EDITOR_FARTHEST, distance: 48, overviewFrom: options.view.world?.camera?.maxDistance ?? FARTHEST_ZOOM },
							host.keys as never
						),
					fog: () => this.fogState,
					regions: () => host.map.regions,
					environment: map.environment,
					tileset: map.tileset,
					scenery: { modelUrl: (src) => host.assets.modelUrl(src), levelsOf: (src) => host.assets.levelsOf(src) },
					visualOf: visuals && ((entity) => visuals[entity.def.id]),
					// the trees and the mines drawn with the units, as the game draws them (`unitsOptionsOf`): no view of statics is
					// on this path, so a resource left out is drawn by nothing (what the scatter brush put down never showed)
					// (the units with their models, and those at the game's levels, as in play: without the files they stood as the shapes
					// a unit is drawn from until its model is there)
					unitsOptions: {
						assets: { modelUrl: (src) => host.assets.modelUrl(src), levelsOf: (src) => host.assets.levelsOf(src) },
						aspect: () => (canvas.height ? canvas.width / canvas.height : 1),
						resources: true
					},
					fx: () => ({
						frame: (dt, alpha) => fxSlot?.frame(dt, alpha),
						groundChanged: (area) => fxSlot?.groundChanged?.(area),
						dispose: () => fxSlot?.dispose()
					}),
					environmentParts,
					layers:
						ownLayers &&
						((context) =>
							(this.layerViews = new LiteCellLayers(renderer, terrain, ownLayers, {
								ground: context.paint,
								wind: context.wind,
								asset: (path) => host.assets.textureUrl(path),
								log: (message) => clientLog.warn('cellLayers', message),
								values: (layer) => host.registry.cellLayers.find((each) => each.id === layer)?.values?.map((each) => each.value),
								tileset: context.tileset,
								groundColors: () => context.ground.groundColors()
							}))),
					// made when first wanted (`hear`)
					sounds: () => this.sounds
				})
			))
			// the whole map is seen: nothing reads the fog of war
			renderer.world.fogOfWar = false
			renderer.clearColour = backdropOf(map.environment, options.view.world?.environment)
			const units = lite.units as UnitsView | undefined
			const rings = lite.terrainView.rings
			const scene = notYetPart<object>(undefined, 'editor.scene', {
				// what tells a line kept from one worked out again whether the camera moved: the view as the last frame had it
				getTransformMatrix: () => ({ m: lite.maths.viewProjection }),
				getActiveIndices: () => renderer.stats().triangles * 3,
				onAfterRenderObservable: {
					add: (run: () => void) => (this.afterFrame.add(run), run),
					remove: (run: () => void) => this.afterFrame.delete(run)
				},
				render: () => {},
				// the live portraits' stage in its place (`PortraitHost.stage`): side views of the renderer on the boxes' canvases,
				// the units' figures shared by every stage made
				portraitStage: () => {
					const assets = { modelUrl: (src: string) => host.assets.modelUrl(src), levelsOf: (src: string) => host.assets.levelsOf(src) }
					this.figures ??= this.life.own(unitFigures(renderer, assets))
					return new PortraitStage(renderer, this.figures)
				}
			})
			let batching: unknown = {}
			this.sceneryFace = faceOf<DrawingFace>(
				() => lite.doodads,
				{
					// TODO(lite) the scenery merged or not at the editor's say (`SceneryOptions.batching` is the view's for its life)
					get batching() {
						return batching
					},
					set batching(next: unknown) {
						batching = next
					}
				},
				'editor.drawing.doodads'
			)
			this.world = faceOf<DrawingWorld>(lite, { scene, cellLayers: this.layersFace(notYet) }, 'editor.drawing.world')
			let detailFull = false
			const kit = notYetPart<object>(undefined, 'editor.drawing.renderer.kit', {
				state: this.state,
				terrain,
				detail: notYetPart<object>(undefined, 'editor.detail', {
					get full() {
						return detailFull
					},
					set full(on: boolean) {
						detailFull = on
					},
					stats: undefined,
					// the models' levels by distance: none on this path, so that `detail.models?.forget()` (a model's levels made or
					// taken away) passes it over rather than call a stand-in's nothing
					models: undefined,
					// a model's levels, as the Inspector lists them for a doodad: none known on this path (not a stand-in's nothing)
					levelsOf: () => []
				}),
				budget: { total: Infinity, sample: () => undefined },
				placing: new Set<number>(),
				load: () => Promise.resolve(),
				optional: (service: unknown) => (service === GROUND_RINGS ? rings : undefined),
				get unitsStand() {
					return units?.unitsStand
				},
				set unitsStand(stand: 'still' | 'idle' | undefined) {
					if (units) units.unitsStand = stand
				},
				// TODO(lite) the line around what the pointer is over and around what is selected (`Batch.outline` by the
				// units' view): the selection shows by its rings on the ground
				hover: () => {},
				outline: () => ({ remove() {}, set() {} }),
				ring: (x: number, z: number, color: Rgb, _from: number, to: number) => this.marks.ping(x, z, color, to),
				fx: {
					defs: options.view.fx?.defs,
					play: (effect: never, play: never) => fxSlot?.play(effect, play) ?? notYet('an effect played before the effects are made'),
					// an effect by its name, as it would play (the cinematics' lengths): the effects' view's, its defs until it is made
					get: (effect: string | FxDef) => (this.fx ? this.fx.fx.get(effect) : typeof effect === 'string' ? options.view.fx?.defs?.[effect] : effect),
					names: () => this.fx?.fx.names() ?? Object.keys(options.view.fx?.defs ?? {}),
					list: () => this.fx?.fx.list() ?? []
				}
			})
			this.renderer = notYetPart<object>(undefined, 'editor.drawing.renderer', {
				kit,
				sync: (changes: Parameters<LiteWorldView['sync']>[0]) => lite.sync(changes),
				// (the world's own `groundChanged` moved what stands on the ground: `refresh`)
				groundChanged: () => {},
				setSelection: (ids: readonly number[]) => this.ringSelection(ids),
				setBrush: (point: Vec2 | null, radius: number) =>
					void rings.set(
						'brush',
						point ? { x: point.x, z: point.z, radius, width: Math.min(Math.max(radius * 0.03, 0.1), 0.3), color: BRUSH_RING } : null
					),
				spanOf: (id: number) => {
					const box = units?.boxOf(id)
					const entity = this.state.get(id)
					if (!box || !entity) return { bottom: 0, top: (entity?.def.radius ?? 0.5) * 2 }
					const ground = terrain.heightAt(entity.pos.x, entity.pos.z)
					return { bottom: box.min[1] - ground, top: box.max[1] - ground }
				},
				drawnBox: (id: number) => {
					const box = units?.boxOf(id)
					return box && { min: { x: box.min[0], y: box.min[1], z: box.min[2] }, max: { x: box.max[0], y: box.max[1], z: box.max[2] } }
				}
			}) as unknown as DrawingFace
			let debugShown: DebugViewKind | null = null
			this.debugView = {
				get shown() {
					return debugShown
				},
				show: (kind) => {
					// the one view the renderer has: how much of the sun reaches each pixel
					if (kind && kind !== 'cascades') notYet(`the debug view "${kind}"`)
					debugShown = kind === 'cascades' ? kind : null
					renderer.debug = debugShown ? 1 : 0
					return Promise.resolve()
				},
				frame: () => {},
				dispose: () => (renderer.debug = 0)
			}
			this.life.onDispose(() => this.debugView.dispose())
			this.life.onDispose(() => this.sounds?.dispose())
			this.life.onDispose(() => this.auditions?.dispose())
			this.life.onDispose(() => this.previews?.dispose())
			this.shownSize = { width: map.width, depth: map.depth }
			// what the world was made with is not drawn again as the first refresh comes round
			this.shownLook = this.lookNow()
			this.shownTransitions = this.transitionsNow()
			this.overlay = new Overlay(options.overlay)
			this.marks = this.life.own(new EditorMarks(renderer, rings, (x: number, z: number) => host.doc.terrain.heightAt(x, z)))
			// the effects, the sky, the weather, the map's effects and decals: bound to the world once they are made, and
			// told the map's look as it is by then
			void (parts.fx ?? createWorldFx)({
				renderer,
				canvas,
				terrain,
				defs: options.view.fx?.defs,
				url: (path) => host.assets.textureUrl(path),
				weather: options.view.world?.weather as never,
				decals: () => options.view.ground?.decals as never,
				regions: () => host.map.regions,
				units: () => units,
				focus: () => lite.camera.focus
			}).then(
				(made) => {
					if (this.life.disposed) return
					this.fx = made
					fxSlot = made.slot(this.fxContext())
					environmentParts.push(...made.parts)
					lite.environment.apply(this.environmentShown())
					this.shownDecals = null
					host.redraw()
				},
				(error: unknown) => {
					clientLog.warn('editor', 'the effects, the sky and the weather could not be made', { error: String(error) })
					notYet('the sky, the weather and the effects (they could not be made: see the Console)')
				}
			)
		} catch (error) {
			this.life.dispose()
			throw error
		}
	}

	/** What the effects' view is bound to of the world (`LiteWorldContext`), as the world itself hands it to a slot */
	private fxContext(): Parameters<WorldFx['slot']>[0] {
		const { lite, host } = this
		return {
			renderer: lite.renderer,
			terrain: lite.terrain,
			registry: lite.registry,
			state: lite.state,
			assets: lite.assets,
			ground: lite.terrainView,
			paint: lite.terrainView.paint,
			wind: lite.environment.wind,
			lights: lite.lights,
			daylight: lite.daylight,
			sees: () => true,
			explored: () => true,
			tileset: () => host.map.tileset,
			log: clientLog
		}
	}

	/** The layers of cells drawn by the world (`LiteCellLayers`); none where the game gives none for this renderer */
	private layerViews?: LiteCellLayers

	/** The layers as the editor reads them (`CellLayerViews`' names): a look set is the game's own for this renderer */
	private layersFace(notYet: (what: string) => void): DrawingLayers {
		return notYetPart<object>(undefined, 'editor.drawing.cellLayers', {
			of: (layer: string) => this.layerViews?.of(layer) ?? [],
			set: (layer: string, look: unknown) => {
				if (!this.layerViews) return notYet('the layers of cells drawn (GameView.ground.cellLayers: none under GameView.lite.layers)')
				// (the game's own look for this renderer, from its view's lite.layers, over one handed here)
				const own = (this.host.options.view as { lite?: { layers?: Record<string, LiteLayerFactories> } }).lite?.layers?.[layer]
				this.layerViews.set(layer, own ?? (typeof look === 'function' ? (look as LiteLayerFactories) : null))
			},
			layArea: (area: { x: number; z: number; width: number; depth: number } | 'all') => this.layerViews?.layArea(area),
			get drawn() {
				return 0
			}
		}) as unknown as DrawingLayers
	}

	// ---- the world's parts, for whoever draws over it: the editor's parts, the panels

	get terrainView(): DrawingFace {
		return this.lite.terrainView as unknown as DrawingFace
	}
	/** The scenery of the map, drawn as it is */
	get doodads(): DrawingFace {
		return this.sceneryFace
	}
	private sceneryFace!: DrawingFace
	/** The game's layers of cells, as the world draws them */
	get cellLayers(): DrawingLayers {
		return this.world.cellLayers
	}
	/** The picture finished after the view, as far as the editor sets it: the renderer's passes (`renderer.post.settings`) */
	readonly picture: DrawingFace = notYetPart<object>(undefined, 'editor.drawing.picture', {
		passes: [],
		cinematic: null,
		beneath: {},
		quality: 'on'
	}) as unknown as DrawingFace
	/** The lights besides the sun and the sky, as in play */
	get lights(): DrawingFace {
		return this.lite.lights as unknown as DrawingFace
	}
	/** What is emissive glowing past its edges: the world's (`LiteGlow`), its quality the renderer's glow layer's (`renderer.glow`) */
	get glow(): DrawingFace {
		return faceOf<DrawingFace>(() => this.lite.glow, {}, 'editor.drawing.glow')
	}
	/** Which things cast the sun's shadow: the map's say is the world's own (`LiteWorldView`), read by its views */
	readonly sceneShadows: DrawingFace = notYetPart<object>(undefined, 'editor.drawing.sceneShadows', {
		look: {},
		measure: () => {}
	}) as unknown as DrawingFace
	/** What the map says it looks like beyond its ground @internal */
	get environment(): DrawingFace {
		return faceOf<DrawingFace>(this.lite.environment, { mapDecals: this.fx?.mapDecals, mapFx: this.fx?.mapFx }, 'editor.drawing.environment')
	}

	/** The scenery merged by chunks as the game merges it: the game's say alone on this path */
	mergeScenery(_on: boolean): void {}

	/** Whether the map's units play their idle, or hold still in one pose (`EditorPrefs.animateUnits`) */
	get animateUnits(): boolean {
		return this.animating
	}
	set animateUnits(on: boolean) {
		this.animating = on
		this.standUnits()
	}
	private animating = false

	/** How units stand: as the rule of the map has it, but for a world running here, which is drawn as in play */
	private standUnits(): void {
		this.renderer.kit.unitsStand = this.worldShown ? undefined : this.animating ? 'idle' : 'still'
	}

	/** What takes it apart: everything it made, the last made first and the world last, also halfway through being made */
	disposing(): (() => void)[] {
		return [() => this.life.dispose()]
	}

	/**
	 * Draws the view as the editor's graphics say (`EditorPrefs.graphics`): the sun's shadows and their map's size, the
	 * anti-aliasing (MSAA is FXAA here), the picture's finish, the occlusion, the lamps and the pixels drawn
	 */
	applyGraphics(graphics: EditorGraphics): void {
		const { renderer } = this.parts
		const { settings } = renderer.post
		renderer.sun.shadows = graphics.shadows !== 'off'
		if (graphics.shadows !== 'off') {
			const map = SHADOW_MAPS[graphics.shadows]
			if (renderer.shadows.size !== map.size) renderer.shadows.size = map.size
			if (renderer.shadows.cascades !== map.cascades) renderer.shadows.cascades = Math.min(Math.max(map.cascades, 2), 3)
		}
		this.look ??= { bloom: settings.bloom, sharpen: settings.sharpen, occlusion: settings.occlusion }
		const on = graphics.picture !== 'off'
		settings.taa = graphics.antialias === 'taa'
		settings.fxaa = graphics.antialias !== 'off'
		settings.bloom = on ? this.look.bloom : 0
		settings.sharpen = on ? this.look.sharpen : 0
		settings.occlusion = on && graphics.occlusion !== 'off' ? this.look.occlusion : 0
		settings.occlusionQuality = graphics.occlusion === 'low' ? 'low' : 'high'
		settings.renderScale = graphics.renderScale
		this.lite.lights.enabled = graphics.lights !== 'off'
		// the glow past what is emissive: off, low (16 taps) or high, the renderer's glow layer's
		this.lite.glow.quality = graphics.glow
		renderer.post.reset()
	}
	/** The picture's finish as the renderer came with it: what "on" puts back */
	private look?: { bloom: number; sharpen: number; occlusion: number }

	/**
	 * A frame of what the map is now, before the renderer draws it: the light at the hour the editor shows, the world's
	 * views (the sun's shadows as far as the camera sees ground, the ground, the scenery, the sky, what stands on the
	 * map), the editor's marks, and the lines and names over it
	 */
	draw(dt: number): void {
		const { host, lite } = this
		const times = host.perf.phases
		let t = times.stamp()
		// what waited for a frame to be drawn: the one before this is
		if (this.afterFrame.size) for (const run of [...this.afterFrame]) run()
		lite.frameLight(dt)
		lite.frame(dt, this.alpha)
		this.marks.frame(dt)
		t = times.lap('world', t)
		this.overlay.draw(NO_BARS, host.lines.box, host.lines.regionLines(), host.lines.nameLabels())
		times.lap('overlay', t)
	}

	/** What the ground is drawn with: the map's tiles, textured as the game says */
	groundLooks(): GroundLooks {
		return this.lite.groundLooks(this.host.map.environment, this.host.map.tileset) as unknown as GroundLooks
	}

	/**
	 * What the sky, mist, sun, water and weather are drawn for: the map's look, and its regions where mist, weather,
	 * clouds or a zone of the picture lie over one by name (they move with the region)
	 */
	private lookNow(): { look: MapEnvironment | undefined; regions: number } {
		const look = this.host.map.environment
		const overRegions = [
			...(look?.mist?.areas ?? []),
			...(look?.weather?.areas ?? []),
			...(look?.cloudLayer?.patches ?? []),
			...(look?.pictureZones ?? [])
		].some((area) => 'region' in area.shape)
		return { look, regions: overRegions ? this.host.doc.objectsVersion : -1 }
	}

	/** What the ground's borders of tiles are drawn for: the map's borders, tiles and cliff */
	private transitionsNow(): readonly [unknown, unknown, unknown] {
		const look = this.host.map.environment
		return [look?.transitions, look?.tiles, look?.cliff]
	}

	/**
	 * The map's decals (`MapEnvironment.decals`), but those hidden, as they change: the look laid them all. And into the
	 * game played here, where they changed since it was given them (`client.setEnvironment`: on its screen alone, what
	 * the map's look is to it until it stops; nothing of it goes through the rules, as nothing of a decal does)
	 */
	private drawDecals(): void {
		const decals = this.host.map.environment?.decals
		if (decals !== this.shownDecals) {
			this.shownDecals = decals
			const hidden = this.host.hidden.has('decals')
			this.fx?.mapDecals.set(hidden ? [] : decals?.filter((decal) => !this.host.editorState.isHidden({ decal: decal.id })))
		}
		// the game played here, where what it draws is not what the map has (it was given a copy of the map as it started)
		const played = this.host.played
		if (!played) {
			this.pushedDecals = null
			return
		}
		if (this.pushedDecals === decals) return
		this.pushedDecals = decals
		if (JSON.stringify(played.mapEnvironment.decals ?? []) !== JSON.stringify(decals ?? [])) played.setEnvironment({ decals })
	}

	/**
	 * What of the view is drawn again at the next `refresh`, whatever the map says changed: the scenery, what is heard,
	 * the look (the sky, the mist, the weather, the ground's looks), the ground, the colours of the cells over it, what
	 * stands on the map, or all of it. For what the map does not say: the files the map brings, what is hidden
	 */
	invalidate(...parts: DrawnPart[]): void {
		const all = parts.includes('all')
		if (all || parts.includes('things')) this.redrawAll()
		if (all || parts.includes('doodads')) {
			this.shownDoodads = []
			this.shownDecals = null
		}
		if (all || parts.includes('sounds')) this.shownSounds = undefined
		if (all || parts.includes('look')) this.shownLook = this.shownTransitions = undefined
		if (all || parts.includes('ground')) this.shownTerrain = -1
		if (all || parts.includes('overlay')) this.laidOverlay = ''
		// (the next refresh goes through, however the map's version is)
		this.shownVersion = -1
	}

	/** The colour of each tile the map can be painted with, by its index: the game's, then those it does not have */
	tileColors(): Rgb[] {
		return tileColors(this.host.registry, layMapTiles(this.host.options.view.ground?.tiles, this.host.map.environment), this.host.map.tileset)
	}

	/** The models' pictures, taken on side views of the renderer (`ModelPreviews`) */
	private get pictures(): ModelPreviews {
		return (this.previews ??= new ModelPreviews(this.parts.renderer, 96, {
			modelUrl: (src) => this.host.assets.modelUrl(src),
			levelsOf: (src) => this.host.assets.levelsOf(src)
		}))
	}

	scatterPreview(look: string): Promise<string> {
		const model = this.host.options.view.units.looks[this.host.tool.brush.scatter]?.looks?.[look]
		if (!model) return Promise.reject(new Error(`no ${this.host.tool.brush.scatter} ${look}`))
		return this.pictures.image(model as never)
	}

	modelPreview(src: string): Promise<string> {
		return this.pictures.fileImage(this.host.assets.modelUrl(src))
	}

	modelInfo(src: string): Promise<ModelInfo> {
		return this.pictures.info(this.host.assets.modelUrl(src)) as unknown as Promise<ModelInfo>
	}

	// ---- keeping the view in line with the map

	private players(): PlayerState[] {
		const player = (id: PlayerId, name: string, team: number, color: [number, number, number], neutral = false): PlayerState => ({
			id,
			name,
			team,
			color,
			neutral,
			defeated: false,
			// the editor looks on from no side: everyone else's, as the rings were before
			relation: neutral ? 'neutral' : 'enemy'
		})
		return [
			player(MAP_NEUTRAL, 'Neutral', 0, NEUTRAL_COLOR, true),
			...this.host.map.players.map((p) => player(p.id, p.name, p.team, p.color)),
			player(MAP_CREEPS, 'Creeps', 1000, CREEP_COLOR)
		]
	}

	/** What the map looks like as a snapshot, so that the game's renderer can draw it */
	private snapshot(): Snapshot {
		const { registry } = this.host
		const entities: EntityState[] = []
		const describe = (id: number, type: string, owner: PlayerId, x: number, z: number, facing: number, scale = 1, look?: string): EntityState => {
			const state: EntityState = { id, type, owner, x, z, facing, health: baseStats(registry.unit(type), registry).health, visible: true }
			if (scale !== 1) state.scale = scale
			if (look) state.look = look
			return state
		}
		const owners = new Set(this.players().map((player) => player.id))
		for (const object of this.host.map.objects) {
			if (
				!registry.units.has(object.type) ||
				!owners.has(object.owner) ||
				this.host.hidden.has(this.host.selection.groupOf(object)) ||
				this.host.editorState.isHidden({ object: object.id })
			)
				continue
			entities.push(describe(object.id, object.type, object.owner, object.x, object.z, object.facing, object.scale, object.look))
		}
		for (const camp of this.host.map.camps) {
			if (this.host.hidden.has('camps')) break
			if (this.host.editorState.isHidden({ camp: camp.id })) continue
			const units = camp.units.filter((type) => registry.units.has(type)).slice(0, CAMP_SLOTS)
			const layout = campLayout(camp, units.length)
			units.forEach((type, i) =>
				entities.push(describe(CAMP_IDS + camp.id * CAMP_SLOTS + i, type, MAP_CREEPS, layout[i].x, layout[i].z, layout[i].facing))
			)
		}
		return { tick: 0, outcome: 'playing', entities, players: this.players(), projectiles: [], missiles: [], items: [], reveals: [], events: [] }
	}

	/** Brings the view in line with the map after a change */
	refresh(around?: { point: Vec2; radius: number }): void {
		const { doc } = this.host
		// the layers of cells as this map has them (the game's values, the map's own styles over them), before anything is
		// laid: what the grass is drawn by, a value the layers do not name drawn as the layer's look
		const layers = this.host.styles.layers()
		const valuesOf = (layer: (typeof layers)[number]) => `${layer.id}:${(layer.values ?? []).map((value) => value.value).join()}`
		const values = layers.map(valuesOf).join(';')
		if (values !== this.shownValues) {
			// (at first, what the parts were made with: the game's own)
			const was = new Set((this.shownValues || this.host.cellLayers.map(valuesOf).join(';')).split(';'))
			this.shownValues = values
			this.host.registry.cellLayers = layers
			// a layer whose values changed (a style made or taken away) given its look again: its parts read the values again
			const own = (this.host.options.view as { lite?: { layers?: Record<string, LiteLayerFactories> } }).lite?.layers
			for (const layer of layers) {
				if (was.has(valuesOf(layer)) || !own?.[layer.id] || !this.layerViews?.of(layer.id).length) continue
				this.layerViews.set(layer.id, own[layer.id])
			}
		}
		const terrainChanged = doc.terrainVersion !== this.shownTerrain
		let change: ReturnType<typeof doc.takeGroundChange> = null
		if (terrainChanged) {
			// only what changed: a stroke of a brush is a few cells, the map can be thousands
			change = doc.takeGroundChange()
			const { terrain } = doc
			const area = change === 'all' || !change ? undefined : change
			if (terrain.width !== this.shownSize.width || terrain.depth !== this.shownSize.depth) {
				// another size: the ground is made again, and the view kept on the map
				this.shownSize = { width: terrain.width, depth: terrain.depth }
				this.terrainView.rebuild()
				this.host.camera.lookAt(this.host.camera.focus)
			}
			// the ground drawn again where it changed, and what stands on it there with it: the scenery, the entities, the
			// map's lights, effects and decals, how low the shadows fall (the world's own, as a game's `ground` event has it)
			this.lite.groundChanged(area)
			this.shownTerrain = doc.terrainVersion
		}
		if (doc.version === this.shownVersion && !terrainChanged) {
			// a stroke ended: what is shown over the map is worked out again, once
			if (!around && this.overlayLate) {
				this.overlayLate = false
				this.layOverlay()
			}
			return
		}
		this.shownVersion = doc.version
		// what is shown over the map of what the rules make of it: once a stroke ends, not at each of its steps (each worked
		// out where every cell can be walked, all over the map, OD1)
		if (this.host.overlays.size || this.laidOverlay) {
			// what a brush paints that shows only over the map (pathing, a layer of cells, the looks of the cliffs) is laid as
			// it paints: not painted blind. What the rules work out over all of the map waits for the stroke to end
			const costly = (['walkable', 'buildable', 'slow'] as const).some((overlay) => this.host.overlays.has(overlay))
			if (around && costly) this.overlayLate = true
			else {
				this.overlayLate = false
				this.layOverlay()
			}
		}
		// the scenery, when it changed
		if (this.host.map.doodads !== this.shownDoodads) {
			this.shownDoodads = this.host.map.doodads
			this.doodads.set(
				this.host.hidden.has('doodads') ? [] : this.host.map.doodads.filter((doodad) => !this.host.editorState.isHidden({ doodad: doodad.id }))
			)
		}
		// the sky, mist, sun, water and weather as the map says they look, when that changed
		const look = this.lookNow()
		if (look.look !== this.shownLook?.look || look.regions !== this.shownLook?.regions) {
			// the borders of tiles are the ground's to draw, as its textures are
			const transitions = this.transitionsNow()
			if (!this.shownTransitions || transitions.some((part, i) => part !== this.shownTransitions![i])) {
				this.shownTransitions = transitions
				this.terrainView.setLooks(this.groundLooks())
			}
			this.shownLook = look
			this.lite.environment.apply(this.environmentShown())
			this.parts.renderer.clearColour = backdropOf(look.look, this.host.options.view.world?.environment)
			this.lite.daylight.update(this.previewHour)
			this.shownDecals = null
		}
		this.drawDecals()
		// TODO(lite) the bushes as the map says they look (`MapEnvironment.bushes`): no layer is drawn on this path
		// what is heard, when it is, as the map has it now
		const sounds = [this.host.map.environment?.sounds, this.host.map.environment?.music] as const
		if (this.sounds && (!this.shownSounds || sounds[0] !== this.shownSounds[0] || sounds[1] !== this.shownSounds[1])) {
			this.shownSounds = sounds
			this.sounds.setEmitters(this.host.map.environment?.sounds)
			// and the waterfalls', where their look names a sound: as they are found again
			// TODO(lite) the waterfalls' own sound (`WaterfallView` has no emitters yet)
			this.sounds.setMusic(this.host.map.environment?.music ?? this.host.view.sounds?.music ?? [])
		}

		// a world runs in the editor (the cinematic preview's): what stands on the map is its, by its snapshots, until it is put
		// away; the map's things are drawn again then, as they are by then
		if (this.worldShown) {
			if (!around) this.host.changes.mark('map')
			return
		}
		// the ground alone changed (a stroke of a brush): what stands on it is as it was, only placed again where the ground
		// moved under it, and nothing of it is worked out again (14k trees made a snapshot of each step of a stroke)
		if (doc.objectsVersion === this.shownObjects) {
			if (terrainChanged) {
				this.updateMarkers()
				this.updateStrangers()
				this.ringSelection(this.ringed)
			}
			if (!around) this.host.changes.mark('map')
			return
		}
		this.shownObjects = doc.objectsVersion

		const snapshot = this.snapshot()
		// what changed looks, owner or place is drawn anew: trees and mines are only placed once
		const forced: EntityView[] = []
		const seen = new Set<number>()
		for (const entity of snapshot.entities) {
			seen.add(entity.id)
			const looks = `${entity.type}|${entity.owner}|${entity.look ?? ''}`
			const key = `${looks}|${entity.x}|${entity.z}|${entity.facing}|${entity.scale ?? 1}`
			const before = this.keys.get(entity.id)
			this.keys.set(entity.id, key)
			const view = this.state.entities.get(entity.id)
			if (!view) continue
			// another look is drawn anew; one only moved, turned or resized is moved, as in play (its model stays, with what
			// it plays), but for what stands still in play and is placed once (trees, mines)
			const moved = before !== undefined && before !== key && (!before.startsWith(`${looks}|`) || view.isResource || this.placedOnce(view))
			const lifted =
				terrainChanged && view.isResource && (!around || Math.hypot(entity.x - around.point.x, entity.z - around.point.z) < around.radius + 3)
			if (moved || lifted) {
				this.state.entities.delete(entity.id)
				forced.push(view)
			}
		}
		for (const id of this.keys.keys()) if (!seen.has(id)) this.keys.delete(id)
		const changes = this.state.apply(snapshot)
		this.renderer.sync({ added: changes.added, removed: [...forced, ...changes.removed], changed: changes.changed, landed: [], events: [] })
		this.host.selection.dropMissing()
		this.host.pin.dropMissing()
		this.strangers = doc.info.strangers().objects
		this.host.lines.named = this.host.lines.namedThings()
		this.renderer.setSelection(this.renderIds())
		this.updateMarkers()
		this.updateStrangers()
		// the panels read the editor again, but not on every step of a stroke of a brush (`around`): that is every
		// frame, and all of them read again is most of what a frame costs. They read it as the stroke ends
		if (!around) this.host.changes.mark('map')
	}

	/**
	 * Draws what stands on the map from a world running in the editor (`worldShown`: the cinematic preview's, CN3) in the
	 * place of the map's objects, or the map's objects again (`false`: the world put away). The world's units are drawn
	 * by their own ids, which are not the map's: the selection's rings go while it shows
	 */
	showWorld(on: boolean): void {
		if (this.worldShown === on) return
		this.worldShown = on
		this.standUnits()
		this.alpha = 1
		// whichever stood there is taken off whole: the other's ids are not its
		this.redrawAll()
		if (on) this.renderer.setSelection([])
		else this.refresh()
	}

	/**
	 * A snapshot of the world running in the editor (`showWorld`), drawn as a game's client draws one: what came, went
	 * or changed is told to the renderer; `alpha` is how far between its last two ticks the next frame is drawn
	 */
	showSnapshot(snapshot: Snapshot, alpha = 1): void {
		if (!this.worldShown) return
		this.alpha = alpha
		this.renderer.sync(this.state.apply(snapshot))
	}

	/** How far between the shown world's last two ticks the next frame is drawn (`showSnapshot`), as it moves on between snapshots */
	setAlpha(alpha: number): void {
		if (this.worldShown) this.alpha = alpha
	}

	/** What the renderer places once, not as it moves: what stands still in play (a building, a tree, a mine) */
	private placedOnce(view: EntityView): boolean {
		return view.isBuilding
	}

	/** Ids the renderer knows the selection by */
	renderIds(): number[] {
		const strange = new Set(this.strangers.map((object) => object.id))
		const ids = [...this.host.selection.ids('objects')].filter((id) => !strange.has(id))
		for (const id of this.host.selection.ids('camps')) {
			const camp = this.host.doc.objects.camp(id)
			camp?.units.forEach((_, i) => ids.push(CAMP_IDS + id * CAMP_SLOTS + i))
		}
		return ids
	}

	/**
	 * Shows or hides what the editor alone draws in the scene, for a picture of the view (`viewPicture`): the flags at
	 * the starts, the boxes of things of no type. The overlays are the editor's to take off and lay again
	 */
	showEditorMarks(shown: boolean): void {
		this.marks.shown = shown
		this.ringSelection(shown ? this.renderIds() : [])
	}

	/** A flag at each start location, in the color of its player */
	private updateMarkers(): void {
		this.marks.setStarts(
			this.host.map.players
				.filter((player) => player.start)
				.map((player) => ({ id: player.id, color: player.color, x: player.start!.x, z: player.start!.z }))
		)
	}

	/** A box where each thing of a type the game does not have stands, brighter when it is selected */
	updateStrangers(): void {
		const selected = this.host.selection.ids('objects')
		this.marks.setStrangers(
			this.strangers.map((object) => ({ id: object.id, x: object.x, z: object.z, facing: object.facing, selected: selected.has(object.id) }))
		)
	}

	/**
	 * A ring on the ground under each thing selected, the first few (the ground draws sixteen circles in all, the
	 * brush's among them): where it stands now, as wide as its type says
	 */
	private ringSelection(ids: readonly number[]): void {
		const { rings } = this.lite.terrainView
		this.ringed = [...ids]
		for (let i = 0; i < SELECTION_RINGS; i++) {
			const view = i < ids.length ? this.state.get(ids[i]) : undefined
			rings.set(`select:${i}`, view ? { x: view.pos.x, z: view.pos.z, radius: view.def.radius + 0.25, width: 0.1, color: SELECT_RING } : null)
		}
	}

	get hearing(): boolean {
		return this.sounds !== undefined
	}

	hear(on: boolean): void {
		if (!on) {
			this.sounds?.dispose()
			this.sounds = undefined
		} else if (!this.sounds) {
			this.sounds = new SoundPlayer(
				() => ({ x: this.host.camera.focus.x, z: this.host.camera.focus.z, yaw: this.host.camera.yaw }),
				this.host.view.sounds?.hearing,
				this.host.assets,
				this.host.limits
			)
			this.sounds.mixer.configure(this.host.view.sounds?.mix)
			this.sounds.define(this.host.sounds.defs())
		}
		// the weather's sound is heard with the rest, or not
		this.invalidate('sounds', 'look')
		this.host.changes.mark('map')
	}

	/**
	 * How the sounds are played as the game's view and its `sounds.json` say now (`editor.sounds.defs`): the map's, heard
	 * here, put there again with it
	 */
	soundsDefined(): void {
		if (!this.sounds) return
		this.sounds.define(this.host.sounds.defs())
		this.invalidate('sounds')
		this.host.changes.mark('map')
	}

	/**
	 * Plays a sound as `def` says, at once and not from a place of the map: on the player of the map's sounds while they
	 * are heard, else on one of its own. Whether there was a file of it (`SoundPlayer.audition`)
	 */
	audition(name: string, def: SoundDef): boolean {
		const player = this.sounds ?? (this.auditions ??= new SoundPlayer(() => ({ x: 0, z: 0, yaw: 0 }), undefined, this.host.assets, this.host.limits))
		return player.audition(name, def)
	}

	/** Draws the models of a prefab about to be put down, where each would stand, or takes them away with null */
	showPrefabModels(parts: readonly PrefabModel[] | null): void {
		// TODO(lite) the models themselves, see-through: a box where each would stand
		this.marks.setDraft(parts?.map((part) => ({ x: part.x, z: part.z, facing: part.yaw })) ?? [])
	}

	/**
	 * The things and camps being dragged by hand: their units stand as they go, moved and not walked (`RenderKit.placing`).
	 * None to let them go
	 */
	placing(objects: readonly number[], camps: readonly number[] = []): void {
		const { placing } = this.renderer.kit
		placing.clear()
		for (const id of objects) placing.add(id)
		for (const id of camps) this.host.doc.objects.camp(id)?.units.forEach((_, i) => placing.add(CAMP_IDS + id * CAMP_SLOTS + i))
	}

	showGhost(type: string | null, ground?: Vec2, fits = true): void {
		// TODO(lite) the game's own preview of what is put down (`GameView.input.placement`): a ring as wide as the type,
		// red where it does not fit
		this.marks.setGhost(type && ground ? { x: ground.x, z: ground.z, radius: this.host.registry.unit(type).radius, fits } : null)
	}

	/** Draws the scene as a debug view, or as it is (`null`) */
	showDebugView(kind: DebugViewKind | null): Promise<void> {
		return this.debugView.show(kind)
	}

	/** Lays the colours of the cells over the ground for the overlays that are on, when the map changed since */
	layOverlay(): void {
		const { overlays, doc } = this.host
		const cells = (['walkable', 'buildable', 'slow', 'levels'] as const).filter((overlay) => overlays.has(overlay))
		this.terrainView.setGrid(overlays.has('grid'))
		if (overlays.has('triangles')) this.parts.notYet('the Triangles overlay')
		if (overlays.has('detail')) this.parts.notYet('the Detail levels overlay')
		// the game's layers of cells, with the map's own styles: all of them with their overlay on, the one painted while
		// its brush or the Patch tool is picked, those of grass and bushes with the Grass styles on
		const { styles } = this.host
		const cellLayers = styles.layers()
		const { picked: tool, brush } = this.host.tool
		const painting = tool.kind === 'brush' && tool.brush === 'cells' ? brush.cellLayer : tool.kind === 'patch' ? tool.layer : undefined
		const layers = cellLayers.filter(
			(layer) => overlays.has('cells') || layer.id === painting || (overlays.has('styles') && styles.isFoliage(layer.id))
		)
		// the cells the Patch tool picked, outlined, while it is picked
		const { selection } = styles
		const picked = tool.kind === 'patch' && selection.size && selection.layer === tool.layer ? selection : undefined
		// what is kept off cells by hand, while its brush is picked
		const pathing = tool.kind === 'brush' && tool.brush === 'pathing' ? (this.host.map.pathing ?? new Uint8Array(0)) : undefined
		// the looks of the walls of cliffs painted, while their brush is picked
		const cliffLooks = painting === CLIFF_LOOKS_LAYER ? (doc.terrain.cells[CLIFF_LOOKS_LAYER] ?? new Uint8Array(0)) : undefined
		// shown on the walls alone: what a look changes
		const walls = cliffLooks && cliffCells(doc.terrain)
		// what happened to the grass and the patches that hide, as the map has them
		const grass = new Set((['grassState', 'hiding'] as const).filter((overlay) => overlays.has(overlay)))
		const key =
			cells.length || layers.length || pathing || cliffLooks || grass.size
				? `${cells.join()}:${layers.map((layer) => layer.id).join()}:${[...grass].join()}:${pathing ? 'pathing' : ''}:${cliffLooks ? 'cliffLooks' : ''}:${doc.version}:${doc.terrainVersion}:${styles.version}:${picked ? 'picked' : ''}`
				: ''
		if (key === this.laidOverlay) return
		this.laidOverlay = key
		if (!cells.length && !layers.length && !pathing && !cliffLooks && !grass.size) {
			this.terrainView.setOverlay(null)
			return
		}
		const { terrain } = doc
		const { width, depth, levels } = terrain
		const pixels = new Uint8Array(width * depth * 4)
		const foliage =
			grass.size && width === this.host.map.width && depth === this.host.map.depth
				? foliageOverlayPixels(grass, mapFoliageSource(doc, styles)).pixels
				: undefined
		const need = overlays.has('walkable') || overlays.has('buildable')
		const { open, built } = need ? mapCells(this.host.map, this.host.registry, terrain, true) : { open: undefined, built: undefined }
		const grid = overlays.has('buildable') ? new BuildGrid(terrain) : undefined
		// how fast one walks over each tile and each layer of cells, where the ground has a say (slow ground)
		const { registry } = this.host
		const tileSpeeds = overlays.has('slow') ? [1, ...registry.tiles.map((tile) => tile.speed ?? 1)] : undefined
		const slowLayers = overlays.has('slow') ? registry.cellLayers.filter((layer) => layer.speed !== undefined) : []
		// each style's colour, by layer and value: its own, or one of its own round the wheel (`styleColor`)
		const tints = layers.map((layer) => {
			const by: (readonly number[] | undefined)[] = []
			for (const value of layer.values ?? [{ value: 1, name: layer.name }])
				by[value.value] = styleColor(layer, value).map((each) => Math.round(each * 255))
			return by
		})
		for (let c = 0; c < width * depth; c++) {
			const x = c % width
			const z = (c - x) / width
			let color: readonly number[] | undefined
			let alpha = 0
			if (overlays.has('levels')) {
				color = LEVEL_COLORS[Math.min(levels[c], LEVEL_COLORS.length - 1)]
				alpha = 0.4
			}
			if (tileSpeeds) {
				let speed = tileSpeeds[terrain.tiles[c]] ?? 1
				for (const layer of slowLayers) if (terrain.cells[layer.id]?.[c]) speed *= layer.speed!
				if (speed < 1) {
					color = [120, 70, 200]
					alpha = 0.3 + 0.5 * Math.min(1 - speed, 1)
				} else if (speed > 1) {
					color = [240, 220, 80]
					alpha = 0.35
				}
			}
			if (grid && grid.isBuildable(x, z) && !built![c]) {
				color = [60, 220, 90]
				alpha = 0.45
			}
			if (overlays.has('walkable') && !open![c]) {
				color = [220, 40, 40]
				alpha = 0.55
			}
			for (let i = 0; i < layers.length; i++) {
				const value = terrain.cells[layers[i].id]?.[c]
				if (!value) continue
				// a value the layer names nothing of (a style the game dropped): the layer's colour
				color = tints[i][value] ?? (layers[i].color ?? [0.9, 0.3, 0.9]).map((each) => Math.round(each * 255))
				alpha = 0.5
			}
			// the cells picked: light, their edge (a cell picked beside one that is not) lighter
			if (picked?.has(c)) {
				const edge =
					x === 0 ||
					z === 0 ||
					x === width - 1 ||
					z === depth - 1 ||
					!picked.has(c - 1) ||
					!picked.has(c + 1) ||
					!picked.has(c - width) ||
					!picked.has(c + width)
				color = edge ? [255, 255, 255] : color ? color.map((each) => Math.round(each * 0.5 + 127)) : [200, 220, 255]
				alpha = edge ? 0.9 : 0.45
			}
			if (cliffLooks?.[c] && walls?.[c]) {
				color = cliffLookColor(cliffLooks[c]).map((each) => Math.round(each * 255))
				// light, so the walls' shape shows through
				alpha = 0.3
			}
			if (pathing?.[c]) {
				color = pathing[c] >= BLOCKS_WALK ? PATHING_WALL : PATHING_NO_BUILD
				alpha = 0.6
			}
			// the grass's state and the patches that hide, over what the other overlays show
			if (foliage?.[c * 4 + 3]) {
				color = [foliage[c * 4], foliage[c * 4 + 1], foliage[c * 4 + 2]]
				alpha = foliage[c * 4 + 3] / 255
			}
			if (color) pixels.set([color[0], color[1], color[2], Math.round(alpha * 255)], c * 4)
		}
		this.terrainView.setOverlay(pixels)
	}

	/** Everything on the map drawn anew: after another map opened, or a unit type got a new look */
	private redrawAll(): void {
		this.renderer.sync({ added: [], removed: [...this.state.entities.values()], changed: [], landed: [], events: [] })
		this.state.entities.clear()
		this.keys.clear()
		this.shownVersion = -1
		this.shownObjects = -1
	}

	showHour(hour: number): void {
		this.previewHour = hour
		this.lite.daylight.update(hour)
	}

	/** The map's look as it is shown: its own, in the wind shown (`showWind`) where one is */
	private environmentShown(): MapEnvironment | undefined {
		const environment = this.host.map.environment
		return this.previewWind ? { ...environment, wind: this.previewWind } : environment
	}

	/**
	 * Shows the map in a wind, to judge how its grass and bushes sway: the editor's, never the map's (a game played here
	 * has the map's). None for the map's own again
	 */
	showWind(wind: MapWind | undefined): void {
		if (JSON.stringify(wind) === JSON.stringify(this.previewWind)) return
		this.previewWind = wind && { ...wind }
		this.lite.environment.apply(this.environmentShown())
		this.lite.daylight.update(this.previewHour)
		this.host.redraw()
	}

	/** The wind the map is shown in where it is not the map's (`showWind`) */
	get windShown(): MapWind | undefined {
		return this.previewWind
	}

	/** A pass of the game's own drawn in the view, or not: the picture seen without it, and with it again */
	drawPass(pass: PicturePass, on: boolean): void {
		pass.enabled = on
		this.parts.notYet("the game's own passes over the picture")
		this.host.redraw()
	}

	/** The zone of the picture shown whole wherever the camera looks (its Look panel's "See it here"), by its id: none for as the camera looks */
	get shownZone(): number | undefined {
		return this.lite.environment.zones.preview
	}

	/** Shows a zone of the picture whole wherever the camera looks, its look, mist and light, to set it from afar; none for as the camera looks */
	showZone(id: number | undefined): void {
		this.lite.environment.zones.preview = id
		this.host.redraw()
	}
}

/** A lite drawing under the type the editor and its parts hold what draws the map by */
export const asDrawing = (drawing: LiteEditorDrawing): EditorDrawing => drawing as unknown as EditorDrawing
