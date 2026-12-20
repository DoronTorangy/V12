import { createEffect, createSignal, For, on, onCleanup, Show } from 'solid-js'
import { Portal } from 'solid-js/web'
import { CinematicPreview } from '#editor/editor/cinematicPreview'
import type { EditorClient } from '#editor/editor/EditorClient'
import type { PanelClient } from '#editor/editor/panels'
import { Button } from '@v12-engine/client/kit'
import { Tour } from '@v12-engine/client/kit'
import { useOverlayMount } from '@v12-engine/client/kit'
import { Icon } from './icons'
import { button } from '#editor/ui/looks'
import { cn } from '@v12-engine/client/kit'
import { kbd, keyOf, follow } from './shared'

/*
 * The first five minutes (S50): an empty map says where to begin; Help has a short tour of the layout (Ark's Tour),
 * offered once, as long as it was not taken; whether it was is kept. The drafts of maps not saved before (a crash, a tab
 * closed) are offered to be taken up, a map each (RV101).
 */

const SEEN = 'editor-tour-seen'
const seen = (client: PanelClient) => client.runtime.storage.read(SEEN) === '1'

/**
 * The steps of the tour: what each points at, and what it says, with the keys as they are now (`editor.keys`). Those
 * with nothing on the screen to point at are left out
 */
/** Which side of what it points at a step opens on: towards the middle of the screen, so that it is in view */
type Side = 'right' | 'left' | 'top-start' | 'bottom' | 'bottom-end'

const stepsOf = (client: PanelClient): { id: string; target: string; placement: Side; title: string; description: string }[] => [
	{
		id: 'tools',
		target: '[data-tool-strip]',
		placement: 'right',
		title: 'The tools',
		description: `Select, move, turn and resize (${['select', 'move', 'turn', 'resize'].map((id) => keyOf(client, `tool.${id}`)).join(' ')}); the brushes for height, cliffs, water, things and paint; regions, points, paths and the ruler. Each has its key on its tooltip; a family opens to the rest on a second click.`
	},
	{
		id: 'left',
		target: '[data-rail=left]',
		placement: 'right',
		title: 'Panels, from the edges',
		description: 'An icon opens its panel beside it, a second click closes it: the Hierarchy of the map, what to Place, the Terrain, the Markers.'
	},
	{
		id: 'right',
		target: '[data-rail=right]',
		placement: 'left',
		title: 'And at the right',
		description:
			'The Inspector of what is selected, the Look of the map (light, sky, water, weather), its settings. Drag a panel by its tab to put it elsewhere.'
	},
	{
		id: 'drawer',
		target: '[data-bottom-bar]',
		placement: 'top-start',
		title: 'The drawer',
		description: `Content (${keyOf(client, 'content-drawer')}): everything to put down, as pictures, to drag into the scene. Problems, History, Cinematic and the Console too. It goes when you go back to the scene; pin it to keep it.`
	},
	{
		id: 'search',
		target: '[data-search]',
		placement: 'bottom',
		title: 'Search everything',
		description: `${keyOf(client, 'palette')} from anywhere: what the editor does, a tool, something to put down, anything on the map, a file, a setting.`
	},
	{
		id: 'play',
		target: '[data-play-controls]',
		placement: 'bottom-end',
		title: 'Play it here',
		description: `The map as it is, played where the scene is, without saving it (${keyOf(client, 'play-here')}); pause and step it, and stop to come back to the map as it was.`
	}
]

/** The tour of the editor, while `client.shellState.tourShown`: kept as seen once it is done or put away */
export function EditorTour(props: { client: PanelClient }) {
	const steps = () =>
		stepsOf(props.client)
			.filter((step) => document.querySelector(step.target))
			.map((step, index, all) => ({
				id: step.id,
				type: 'tooltip' as const,
				target: () => document.querySelector<HTMLElement>(step.target),
				placement: step.placement,
				title: step.title,
				description: step.description,
				actions: [
					...(index > 0 ? [{ label: 'Back', action: 'prev' as const }] : []),
					index === all.length - 1 ? { label: 'Done', action: 'dismiss' as const } : { label: 'Next', action: 'next' as const }
				]
			}))
	const tour = Tour.useTour({
		steps: [],
		onStatusChange: (details) => {
			if (details.status === 'started') return
			props.client.runtime.storage.keep(SEEN, '1')
			if (props.client.shellState.tourShown) {
				props.client.shellState.tourShown = false
				props.client.changes.mark('dialog')
			}
		}
	})
	createEffect(
		on(
			() => props.client.shellState.tourShown,
			(shown) => {
				if (!shown) return
				tour().setSteps(steps())
				tour().start()
			}
		)
	)
	return (
		<Tour.Root tour={tour}>
			<Portal mount={useOverlayMount()}>
				<Tour.Backdrop />
				<Tour.Spotlight />
				<Tour.Positioner>
					<Tour.Content data-editor-tour>
						<Tour.Title />
						<Tour.Description />
						<Tour.Control>
							<Tour.ProgressText class='mr-auto' />
							<Tour.Actions>
								{(actions) => <For each={actions()}>{(action) => <Tour.ActionTrigger action={action}>{action.label}</Tour.ActionTrigger>}</For>}
							</Tour.Actions>
						</Tour.Control>
						<Tour.CloseTrigger aria-label='Close the tour'>✕</Tour.CloseTrigger>
					</Tour.Content>
				</Tour.Positioner>
			</Portal>
		</Tour.Root>
	)
}

/** Whether the map has nothing on it: no object, camp, doodad, region, point or path, and nothing of a kind of the game's own */
/** Whether nothing of any kind stands on the map (`editor.collections`: a light or an effect alone is something) */
const isEmpty = (client: PanelClient) => client.doc.collections.all().every((collection) => !collection.list(client.map).length)

/** What the card keeps clear of, over the scene: the tool strip, the view cube and the minimap (a gap of this between) */
const CLEAR = ['[data-tool-strip]', '[data-view-cube]', '[data-minimap]']
const GAP = 12
/** Narrower than this between them, the card does not fit beside them and is left out of the scene (the tour and the Help say the same) */
const LEAST = 260

/**
 * Sets the card's left and right edges from where those are now (measured, each frame it is shown: the minimap may be at
 * either corner, hidden, or the scene resized): what stands on the left half bounds it from the left, the right half from the right
 */
function keepClear(card: HTMLElement) {
	let frame = requestAnimationFrame(function measure() {
		const scene = card.offsetParent?.getBoundingClientRect()
		if (scene) {
			let left = 0
			let right = scene.width
			for (const selector of CLEAR) {
				const box = scene.width && document.querySelector(selector)?.getBoundingClientRect()
				if (!box || !box.width) continue
				if (box.left + box.width / 2 < scene.left + scene.width / 2) left = Math.max(left, box.right - scene.left + GAP)
				else right = Math.min(right, box.left - scene.left - GAP)
			}
			card.style.visibility = right - left < LEAST ? 'hidden' : ''
			card.style.left = `${left}px`
			card.style.right = `${scene.width - right}px`
		}
		frame = requestAnimationFrame(measure)
	})
	onCleanup(() => cancelAnimationFrame(frame))
}

/** On an empty map, in the scene: where to begin. Gone while a tool is picked, once something is put down, or when it is closed */
export function EmptyMapHint(props: { client: PanelClient }) {
	const client = follow(props.client, 'tool', 'map', 'play')
	const [closed, setClosed] = createSignal(false)
	const [toured, setToured] = createSignal(seen(props.client))
	// (out of the way once a tool is picked: the map is clicked where it is)
	createEffect(
		on(
			() => props.client.shellState.tourShown,
			(shown) => {
				if (!shown) return
				setToured(true)
				setClosed(true)
			},
			{ defer: true }
		)
	)
	return (
		<Show
			when={
				!closed() &&
				isEmpty(client()) &&
				client().tool.picked.kind === 'select' &&
				client().playState === 'stopped' &&
				!client().drafts.length &&
				!CinematicPreview.playing()
			}
		>
			<div
				class='pointer-events-auto absolute top-[38%] right-32 left-[4.5rem] mx-auto grid max-w-[440px] -translate-y-1/2 gap-2 rounded-lg border border-border bg-panel px-4 py-3.5 text-[13px] shadow-floating'
				data-empty-map
				ref={keepClear}
			>
				<Button
					variant='bare'
					class='absolute top-2 right-2 grid size-6 place-content-center rounded-panel text-faint-foreground transition-colors hover:bg-panel-raised hover:text-foreground'
					aria-label='Close'
					tip='Close: it comes back on an empty map the next time'
					onClick={() => setClosed(true)}
				>
					<Icon name='close' size={14} />
				</Button>
				<p class='font-display text-[17px] font-bold text-accent'>An empty map</p>
				<p class='text-muted-foreground'>
					Paint and shape the ground with the tools at the left, drag units and scenery out of Content, or find anything with{' '}
					<kbd class={kbd}>{keyOf(client(), 'palette')}</kbd>.
				</p>
				<div class='flex flex-wrap gap-1.5'>
					<For
						each={[
							{ label: 'Open Content', run: () => props.client.dock?.open('content') },
							{ label: 'Search', run: () => ((props.client.shellState.paletteOpen = true), props.client.changes.mark('dialog')) },
							// a game with a generator: a map made of a seed, to start from
							...(props.client.generator
								? [{ label: 'Generate a map…', run: () => (props.client.shellState.open('generate'), props.client.changes.mark('dialog')) }]
								: [])
						]}
					>
						{(button) => (
							<Button size='sm' onClick={() => button.run()}>
								{button.label}
							</Button>
						)}
					</For>
					<Show when={!toured()}>
						<Button
							size='sm'
							variant='primary'
							onClick={() => ((props.client.shellState.tourShown = true), props.client.changes.mark('dialog'))}
							data-take-tour
						>
							Take the tour
						</Button>
					</Show>
				</div>
			</div>
		</Show>
	)
}

/**
 * The drafts of maps from before that were not saved (`EditorClient.drafts`), a map each, the newest first: each taken
 * up in the place of the map open, or thrown away. Gone once none is left
 */
export function DraftsBanner(props: { client: EditorClient }) {
	const client = follow(props.client, 'map')
	const drafts = () => client().drafts
	return (
		<Show when={drafts().length}>
			<div
				class='pointer-events-auto absolute bottom-3 left-1/2 grid max-h-[40%] w-[min(560px,90%)] -translate-x-1/2 gap-2 overflow-y-auto rounded-lg border border-accent-line bg-panel py-2 pr-2 pl-3.5 text-[14px] shadow-floating'
				data-drafts
			>
				<div class='flex items-center gap-2'>
					<Icon name='history' size={18} class='text-accent' />
					<span>
						{drafts().length === 1
							? 'There is a draft of a map that was not saved'
							: `There are drafts of ${drafts().length} maps that were not saved`}
					</span>
				</div>
				<For each={drafts()}>
					{(draft) => (
						<div class='flex flex-wrap items-center gap-x-3.5 gap-y-1.5' data-draft={draft.key}>
							<span class='min-w-0 flex-1 truncate'>
								<b>{draft.name}</b>
								<span class='text-muted-foreground'>
									{' '}
									· {draft.file ?? (draft.mapId ? 'kept in the browser' : 'a new map')} · {new Date(draft.at).toLocaleString()}
								</span>
							</span>
							<div class='flex gap-1.5'>
								<Button variant='bare' class={cn(button, 'h-7 px-3 text-[13px]')} onClick={() => props.client.mapFiles.takeDraft(draft, false)}>
									Throw it away
								</Button>
								<Button
									variant='bare'
									class='h-7 rounded-md bg-accent px-3 text-[13px] font-bold text-accent-foreground hover:brightness-110'
									onClick={() => props.client.mapFiles.takeDraft(draft, true)}
								>
									Take it up
								</Button>
							</div>
						</div>
					)}
				</For>
			</div>
		</Show>
	)
}
