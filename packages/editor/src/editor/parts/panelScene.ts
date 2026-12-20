import { errorFields } from '@v12-engine/engine'
import { clientLog } from '@v12-engine/client/common'
import type { EditorBus, MapChange } from '#editor/editor/bus'

/*
 * What a panel draws into the editor's view, and what it does each frame (editor-panels D1): a panel shows the rings
 * of a wave's spawns, the lanes of a MOBA, the heat of a threat map, as lines in the world of its own. Everything a
 * panel starts here is tied to the panel: hidden while the panel is (behind another's tab, put away), taken away when
 * it closes, made again when the map changes if the panel asked. A frame hook that throws is taken out and said in the
 * Console, so a panel's mistake never stops the editor drawing.
 */

/**
 * What a panel's drawing gives back (`panel.draw`): something with a `dispose` to call as it is taken away, or nothing
 *
 * @beta
 */
export type PanelDrawing = { dispose(): void } | void

/**
 * How a panel's drawing is kept (`panel.draw`)
 *
 * @beta
 */
export interface PanelDrawOptions {
	/** Drawn while the panel cannot be seen too (behind another's tab, put away). Only while it shows, when left out */
	hidden?: boolean
	/** Seen through everything, as the handles of the selection are: in the world, hidden by what is before it, when left out */
	onTop?: boolean
	/**
	 * Made again as the map changes (`map.changed`): on every change (`true`), or on those the function says yes to
	 * (`(change) => change.parts.has('paths')`). Kept as it was made when left out. Made again only while it shows; a
	 * change while it is hidden makes it again as it shows
	 */
	again?: boolean | ((change: MapChange) => boolean)
}

/** A point of the world, as a panel's lines take it */
interface PanelPoint {
	x: number
	y: number
	z: number
}

/** How a line of a panel's is drawn: its width in pixels (2), how opaque (1) */
interface PanelLineOptions {
	width?: number
	alpha?: number
}

/**
 * What a panel draws into the editor's view with (`panel.draw`, a lane's `draw`): lines in the world a few pixels wide,
 * said once as it is made, drawn every frame while it shows, unlit and never picked. Colours from 0 to 1
 *
 * @beta
 */
export interface PanelLines {
	/** What tells it from what is not lines (`isLitePanelScene`) */
	readonly lite: true
	/** A line from one point to another */
	line(a: PanelPoint, b: PanelPoint, colour?: readonly number[], options?: PanelLineOptions): void
	/** A line through points, closed back to the first where asked */
	path(points: readonly PanelPoint[], colour?: readonly number[], options?: PanelLineOptions & { closed?: boolean }): void
	/** A ring flat about a point */
	circle(middle: PanelPoint, radius: number, colour?: readonly number[], options?: PanelLineOptions): void
}

/**
 * The lines a panel draws with, by their former name
 *
 * @beta
 */
export type LitePanelScene = PanelLines

/**
 * Whether what a panel's maker is handed is lines (`PanelLines`): always, now
 *
 * @beta
 */
export function isLitePanelScene(scene: unknown): scene is PanelLines {
	return !!scene && (scene as { lite?: unknown }).lite === true
}

/** What the part needs of the editor */
interface PanelSceneHost {
	/** The editor's stage: lines of a stream of the panel's own (`panelLines`; said once where the stage has none) */
	readonly stage?: {
		notYet(what: string): void
		panelLines?(name: string, onTop: boolean, onFrame: (run: () => void) => () => void): LitePanelLinesHandle
	}
	readonly bus: EditorBus
}

/** A drawing's lines on the lite stage, as the part keeps them (`lite/panelLines.ts`) */
export interface LitePanelLinesHandle {
	readonly scene: PanelLines
	show(shown: boolean): void
	clear(): void
	dispose(): void
}

/** A panel as the part knows it: its id, what it is called, and whether it can be seen now */
export interface DrawingPanel {
	readonly id: string
	title(): string
	shown(): boolean
	/** Something of the panel's threw: said in the Console and shown in the panel (`PanelHandle.failed`) */
	failed?(error: unknown, where: string): void
}

/** Says a panel's failure: through the panel where it can, in the Console otherwise */
export function panelFailed(panel: DrawingPanel, error: unknown, where: string, words: string): void {
	if (panel.failed) panel.failed(error, where)
	else clientLog.error('editor', words, { panel: panel.id, error: errorFields(error) })
}

/** One drawing of a panel's: its lines, how to make it, and what it made */
interface Drawing {
	panel: DrawingPanel
	lines: LitePanelLinesHandle
	make: (lines: PanelLines) => PanelDrawing
	options: PanelDrawOptions
	made?: PanelDrawing
	/** Whether it needs making again as it next shows (the map changed while it was hidden) */
	stale: boolean
	stopChanges?: () => void
}

/** A frame hook of a panel's */
interface FrameHook {
	panel: DrawingPanel
	run: (dt: number) => void
}

/**
 * What the panels draw into the scene, and their frame hooks (editor-panels D1).
 *
 * A part of `EditorClient`, which hands on to it: what each thing here that the editor has too does is said there
 */
export class EditorPanelScene {
	private readonly drawings = new Set<Drawing>()
	private readonly hooks = new Set<FrameHook>()
	/** Hooks of the editor's own, or a game's outside a panel (`editor.onFrame`) */
	private readonly plain = new Set<(dt: number) => void>()

	constructor(private readonly host: PanelSceneHost) {}

	/**
	 * Draws something of a panel's into the scene: made now (or as the panel shows), taken away as the panel closes,
	 * hidden while it cannot be seen, made again on the map's changes as asked. Gives back what takes it away sooner
	 */
	draw(panel: DrawingPanel, make: (lines: PanelLines) => PanelDrawing, options: PanelDrawOptions = {}): () => void {
		const { stage } = this.host
		if (!stage?.panelLines) {
			stage?.notYet(`what the ${panel.title()} panel draws into the view (panel.draw)`)
			return () => {}
		}
		// lines of its own, said again each frame while it shows
		const lines = stage.panelLines(panel.id, !!options.onTop, (run) => this.onFrame(run))
		const drawing: Drawing = { panel, lines, make, options, stale: true }
		this.drawings.add(drawing)
		if (options.again) {
			const wanted = options.again === true ? () => true : options.again
			drawing.stopChanges = this.host.bus.on('map.changed', (change) => {
				if (!wanted(change)) return
				drawing.stale = true
				this.refresh(drawing)
			})
		}
		this.refresh(drawing)
		return () => this.remove(drawing)
	}

	/** A panel can be seen, or no longer: what it drew is shown or hidden, and made again where it waited to be */
	shown(panel: DrawingPanel): void {
		for (const drawing of this.drawings) if (drawing.panel === panel) this.refresh(drawing)
	}

	/** A panel closed: what it drew and its frame hooks go with it */
	closed(panel: DrawingPanel): void {
		for (const drawing of [...this.drawings]) if (drawing.panel === panel) this.remove(drawing)
		for (const hook of [...this.hooks]) if (hook.panel === panel) this.hooks.delete(hook)
	}

	/** Something to do before each frame while the panel shows. Gives back what stops it */
	frame(panel: DrawingPanel, run: (dt: number) => void): () => void {
		const hook: FrameHook = { panel, run }
		this.hooks.add(hook)
		return () => void this.hooks.delete(hook)
	}

	/** Something to do before each frame, of no panel's (`editor.onFrame`). Gives back what stops it */
	onFrame(run: (dt: number) => void): () => void {
		this.plain.add(run)
		return () => void this.plain.delete(run)
	}

	/**
	 * A frame: every hook of a panel that shows, and the plain ones. One that throws is taken out and said in the
	 * Console, and the frame goes on
	 */
	tick(dt: number): void {
		if (this.hooks.size)
			for (const hook of this.hooks) {
				if (!hook.panel.shown()) continue
				try {
					hook.run(dt)
				} catch (error) {
					this.hooks.delete(hook)
					panelFailed(hook.panel, error, 'frame hook (taken out)', `the ${hook.panel.title()} panel's frame hook failed and was taken out`)
				}
			}
		if (this.plain.size)
			for (const run of this.plain) {
				try {
					run(dt)
				} catch (error) {
					this.plain.delete(run)
					clientLog.error('editor', 'a frame hook failed and was taken out', { error: errorFields(error) })
				}
			}
	}

	/** Whether anything is drawn or hooked now: for the tests, and for what costs nothing while there is nothing */
	get empty(): boolean {
		return !this.drawings.size && !this.hooks.size && !this.plain.size
	}

	/** Shows or hides a drawing as its panel shows, and makes it where it is stale and shown (or kept while hidden) */
	private refresh(drawing: Drawing): void {
		const shows = !!(drawing.options.hidden || drawing.panel.shown())
		drawing.lines.show(shows)
		if (!shows || !drawing.stale) return
		this.unmake(drawing)
		drawing.stale = false
		try {
			drawing.made = drawing.make(drawing.lines.scene)
		} catch (error) {
			panelFailed(drawing.panel, error, 'drawing into the view', `the ${drawing.panel.title()} panel could not draw into the view`)
		}
	}

	private unmake(drawing: Drawing): void {
		const { made } = drawing
		drawing.made = undefined
		drawing.lines.clear()
		try {
			if (made && 'dispose' in made) made.dispose()
		} catch (error) {
			clientLog.error('editor', `what the ${drawing.panel.title()} panel drew could not be taken away`, { panel: drawing.panel.id, error: errorFields(error) })
		}
	}

	private remove(drawing: Drawing): void {
		if (!this.drawings.delete(drawing)) return
		drawing.stopChanges?.()
		this.unmake(drawing)
		drawing.lines.dispose()
	}

	/** The editor is taken apart: every drawing goes; the hooks are let go of */
	dispose(): void {
		for (const drawing of [...this.drawings]) this.remove(drawing)
		this.hooks.clear()
		this.plain.clear()
	}
}
