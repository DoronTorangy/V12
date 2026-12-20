import { createSignal, For, onCleanup, onMount, Show } from 'solid-js'
import type { EditorClient } from '#editor/editor/EditorClient'
import { cubeFaces, faceLookedFrom, VIEW_FACE_LABELS, type ViewFace } from '#editor/editor/viewCube'
import { cn } from '@v12-engine/client/kit'
import { follow } from './shared'

/** The cube's half-side, in pixels */
const HALF = 28

/** The box the cube turns in: its corner reaches HALF * sqrt(3) from the middle, in any turn, and the box holds it all */
// (ToolOptions keeps clear of it: 60px rail + this + 2 x 12px)
const BOX = Math.ceil(HALF * Math.sqrt(3) * 2) + 4

/** What a click on a face says it does */
const TIPS: Record<ViewFace, string> = {
	top: 'Look straight down (a click again: back to the usual slant)',
	south: 'Look from the south, as at first',
	east: 'Look from the east',
	north: 'Look from the north',
	west: 'Look from the west'
}

/**
 * The view cube, in the scene's corner (as Unity's and Blender's gizmo): it turns as the view does, and a click on a face
 * looks from that side of the map, or from above (`editor.look.lookFrom`). The face the view is square on to is marked.
 * Under it, a button for the view without perspective. Shown unless the editor's settings say not (`prefs.viewCube`)
 *
 * @beta
 */
export function ViewCube(props: { client: EditorClient }) {
	const client = follow(props.client, 'prefs')
	const [pose, setPose] = createSignal({ yaw: 0, pitch: 0, ortho: false })
	const read = () => {
		const { yaw, pitch, ortho } = props.client.camera
		const was = pose()
		if (was.yaw !== yaw || was.pitch !== pitch || was.ortho !== ortho) setPose({ yaw, pitch, ortho })
	}
	onMount(() => {
		read()
		let next = requestAnimationFrame(function loop() {
			read()
			next = requestAnimationFrame(loop)
		})
		onCleanup(() => cancelAnimationFrame(next))
	})
	const faces = () => cubeFaces(pose().yaw, pose().pitch).filter((face) => face.visible)
	const current = () => faceLookedFrom(pose().yaw, pose().pitch)
	const click = (face: ViewFace) => {
		// the top again goes back to the usual slant
		if (face === 'top' && current() === 'top') props.client.framing.topView(false)
		else props.client.framing.lookFrom(face)
	}
	return (
		<Show when={client().prefs.viewCube}>
			<div class='pointer-events-none absolute top-16 right-3 flex flex-col items-center gap-1' data-view-cube>
				<div class='relative' style={{ width: `${BOX}px`, height: `${BOX}px` }}>
					<For each={faces()}>
						{(face) => (
							<button
								type='button'
								class={cn(
									'pointer-events-auto absolute top-1/2 left-1/2 grid cursor-pointer place-content-center border border-border text-[12px] font-bold text-foreground transition-colors hover:bg-accent hover:text-accent-foreground',
									current() === face.face ? 'bg-accent/70' : 'bg-panel'
								)}
								style={{
									width: `${HALF * 2}px`,
									height: `${HALF * 2}px`,
									'margin-left': `${-HALF}px`,
									'margin-top': `${-HALF}px`,
									transform: `translate(${face.x * HALF}px, ${face.y * HALF}px) matrix(${face.matrix.join(',')}, 0, 0)`,
									filter: `brightness(${0.75 + face.facing * 0.25})`
								}}
								data-view-face={face.face}
								data-current={current() === face.face ? '' : undefined}
								aria-label={TIPS[face.face]}
								data-tip={TIPS[face.face]}
								onClick={() => click(face.face)}
							>
								{VIEW_FACE_LABELS[face.face]}
							</button>
						)}
					</For>
				</div>
				<button
					type='button'
					class='pointer-events-auto rounded border border-border bg-panel px-1.5 py-px text-[10px] font-bold text-muted-foreground hover:text-foreground'
					aria-pressed={pose().ortho}
					aria-label='Perspective, or without it'
					data-tip='The view with perspective, or without it, from above'
					data-view-ortho
					onClick={() => props.client.framing.orthoView()}
				>
					{pose().ortho ? 'Ortho' : 'Persp'}
				</button>
			</div>
		</Show>
	)
}
