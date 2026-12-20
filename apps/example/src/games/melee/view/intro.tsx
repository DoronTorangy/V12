import type { CinematicEntry, CutUiProps } from '@v12-engine/client'
import { readCinematic } from '@v12-engine/client/common'
import { Panel, Text } from '@v12-engine/client/kit'
import { createSignal, onCleanup } from 'solid-js'
import introFile from '#example/games/melee/cinematics/intro.json'
import { cheerLane } from './cheerLane'

/**
 * The intro's entry of melee's view (`GameView.cinematics.intro`): its file (`../cinematics/intro.json`, made and
 * changed in the Cinematic panel, every lane of a cinematic at work) and what the file names but cannot hold: its hooks
 * (code at a moment) and its parts of interface (a title card, a label pinned over the hero). On the view, the intro
 * scene plays it by its id, and the editor's preview shows its parts too
 */

/** The title card over the picture: what the `ui` lane's clip hands it (`props.text`, `props.sub`) */
function TitleCard(props: CutUiProps) {
	return (
		// the picture's light under the words: they stand on whatever the shot shows
		<div class='pointer-events-none absolute inset-0 grid place-content-center gap-2 text-center' style={{ 'text-shadow': '0 2px 12px #000' }}>
			<Text kind='title'>{String(props.props.text ?? '')}</Text>
			<Text kind='note'>{String(props.props.sub ?? '')}</Text>
		</div>
	)
}

/** A label pinned in the world over a unit, following it */
function Label(props: CutUiProps) {
	return (
		<Panel padding='sm' class='whitespace-nowrap'>
			<Text kind='label'>{String(props.props.text ?? '')}</Text>
		</Panel>
	)
}

/**
 * The frame rate, in the top left over everything: frames drawn in the last second, and the slowest of them in
 * milliseconds (a stutter shows there as a spike). Counted by the browser's frames as they are drawn
 */
function Framerate() {
	const [shown, setShown] = createSignal('')
	const times: number[] = []
	let last = performance.now()
	let frame = requestAnimationFrame(function tick(now) {
		times.push(now - last)
		last = now
		// the last second of frames
		let sum = 0
		for (let i = times.length - 1; i >= 0; i--) {
			sum += times[i]
			if (sum > 1000) {
				times.splice(0, i)
				break
			}
		}
		setShown(`${times.length} fps · slowest ${Math.max(...times).toFixed(1)} ms`)
		frame = requestAnimationFrame(tick)
	})
	onCleanup(() => cancelAnimationFrame(frame))
	return (
		<Panel padding='sm' class='pointer-events-none absolute top-2 left-2 z-10'>
			<Text kind='note' class='font-mono'>
				{shown()}
			</Text>
		</Panel>
	)
}

export const introEntry: CinematicEntry = {
	def: readCinematic(introFile, { lanes: [cheerLane] }),
	hooks: {
		// the hooks lane's clips: the hero pinged on the minimap in the clip's colour
		rally: (cut, event) => cut.units.ping('hero', String(event.params?.color ?? '#ffcc33')),
		// the control lane's wait for a key, over (pressed, or given up after 1.5 s)
		waited: (cut) => cut.log.info('cinematic', 'the intro waited for a key')
	},
	ui: { title: { component: TitleCard }, label: { component: Label }, framerate: { component: Framerate } }
}
