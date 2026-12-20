import type { AreaShape, Vec2 } from '@v12-engine/engine'
import type { ScreenRect } from '@v12-engine/client/common'
import type { ModelInfo } from '@v12-engine/client/lite-views'
import type { MapWind, PicturePass } from '@v12-engine/client'
import type { ByCollection, Named } from '#editor/editor/MapEditor'
import type { EditorDrawing } from './drawing'
import type { EditorLines } from './lines'
import type { EditorPanelScene } from './panelScene'
import type { EditorPickRequests, MapPickOptions } from './pickRequests'
import type { EditorPicking } from './picking'
import type { PrefabModel } from './prefabGhost'
import { EditorFoliagePreview, type FoliagePreviewHost } from '../foliagePreview'

/**
 * The parts of the editor the screen is made of: what is drawn, the lines over it, picking from it
 *
 * @beta
 */
export interface ScreenHost {
	/** The part that draws the map */
	readonly drawing: EditorDrawing
	/** The part that draws the lines and names over the map */
	readonly lines: EditorLines
	/** The part that picks on the map from the screen */
	readonly picking: EditorPicking
	/** The part that serves the requests for a pick from the scene */
	readonly pickRequests: EditorPickRequests
	/** The part that draws a panel's own view of the editor's scene */
	readonly panelScene: EditorPanelScene
	/** Where the camera looks */
	readonly camera: { readonly focus: Vec2 }
	/** The ground under the pointer: none off the map */
	readonly hovered: Vec2 | null
	/** The styles of grass and bushes, with the Patch tool's selection */
	readonly styles: FoliagePreviewHost['styles']
	/** Draws the view again, as a change does */
	redraw(): void
}

/**
 * The scene the map is drawn in, as the editor shows it: what is under a point of the view, what a tool shows over the
 * map while it works (a box, a brush, a ghost, a draft), what is done each frame, the pictures of models and scatter,
 * the map's sounds and its hour.
 *
 * A part of the editor, as it gives it (`editor.screen`)
 *
 * @beta
 */
export class EditorScreen {
	/**
	 * What the Grass and bushes fold shows of a look for a moment (`EditorFoliagePreview`): a walker crossing a patch, a
	 * fire, a patch ruined and growing back, a gust, the levels from afar. The view's alone: never the map's, never saved
	 */
	readonly foliage: EditorFoliagePreview

	constructor(private readonly host: ScreenHost) {
		this.foliage = new EditorFoliagePreview({
			get drawing() {
				return host.drawing
			},
			get camera() {
				return host.camera
			},
			get hovered() {
				return host.hovered
			},
			get styles() {
				return host.styles
			},
			onFrame: (run) => host.panelScene.onFrame(run),
			redraw: () => host.redraw()
		})
	}

	/** The ground under a point of the view, none off the map */
	groundAt(x: number, y: number): Vec2 | null {
		return this.host.picking.groundAt(x, y)
	}

	/** What is under a point of the view: an object, a camp, or a region (by its outline or its name), a point or a path */
	pickAt(x: number, y: number, options: { through?: boolean } = {}): Named | null {
		return this.host.picking.pickAt(x, y, options)
	}

	/**
	 * What is drawn inside a box on the screen, or a lasso (its corners in order), and can be picked, by kind (for the
	 * selection to take: `add`, `replace`)
	 */
	selectIn(area: ScreenRect | readonly { x: number; y: number }[]): ByCollection<number[]> {
		return this.host.picking.selectIn(area)
	}

	/**
	 * Something to do before each frame the editor draws, with the seconds since the last: for code of a game's own
	 * outside a panel (a panel's is `panel.frame`, which goes with the panel). One that throws is taken out and said in
	 * the Console, and the editor draws on. Gives back what stops it
	 */
	onFrame(run: (dt: number) => void): () => void {
		return this.host.panelScene.onFrame(run)
	}

	/**
	 * Asks for the next click in the scene (or every one, `many`): it goes to `pick` with the ground under it, its cell
	 * and what stands there (`MapPick`), not to the picked tool; the pointer is told of meanwhile (`hover`); Escape
	 * stops asking (`cancelled`), as does another request. The status line says `hint` while it asks, and the pointer
	 * is a target. A panel's own is `panel.pick`, which stops with the panel. Gives back what stops asking
	 */
	pickFromScene(options: MapPickOptions): () => void {
		return this.host.pickRequests.ask(options)
	}

	/** Draws the box a selection is dragged out with, or takes it away with null */
	showBox(box: ScreenRect | null): void {
		this.host.lines.showBox(box)
	}

	/** Draws the lasso a selection is drawn with (its corners in order, closed), or takes it away with null */
	showLasso(corners: readonly { x: number; y: number }[] | null): void {
		this.host.lines.lasso = corners
	}

	/** Shows the circle a brush covers, or takes it away with null */
	showBrush(point: Vec2 | null, radius: number, shape: 'round' | 'square' = 'round'): void {
		this.host.lines.showBrush(point, radius, shape)
	}

	/** Shows what is about to be put down where it would go, red when it does not fit. Null takes it away */
	showGhost(type: string | null, ground?: Vec2, fits = true): void {
		this.host.drawing.showGhost(type, ground, fits)
	}

	/** A prefab about to be put down, drawn on the ground: each part's footprint, red where it does not fit */
	showPrefabDraft(parts: { shape: AreaShape; fits: boolean }[] | null): void {
		this.host.lines.showPrefabDraft(parts)
	}

	/** The models of a prefab about to be put down, see-through where each would stand. Null takes them away */
	showPrefabModels(parts: readonly PrefabModel[] | null): void {
		this.host.drawing.showPrefabModels(parts)
	}

	/** The things and camps a drag moves by hand: they stand as they go, not walk. None when it is over */
	placing(objects: readonly number[], camps: readonly number[] = []): void {
		this.host.drawing.placing(objects, camps)
	}

	/** Shows a region being marked out, before it is one. Null takes it away */
	showRegionDraft(shape: AreaShape | null): void {
		this.host.lines.showRegionDraft(shape)
	}

	/** A picture of a kind of what is scattered, as a data URL */
	scatterPreview(look: string): Promise<string> {
		return this.host.drawing.scatterPreview(look)
	}

	/** A picture of a model of the game's folder or the shared one, by its path in `models/`, as a data URL */
	modelPreview(src: string): Promise<string> {
		return this.host.drawing.modelPreview(src)
	}

	/** What there is in a model of the game's folder or the shared one: triangles, bones, animations */
	modelInfo(src: string): Promise<ModelInfo> {
		return this.host.drawing.modelInfo(src)
	}

	/** Whether the sounds of the map are heard while editing */
	get hearing(): boolean {
		return this.host.drawing.hearing
	}

	/** Hears the sounds of the map and its music while editing, from where the camera looks, or stops */
	hear(on: boolean): void {
		this.host.drawing.hear(on)
	}

	/** Shows the map at an hour of the day, to see it by night. The editor's, not the map's: see `MapEditor.setDay` */
	showHour(hour: number): void {
		this.host.drawing.showHour(hour)
	}

	/**
	 * Shows the map in a wind, to judge how its grass and bushes sway (the Grass and bushes fold's preview wind): the
	 * editor's, never saved, nor the wind of a game played here. None for the map's own wind again
	 */
	showWind(wind: MapWind | undefined): void {
		this.host.drawing.showWind(wind)
	}

	/** The wind the map is shown in where it is not the map's own (`showWind`) */
	get windShown(): MapWind | undefined {
		return this.host.drawing.windShown
	}

	/**
	 * The game's own passes over the picture (`GameView.world.passes`), as the editor's view draws them: each drawn
	 * once its shader is ready, and turned off here (`enabled`) to see the picture without it
	 */
	get passes(): readonly PicturePass[] {
		return this.host.drawing.picture.passes
	}

	/** A pass of the game's own drawn in the editor's view, or not (`passes`): the picture seen without it, and with it again */
	drawPass(pass: PicturePass, on: boolean): void {
		this.host.drawing.drawPass(pass, on)
	}

	/** The zone of the picture shown whole wherever the camera looks, by its id (`showZone`) */
	get shownZone(): number | undefined {
		return this.host.drawing.shownZone
	}

	/**
	 * Shows a zone of the picture (`MapPictureZone`) whole wherever the camera looks: its look, mist and light, to set it
	 * without going there. None (`undefined`) for each as much as the camera looks into it, as in the game
	 */
	showZone(id: number | undefined): void {
		this.host.drawing.showZone(id)
	}
}
