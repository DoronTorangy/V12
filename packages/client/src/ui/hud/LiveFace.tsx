import { createEffect, createSignal, type JSX, onCleanup, onMount, Show, untrack } from 'solid-js'
import type { HudClient } from '#client/client/hudClient'
import type { PortraitSpec } from '#client/client/cinematics/portrait'
import type { LineInfo } from '#client/client/ui'
import { cn } from '#client/ui/kit/cn'

/**
 * Frames between two draws of a face of the HUD (`PortraitOptions.every`): 30 a second at 60, still a face that
 * breathes, at two thirds of what one drawn every frame costs (measured: `docs/ui/portraits.md`, "What it costs")
 */
const EVERY = 2

/**
 * A portrait box of the HUD, live (`client.portraits.box`): one canvas and one render target for as long as the panel
 * is up, showing the unit (its idle), or the speaker of the line said now (talking, in the line's mood), and the unit
 * again after; drawing nothing while the box is out of sight. Its picture where what it shows has no model. Fetched by `Face`
 */
export default function LiveFace(props: {
	client: HudClient
	unit: number
	type: string
	size: number
	picture: () => JSX.Element
	speaker?: LineInfo
}): JSX.Element {
	let canvas!: HTMLCanvasElement
	const [live, setLive] = createSignal<boolean>()
	// whether what it shows is on the canvas yet: its picture over the canvas till then, never an empty box
	const [drawn, setDrawn] = createSignal(false)
	onMount(() => {
		const ratio = Math.min(window.devicePixelRatio || 1, 2)
		canvas.width = canvas.height = Math.round(props.size * ratio)
		// no still: the HUD's own picture shows where it cannot be live, and until it is drawn
		const box = props.client.portraits.box(canvas, {
			every: EVERY,
			still: false,
			onDrawn: (shown) => {
				setDrawn(shown)
				if (!shown) setLive(false)
			}
		})
		// out of sight (scrolled away, a panel over it), drawn no more
		const seen =
			typeof IntersectionObserver === 'function' ? new IntersectionObserver(([entry]) => box.setVisible(!!entry?.isIntersecting)) : undefined
		seen?.observe(canvas)
		createEffect(() => {
			const line = props.speaker
			const spec: PortraitSpec = line?.face ?? { unit: props.unit, type: props.type }
			const talking = !!line?.face
			setDrawn(false)
			setLive(untrack(() => box.show(spec, { talking, emotion: line?.emotion })))
		})
		onCleanup(() => {
			seen?.disconnect()
			box.stop()
		})
	})
	return (
		<>
			<canvas
				ref={canvas}
				class={cn('rounded-full', live() === false && 'hidden')}
				style={{ width: `${props.size}px`, height: `${props.size}px` }}
				data-portrait={live() === undefined ? undefined : live() ? 'live' : 'picture'}
				data-drawn={live() && drawn() ? '' : undefined}
				data-talking={props.speaker?.face ? '' : undefined}
				aria-hidden='true'
			/>
			<Show when={live() === false}>{props.picture()}</Show>
			{/* live, not drawn yet (its model loading, the stage fetched): its picture over the empty canvas */}
			<Show when={live() !== false && !drawn()}>
				<span class='absolute inset-0 grid place-content-center' data-portrait-waiting>
					{props.picture()}
				</span>
			</Show>
		</>
	)
}
