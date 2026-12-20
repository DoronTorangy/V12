import { createEffect, onCleanup, Show } from 'solid-js'
import type { EditorPanelProps } from '#editor/editor/panels'
import type { EditorAction } from '#editor/editor/actions'
import { createCinematicModel } from '#editor/editor/cinematicModel'
import { CinematicInspector } from './CinematicInspector'
import { CinematicBar } from './CinematicBar'
import { CinematicAuthoringTools, type CinematicAuthoring } from './CinematicAuthoring'
import { createRecorder, createScript, createSnippets, createSubtitles } from '#editor/editor/cinematicAuthoring'
import { CinematicScript } from './CinematicScript'
import { CinematicLanes } from './CinematicLanes'
import { CinematicTimeline } from './CinematicTimeline'
import { note } from './shared'
import { Splitter, type TimelineAction, timelineActions } from '@v12-engine/client/kit'

/*
 * The Cinematic panel (cinematic plan E1), in the bottom drawer: a cinematic of the game's (`cinematics/<id>.json`)
 * laid out the way a film editor lays one out. A timeline is lanes of things on a clock: on the left the list of the
 * lanes (what each is, muted, solo, locked, folded, dragged into another order), on the right the ruler (seconds and
 * frames) and a row a lane with its clips as bars from where each starts for as long as it lasts, its keys as
 * diamonds, the markers on the ruler and the playhead, the moment being looked at, a line down all of it.
 *
 * Everything done here is an edit of `editor/cinematic.ts` (each gives the new def and what is selected after) made a
 * step of the editor's history (`editor.history.step`: Ctrl+Z undoes it with the map's) and written to the file (a
 * change until the map is saved, Ctrl+S). Its keys are actions of the editor's (`CINEMATIC_ACTIONS`, in the list of
 * every key, put elsewhere there), heard while the keyboard is in the panel. It draws any lane registered, the game's
 * among them (`GameView.cinematics.lanes`), from what the lane's editor says (`LaneEditor`: colour, icon, label).
 *
 * Only what is in view is drawn: the rows the panel shows, and in each the items between the times at its edges.
 *
 * What it edits, plays and shows is its model (`createCinematicModel`, design review D18); its bar, its list of lanes
 * and its timeline draw it (`CinematicBar`, `CinematicLanes`, `CinematicTimeline`), and this puts them together, with
 * what it does to the editor's page: the scene fitted to the room above the drawer, the dialog box over the view.
 */

const apple = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform ?? '')
/** A key with Ctrl, and with ⌘ for a keyboard that has it */
const command = (key: string): string[] => (apple ? [`Meta+${key}`, `Ctrl+${key}`] : [`Ctrl+${key}`, `Meta+${key}`])

/** The kit's timeline's keys, in the panel's words */
const TIMELINE_KEYS = timelineActions(command, {
	delete: 'Delete what is selected in the cinematic',
	'select-all': 'Select everything of the cinematic',
	deselect: 'Select nothing in the cinematic',
	fit: 'Fit the whole cinematic in the timeline'
})
const timelineKey = (id: TimelineAction['id']) => TIMELINE_KEYS.find((action) => action.id === id)!

/** What the panel's keys do, by the action's id: told to the panel open (`EditorPanelApis.cinematic.run`) */
const CINEMATIC_KEYS: { id: string; label: string; keys: string[]; repeat?: boolean }[] = [
	{ id: 'play', label: 'Play the cinematic from the playhead, or pause it', keys: ['Space'] },
	{ id: 'stop', label: 'Stop: the playhead back to the in point, or the start', keys: ['Shift+Space'] },
	{ id: 'frame-back', label: 'The playhead a frame back', keys: ['ArrowLeft'], repeat: true },
	{ id: 'frame-on', label: 'The playhead a frame on', keys: ['ArrowRight'], repeat: true },
	{ id: 'second-back', label: 'The playhead a second back', keys: command('ArrowLeft'), repeat: true },
	{ id: 'second-on', label: 'The playhead a second on', keys: command('ArrowRight'), repeat: true },
	{ id: 'slower', label: 'Play the cinematic slower', keys: ['Shift+Comma'] },
	{ id: 'faster', label: 'Play the cinematic faster', keys: ['Shift+Period'] },
	{ id: 'in', label: 'The loop’s in point at the playhead', keys: ['KeyI'] },
	{ id: 'out', label: 'The loop’s out point at the playhead', keys: ['KeyO'] },
	{ id: 'loop', label: 'Play the stretch between in and out over and over, or not', keys: ['KeyL'] },
	{ id: 'clear-loop', label: 'Clear the in and out points', keys: command('Shift+KeyX') },
	{ id: 'next-line', label: 'Move the line said on, as Enter does in the game', keys: ['Enter'] },
	{ id: 'play-in-game', label: 'Play the cinematic in the game, played here', keys: command('Enter') },
	{ id: 'marker-back', label: 'The playhead to the marker before', keys: ['Shift+ArrowLeft'], repeat: true },
	{ id: 'marker-on', label: 'The playhead to the next marker', keys: ['Shift+ArrowRight'], repeat: true },
	{ id: 'key-back', label: 'The playhead to the key or clip edge before (of the lanes selected, else of all)', keys: ['Comma'], repeat: true },
	{ id: 'key-on', label: 'The playhead to the next key or clip edge (of the lanes selected, else of all)', keys: ['Period'], repeat: true },
	{ id: 'problem-on', label: 'The next item with something wrong: selected, the playhead on it', keys: ['F8'] },
	{ id: 'problem-back', label: 'The item before with something wrong', keys: ['Shift+F8'] },
	{ id: 'nudge-back', label: 'What is selected a frame earlier', keys: ['Alt+ArrowLeft'], repeat: true },
	{ id: 'nudge-on', label: 'What is selected a frame later', keys: ['Alt+ArrowRight'], repeat: true },
	{ id: 'nudge-second-back', label: 'What is selected a second earlier', keys: ['Alt+Shift+ArrowLeft'], repeat: true },
	{ id: 'nudge-second-on', label: 'What is selected a second later', keys: ['Alt+Shift+ArrowRight'], repeat: true },
	{ id: 'start', label: 'The playhead to the start', keys: ['Home'] },
	{ id: 'end', label: 'The playhead to the end', keys: ['End'] },
	{ id: 'key', label: 'Key the camera at the playhead, where the view looks', keys: ['KeyK'] },
	{ id: 'marker', label: 'A marker at the playhead', keys: ['KeyM'] },
	{ id: 'section', label: 'The markers selected (or at the playhead) start sections, or not', keys: ['Shift+KeyM'] },
	{ id: 'fit-section', label: 'Fit the section the playhead is in in the timeline', keys: ['Shift+Digit0'] },
	{ id: 'loop-def', label: 'The cinematic loops between the in and out points when played (a menu’s), or not', keys: command('KeyL') },
	timelineKey('split'),
	timelineKey('delete'),
	{ id: 'copy', label: 'Copy what is selected in the cinematic', keys: command('KeyC') },
	{ id: 'cut', label: 'Cut what is selected in the cinematic', keys: command('KeyX') },
	{ id: 'paste', label: 'Paste at the playhead', keys: command('KeyV') },
	{ id: 'duplicate', label: 'Duplicate what is selected, just after it', keys: command('KeyD') },
	timelineKey('select-all'),
	timelineKey('deselect'),
	timelineKey('zoom-in'),
	timelineKey('zoom-out'),
	timelineKey('fit'),
	{ id: 'fit-selection', label: 'Fit what is selected in the timeline', keys: ['Alt+Digit0'] },
	{
		id: 'insert-time',
		label: 'Put time in at the playhead (a second), or between the in and out points: what is after it goes on',
		keys: command('Shift+KeyT')
	},
	{ id: 'remove-time', label: 'Take out the time between the in and out points: what is after it closes up', keys: command('Shift+Delete') },
	{ id: 'save-snippet', label: 'Save what is selected in the cinematic as a snippet, to insert again', keys: [] },
	{ id: 'script', label: 'Show the script of the cinematic (every line, in the order said), or the timeline again', keys: ['Shift+KeyS'] },
	{ id: 'copy-code', label: 'Copy the cinematic as code: the script it plays as, a line of the view’s cinematics.defs', keys: [] },
	{ id: 'import-translation', label: 'Read a translation of the cinematic’s lines (CSV or JSON, by their keys) into them', keys: [] },
	{ id: 'key-lines', label: 'Give every line of the cinematic without one a key, the message the game says it by', keys: [] },
	{ id: 'record', label: 'Record a camera move: the cinematic plays while you fly the view, keyed as it goes; again (or Esc) stops', keys: ['KeyR'] }
]

/**
 * The Cinematic panel's actions (`cinematic.<what>`), in the list of every key under their own heading: each counts
 * while the keyboard is in the panel, and is the editor's key elsewhere (Delete deletes what is selected on the map)
 *
 * @internal
 */
export const CINEMATIC_ACTIONS: readonly EditorAction[] = CINEMATIC_KEYS.map(({ id, label, keys, repeat }) => ({
	id: `cinematic.${id}`,
	label,
	words: 'cinematic timeline',
	group: 'The cinematic',
	when: 'cinematic',
	default: keys,
	...(repeat && { repeat }),
	run: (editor) => editor.panels.api('cinematic')?.run(id) ?? false
}))

export function CinematicPanel(props: EditorPanelProps) {
	const { editor, panel } = props
	let root!: HTMLDivElement
	const model = createCinematicModel(editor, panel, {
		inspector: (inspection) => ({ id: 'cinematic', component: () => <CinematicInspector inspection={inspection} /> })
	})
	// templates and snippets put in, the script, subtitles, the camera recorded (beside the model, its actions the panel's)
	const authoring: CinematicAuthoring = {
		snippets: createSnippets(model),
		script: createScript(model),
		subtitles: createSubtitles(model),
		recorder: createRecorder(model)
	}
	// the panel's keys while the keyboard is in it; the editor's elsewhere (a button of the panel's is its own)
	model.keys(() => !!root?.contains(document.activeElement))
	const focus = () => root.focus({ preventScroll: true })
	// the drawer floats over the scene: while the preview shows, the scene is fitted to the room above it, so the whole
	// of the picture is seen (both bars, the dialog box at its foot), as a film editor's monitor shows it
	createEffect(() => {
		if (!model.previewing()) return
		const scene = editor.canvas.parentElement
		const drawer = root?.closest('section') ?? root
		if (!scene?.parentElement || !drawer) return
		const fit = () => {
			const room = scene.parentElement!.getBoundingClientRect()
			const over = drawer.getBoundingClientRect()
			// only a drawer along the scene's foot takes room from it
			const covered = over.bottom >= room.bottom - 1 && over.top > room.top ? room.bottom - over.top : 0
			const bottom = covered > 0 ? `${covered}px` : ''
			if (scene.style.bottom === bottom) return
			scene.style.bottom = bottom
			editor.resizeSoon()
		}
		fit()
		// at the next frame: a size changed from inside the observer's own call makes the browser report a loop
		// ("ResizeObserver loop completed with undelivered notifications"), as the scene's own resize follows
		let asked = 0
		const sized = new ResizeObserver(() => {
			if (!asked) asked = requestAnimationFrame(() => ((asked = 0), fit()))
		})
		sized.observe(drawer)
		sized.observe(scene.parentElement)
		onCleanup(() => {
			cancelAnimationFrame(asked)
			sized.disconnect()
			scene.style.bottom = ''
			editor.resizeSoon()
		})
	})
	// the dialog box over the editor's view while the preview shows: the line said at the playhead
	createEffect(() => {
		const scene = model.previewing() && editor.canvas.parentElement
		if (scene) onCleanup(model.player.mount(scene))
	})

	return (
		<div
			ref={root}
			tabindex='0'
			class='flex h-full min-h-0 flex-col bg-panel text-[13px] text-foreground outline-none'
			data-cinematic-panel
			onPointerDown={(event) => {
				// the keys are the panel's once it is pressed, but in a field
				const target = event.target as HTMLElement
				if (!target.closest('input, textarea, [contenteditable], button, [role="combobox"]')) focus()
			}}
		>
			<CinematicBar model={model} tools={<CinematicAuthoringTools model={model} authoring={authoring} />} />
			<Show
				when={model.def()}
				fallback={
					<div class='p-3'>
						<p class={note}>
							{model.problem() ??
								'A cinematic is lanes of things on a clock: the camera keyed where it looks at a moment, lines of dialog, clips of units, the screen. Pick one of the game’s, or make one with New. Each is a file, cinematics/<id>.json, saved with the map (Ctrl+S).'}
						</p>
					</div>
				}
			>
				{/* the script in the place of the timeline, while it is asked for */}
				<Show when={!authoring.script.shown()} fallback={<CinematicScript model={model} script={authoring.script} focus={focus} />}>
					<Splitter.Root
						panels={[
							{ id: 'lanes', minSize: 10 },
							{ id: 'time', minSize: 30 }
						]}
						defaultSize={[26, 74]}
						class='min-h-0 flex-1'
					>
						<CinematicLanes model={model} />
						<Splitter.ResizeTrigger id='lanes:time' aria-label='Share the room between the lanes and the timeline' />
						<CinematicTimeline model={model} focus={focus} />
					</Splitter.Root>
				</Show>
			</Show>
		</div>
	)
}
