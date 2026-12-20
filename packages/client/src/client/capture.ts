import type { CaptureState } from '@v12-engine/engine'
import type { HudClient } from './hudClient'
import type { MinimapLayer, MinimapLook } from './Minimap'
import type { HudWidgetDef, HudPlace } from './view'

/*
 * Capture points on the screen (master plan FI2): a dot a point on the minimap in its owner's colour
 * (`captureMinimap`, for `GameView.hud.minimap.draw`), and a panel of the HUD with a bar a point (`capturePanel`, for
 * `GameView.hud.widgets`). Both read the game's report, where the engine's `capturePack` puts the points
 */

/**
 * The capture points as the game's report has them, if the game has any (`capturePack`)
 *
 * @beta
 */
export function capturesIn(client: { state: Pick<HudClient['state'], 'report'> }): CaptureState[] {
	const listed = (client.state.report as { captures?: unknown }).captures
	return Array.isArray(listed) ? (listed as CaptureState[]) : []
}

/** A player's colour as CSS, grey for nobody's */
function colorOf(client: { state: Pick<HudClient['state'], 'players'> }, owner: number | null): string {
	const color = owner === null ? undefined : client.state.players.get(owner)?.color
	return color ? `rgb(${Math.round(color[0] * 255)}, ${Math.round(color[1] * 255)}, ${Math.round(color[2] * 255)})` : 'rgb(140, 140, 140)'
}

/**
 * What the minimap's dots for the points are made of
 *
 * @beta
 */
export interface CaptureMinimapOptions {
	/** The dot's radius in pixels of the minimap: 4 when left out */
	size?: number
	/** Whether the ring of a point being taken is drawn around its dot, as far as the taking has got: yes when left out */
	progress?: boolean
}

/**
 * Draws a dot a capture point on the minimap, in its owner's colour, grey for nobody's, with a ring as far as a side
 * has got toward taking it, for `GameView.hud.minimap.draw` (or called from a `draw` of the game's own)
 *
 * @beta
 */
export function captureMinimap(options: CaptureMinimapOptions = {}): NonNullable<MinimapLook['draw']> {
	const size = options.size ?? 4
	const rings = options.progress ?? true
	return (context, toMap, client) => {
		for (const point of capturesIn(client)) {
			const at = toMap(point.x, point.z)
			context.beginPath()
			context.arc(at.x, at.y, size, 0, Math.PI * 2)
			context.fillStyle = colorOf(client, point.owner)
			context.fill()
			context.lineWidth = 1
			context.strokeStyle = 'rgba(0, 0, 0, 0.6)'
			context.stroke()
			if (!rings || point.by === null || point.progress <= 0) continue
			context.beginPath()
			context.arc(at.x, at.y, size + 2.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * point.progress)
			context.lineWidth = 2
			context.strokeStyle = 'rgba(255, 255, 255, 0.9)'
			context.stroke()
		}
	}
}

/**
 * The capture points as a layer of the minimap (`MinimapLook.layers`, `client.hud.addMinimapLayer`): a dot each in
 * its owner's colour with the ring of its taking, over the fog (a point is known wherever it is), under the id
 * `captures`
 *
 * @beta
 */
export function captureMinimapLayer(options: CaptureMinimapOptions & { id?: string; at?: MinimapLayer['at'] } = {}): MinimapLayer {
	const draw = captureMinimap(options)
	return { id: options.id ?? 'captures', at: options.at ?? 'over', draw: (context, frame) => draw(context, frame.toMap, frame.client) }
}

/**
 * What the panel of capture points is made of
 *
 * @beta
 */
export interface CapturePanelOptions {
	/** Where on the HUD: the top, when left out */
	place?: HudPlace
	/** The panel's id: `captures` when left out */
	id?: string
	/** The words of a point: its name, else its id, when left out */
	label?: (point: CaptureState) => string
}

/**
 * A panel of the HUD with a bar a capture point: its name, its owner's colour, and how far a side has got toward
 * taking it. Shown while the game has points; plain elements, kept up every quarter of a second
 *
 * @beta
 */
export function capturePanel(options: CapturePanelOptions = {}): HudWidgetDef {
	const label = options.label ?? ((point: CaptureState) => point.name ?? point.id)
	return {
		id: options.id ?? 'captures',
		place: options.place ?? 'top',
		mount(element: HTMLElement, client: HudClient) {
			element.className += ' panel flex gap-3 px-3 py-1.5 text-[12px] text-foreground'
			element.dataset.captures = ''
			const rows = new Map<string, { row: HTMLElement; bar: HTMLElement; words: HTMLElement }>()
			const show = () => {
				const points = capturesIn(client)
				element.style.display = points.length ? '' : 'none'
				for (const point of points) {
					let kept = rows.get(point.id)
					if (!kept) {
						const row = document.createElement('div')
						row.className = 'flex min-w-24 flex-col gap-0.5'
						row.dataset.capture = point.id
						const words = document.createElement('span')
						words.className = 'truncate'
						const track = document.createElement('div')
						track.className = 'h-1.5 w-full overflow-hidden rounded-full bg-black/40'
						const bar = document.createElement('div')
						bar.className = 'h-full rounded-full transition-[width]'
						track.append(bar)
						row.append(words, track)
						element.append(row)
						kept = { row, bar, words }
						rows.set(point.id, kept)
					}
					kept.words.textContent = label(point)
					kept.words.style.color = colorOf(client, point.owner)
					kept.row.style.borderBottom = `2px solid ${colorOf(client, point.owner)}`
					kept.bar.style.width = `${Math.round(point.progress * 100)}%`
					kept.bar.style.background = point.by === null ? 'transparent' : 'rgba(255, 255, 255, 0.85)'
					kept.row.dataset.owner = point.owner === null ? '' : String(point.owner)
					kept.row.dataset.progress = point.progress.toFixed(2)
				}
			}
			show()
			const timer = setInterval(show, 250)
			return () => clearInterval(timer)
		}
	}
}
