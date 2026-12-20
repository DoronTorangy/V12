import type { PanelClient } from '#editor/editor/panels'
import { onCleanup, onMount, Show } from 'solid-js'
import { Button, cn } from '@v12-engine/client/kit'
import { Icon } from './icons'
import { keyOf, follow } from './shared'

/** How big the minimap is, across */
export const MINIMAP = 168

/**
 * The whole map, small: where the view is on it, the starts, and a click or a drag to look anywhere. North (the
 * map's largest z, where the camera looks at rest) is up, as the game's minimap and the map's picture have it
 */
function MinimapCard(props: { client: PanelClient }) {
	let canvas!: HTMLCanvasElement
	let picture: HTMLImageElement | undefined
	let drawnFor = ''
	let drawnAt = 0
	/** The map drawn last: another map opened is drawn at once, whatever its counters say */
	let drawnMap: object | undefined
	/** What the view's box is drawn in: the theme's text colour, read once */
	let frame = ''
	const draw = () => {
		const { doc } = props.client
		const context = canvas?.getContext('2d')
		if (!context) return
		// the ground again when it changed, or how the map's own grounds look, at most once a second: a stroke changes it
		// every frame
		const now = performance.now()
		const drawn = `${doc.terrainVersion}|${JSON.stringify(doc.map.environment?.tiles ?? [])}`
		const another = doc.map !== drawnMap
		if (another || (drawn !== drawnFor && now - drawnAt > 1000)) {
			drawnFor = drawn
			drawnAt = now
			drawnMap = doc.map
			const image = new Image()
			image.onload = () => (picture = image)
			image.src = props.client.previewPicture(MINIMAP)
		}
		const { width, depth } = doc.map
		const scale = MINIMAP / Math.max(width, depth)
		// a map's z as a row of the canvas: z = 0 at the bottom
		const row = (z: number) => (depth - z) * scale
		context.clearRect(0, 0, MINIMAP, MINIMAP)
		if (picture) context.drawImage(picture, 0, 0, width * scale, depth * scale)
		for (const player of doc.map.players) {
			if (!player.start) continue
			context.fillStyle = `rgb(${player.color.map((c) => Math.round(c * 255)).join(' ')})`
			context.fillRect(player.start.x * scale - 3, row(player.start.z) - 3, 6, 6)
		}
		const { focus } = props.client.camera
		const half = props.client.camera.pose().distance * 0.6 * scale
		context.strokeStyle = frame
		context.strokeRect(focus.x * scale - half, row(focus.z) - half * 0.7, half * 2, half * 1.4)
	}
	onMount(() => {
		frame = getComputedStyle(canvas).getPropertyValue('--vg-foreground')
		let next = requestAnimationFrame(function loop() {
			draw()
			next = requestAnimationFrame(loop)
		})
		onCleanup(() => cancelAnimationFrame(next))
	})
	const jump = (e: MouseEvent) => {
		const { width, depth } = props.client.map
		const scale = MINIMAP / Math.max(width, depth)
		const bounds = canvas.getBoundingClientRect()
		props.client.framing.focusOn({ x: (e.clientX - bounds.left) / scale, z: depth - (e.clientY - bounds.top) / scale })
	}
	const client = follow(props.client, 'prefs')
	return (
		<div
			class={cn(
				'pointer-events-auto absolute bottom-3 flex flex-col overflow-hidden rounded-lg border border-border bg-panel shadow-raised',
				client().prefs.minimapCorner === 'left' ? 'left-3' : 'right-3'
			)}
			data-minimap={client().prefs.minimapCorner}
		>
			<div class='flex h-[30px] items-center gap-1 border-b border-border pr-1 pl-2.5'>
				<span class='flex-1 text-[11px] font-bold tracking-[0.08em] text-faint-foreground uppercase'>Minimap</span>
				<Button
					variant='bare'
					class={corner}
					tip='Reset view: back to the view the editor starts with, as steep, as far, not turned'
					data-tip-key={keyOf(client(), 'reset-view')}
					aria-label='Reset view'
					onClick={() => props.client.framing.resetView()}
				>
					<Icon name='reset-view' size={15} />
				</Button>
				<Button
					variant='bare'
					class={corner}
					tip={client().prefs.minimapCorner === 'left' ? 'To the bottom right corner' : 'To the bottom left corner'}
					aria-label='Move the minimap to the other corner'
					data-minimap-corner
					onClick={() => props.client.keys.press('minimap-corner')}
				>
					<Icon name='minimap-corner' size={15} />
				</Button>
				<Button
					variant='bare'
					class={corner}
					tip='Hide the minimap: its button in this corner, or the key, shows it again'
					data-tip-key={keyOf(client(), 'minimap')}
					aria-label='Hide the minimap'
					data-minimap-hide
					onClick={() => props.client.keys.press('minimap')}
				>
					<Icon name='minimap-hide' size={15} />
				</Button>
			</div>
			<canvas
				ref={canvas}
				width={MINIMAP}
				height={MINIMAP}
				class='block cursor-crosshair'
				data-tip='The whole map: click or drag to look there'
				onMouseDown={(e) => {
					jump(e)
					const move = (event: MouseEvent) => jump(event)
					window.addEventListener('mousemove', move)
					window.addEventListener('mouseup', () => window.removeEventListener('mousemove', move), { once: true })
				}}
			/>
		</div>
	)
}

/**
 * The whole map, small, in a bottom corner of the scene (`EditorPrefs.minimap`, `minimapCorner`): hidden from its
 * header and moved to the other corner, or a button there that shows it again
 */
export function Minimap(props: { client: PanelClient }) {
	const client = follow(props.client, 'prefs')
	return (
		<Show
			when={client().prefs.minimap}
			fallback={
				<Button
					variant='bare'
					class={cn(
						'pointer-events-auto absolute bottom-3 grid size-9 place-content-center rounded-lg border border-border bg-panel text-muted-foreground shadow-raised transition-colors hover:bg-panel-raised hover:text-foreground',
						client().prefs.minimapCorner === 'left' ? 'left-3' : 'right-3'
					)}
					tip='Show the minimap'
					data-tip-key={keyOf(client(), 'minimap')}
					aria-label='Show the minimap'
					data-minimap-show
					onClick={() => props.client.keys.press('minimap')}
				>
					<Icon name='map' size={17} />
				</Button>
			}
		>
			<MinimapCard client={props.client} />
		</Show>
	)
}

const corner = 'grid size-6 place-content-center rounded-panel text-muted-foreground transition-colors hover:bg-panel-raised hover:text-foreground'
