/**
 * The panels' views (`panel.viewport`): a look at the editor's map is a side view of the world
 * (`renderer.view({ shows: 'world' })`) put straight on the panel's canvas, looking down at the middle of the map. It
 * is drawn every so many frames while its panel shows and the graphics preset allows.
 */
import { graphicsPreset } from '#editor/editor/prefs'
import type { EditorClient } from '#editor/editor/EditorClient'
import type { DrawingPanel } from '#editor/editor/parts/panelScene'
import type { PanelViewport, PanelViewportOptions } from '#editor/editor/parts/viewports'
import type { LiteWorldView, Renderer, SideView } from './client'

/** Pixels across at most, and for each CSS pixel at most: the client's part's own numbers */
const MAX_WIDTH = 1024
const MAX_SCALE = 2

interface View {
	panel: DrawingPanel
	options: PanelViewportOptions
	canvas: HTMLCanvasElement
	shown: boolean
	since: number
	resized: ResizeObserver
	/** The side view, once the card made it */
	side?: SideView
	/** A view that is not drawn on this path: what its canvas says */
	notice?: string
	disposed: boolean
}

/** How big a view's canvas is drawn for its place on the page: its pixels, capped */
export function viewSize(clientWidth: number, clientHeight: number, scale: number, maxWidth = MAX_WIDTH): { width: number; height: number } {
	const by = Math.min(scale, MAX_SCALE)
	const fit = Math.min(1, maxWidth / (clientWidth * by))
	return { width: Math.max(1, Math.round(clientWidth * by * fit)), height: Math.max(1, Math.round(clientHeight * by * fit)) }
}

/** Writes on a panel's canvas that what it shows is not on this path yet */
export function writeNotice(canvas: HTMLCanvasElement, what: string): void {
	const context = canvas.getContext('2d')
	if (!context) return
	const { width, height } = canvas
	context.fillStyle = '#1b1d22'
	context.fillRect(0, 0, width, height)
	context.fillStyle = '#c9cbd1'
	context.font = `${Math.max(11, Math.round(height / 22))}px system-ui, sans-serif`
	context.textAlign = 'center'
	context.textBaseline = 'middle'
	context.fillText('Not on the lite path yet:', width / 2, height / 2 - 12)
	context.fillText(what, width / 2, height / 2 + 12)
}

export class LiteViewports {
	private readonly views = new Set<View>()

	constructor(
		private readonly editor: Pick<EditorClient, 'map' | 'prefs'>,
		private readonly renderer: Renderer,
		private readonly world: () => LiteWorldView,
		private readonly notYet: (what: string) => void
	) {}

	/** Makes a view for a panel on its canvas: drawn while the panel shows; taken away with it, or sooner (`dispose`) */
	make(panel: DrawingPanel, canvas: HTMLCanvasElement, options: PanelViewportOptions = {}): PanelViewport {
		const view: View = { panel, options, canvas, shown: panel.shown(), since: 0, resized: new ResizeObserver(() => this.fit(view)), disposed: false }
		this.views.add(view)
		view.resized.observe(canvas)
		const ready = this.makeLook(view)
		this.fit(view)
		return {
			canvas,
			ready,
			drawing: () => !view.disposed && view.shown && !view.notice && this.allowed(view),
			dispose: () => this.remove(view)
		}
	}

	/** A panel can be seen, or no longer: its views are drawn, or not */
	shown(panel: DrawingPanel): void {
		for (const view of this.views) if (view.panel === panel) view.shown = panel.shown()
	}

	/** A panel closed: its views go with it */
	closed(panel: DrawingPanel): void {
		for (const view of [...this.views]) if (view.panel === panel) this.remove(view)
	}

	/** A frame of the editor's: each look at its scene whose turn it is is drawn again, into the frame being recorded */
	tick(): void {
		for (const view of this.views) {
			if (view.disposed || !view.side || !view.shown || !this.allowed(view)) continue
			if (++view.since < (view.options.every ?? 1)) continue
			view.since = 0
			view.side.render()
		}
	}

	/** Whether a view may draw at the graphics preset: not at `low`, unless it says `always` */
	private allowed(view: View): boolean {
		return !!view.options.always || graphicsPreset(this.editor.prefs.graphics) !== 'low'
	}

	/** A look at the editor's scene: the world again from a camera over the middle of the map, as the editor's starts */
	private async makeLook(view: View): Promise<void> {
		const { width, depth } = this.editor.map
		const size = this.sizeOf(view)
		try {
			const side = await this.renderer.view({
				name: `panel:${view.panel.id}:view`,
				shows: 'world',
				canvas: view.canvas,
				...size,
				camera: { position: [width / 2, 70, depth / 2 - 50], target: [width / 2, this.world().terrain.heightAt(width / 2, depth / 2), depth / 2], near: 0.5, far: 600 }
			})
			if (view.disposed) return side.dispose()
			view.side = side
			this.fit(view)
		} catch (error) {
			view.notice = "this panel's view (it could not be made)"
			this.notYet(`the ${view.panel.title()} panel's view could not be made: ${String(error)}`)
			this.fit(view)
		}
	}

	private sizeOf(view: View): { width: number; height: number } {
		const scale = view.options.scale ?? (typeof devicePixelRatio === 'number' ? devicePixelRatio : 1)
		return viewSize(view.canvas.clientWidth || 256, view.canvas.clientHeight || 256, scale, view.options.maxWidth)
	}

	/** The view as big as its canvas is on the page */
	private fit(view: View): void {
		if (view.disposed || !view.canvas.clientWidth || !view.canvas.clientHeight) return
		const { width, height } = this.sizeOf(view)
		if (view.notice) {
			if (view.canvas.width !== width || view.canvas.height !== height) Object.assign(view.canvas, { width, height })
			writeNotice(view.canvas, view.notice)
		} else if (view.side && (view.side.width !== width || view.side.height !== height)) void view.side.resize(width, height).catch(() => {})
	}

	private remove(view: View): void {
		if (view.disposed) return
		view.disposed = true
		view.resized.disconnect()
		view.side?.dispose()
		this.views.delete(view)
	}

	get count(): number {
		return this.views.size
	}

	dispose(): void {
		for (const view of [...this.views]) this.remove(view)
	}
}
