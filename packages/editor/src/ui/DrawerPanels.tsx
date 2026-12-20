import { createSignal, For, Index, onCleanup, onMount, Show } from 'solid-js'
import type { PanelClient } from '#editor/editor/panels'
import type { LogEntry } from '@v12-engine/engine'
import { BUILT_IN_COLLECTIONS, named, namedKey } from '#editor/editor/MapEditor'
import { LogConsole } from '@v12-engine/client/debug'
import { PerfList } from '@v12-engine/client/debug'
import { FoliageMetrics } from './FoliageMetrics'
import type { PerfSample } from '@v12-engine/client'
import type { MapVersion } from '@v12-engine/client'
import { bytesText } from '@v12-engine/client/common'
import { chip, control, labelButton, listRow, listRowPicked, note, follow } from './shared'
import { Icon } from './icons'
import { Button, cn } from '@v12-engine/client/kit'
import { SearchField } from '@v12-engine/client/kit'
import { filterBy } from '@v12-engine/client/kit'

/*
 * The panels of the bottom drawer (S22): what there is to put down, what is wrong with the map, what was done to it,
 * the console of what was said (S24), and the metrics of the frame. Each is a panel like any other: opened over the scene from the bar at the
 * bottom, or pinned under it.
 */

const box = 'relative h-full overflow-y-auto bg-panel px-3 py-2 text-[13px] text-foreground'

/** What is wrong with the map: a click on a problem selects what it is about and looks at it; a rule can be silenced for the map */
export function ProblemsPanel(props: { client: PanelClient }) {
	const client = follow(props.client, 'map', 'status')
	const [words, setWords] = createSignal('')
	const problems = () => client().problems
	const shown = () => filterBy(problems(), words(), (problem) => `${problem.message} ${problem.rule ?? ''} ${problem.error ? 'error' : 'warning'}`)
	return (
		<div class={`${box} grid content-start gap-1`} data-problems-panel>
			<SearchField size='sm' value={words()} onValue={setWords} placeholder='Find a problem' aria-label='Find a problem' />
			<Show when={props.client.project.has()}>
				<Button
					variant='bare'
					class={`${labelButton} w-fit`}
					onClick={() => props.client.openDefinition('', 'check')}
					tip="Where the game's own checks are, in the code editor"
				>
					The game's checks
					<Icon name='open-data' size={14} class='text-faint-foreground' />
				</Button>
			</Show>
			<Show when={problems().length} fallback={<p class={note}>Nothing the editor or the game finds wrong</p>}>
				<Show when={!shown().length}>
					<p class={note}>No problem has those words</p>
				</Show>
				<For each={shown()}>
					{(problem) => (
						<div class='-mx-3 flex items-center gap-1 pr-3 transition-colors hover:bg-panel-raised' data-problem={problem.rule}>
							<Button
								variant='bare'
								class='flex min-w-0 flex-1 items-start gap-2 py-1.5 pl-3 text-left'
								tip={
									problem.reveal
										? 'Open it where it is'
										: problem.about
											? 'Select it, and look at it'
											: problem.at
												? 'Look at it'
												: 'Of the map as a whole: nothing on it to look at'
								}
								onClick={() => props.client.checks.showProblem(problem)}
							>
								<Icon
									name={problem.error ? 'error' : 'warning'}
									size={15}
									class={cn('mt-0.5 flex-none', problem.error ? 'text-danger' : 'text-warning')}
								/>
								<span class='sr-only'>{problem.error ? 'Error' : 'Warning'}</span>
								<span class='min-w-0'>{problem.message}</span>
							</Button>
							<Show when={problem.rule}>
								{(rule) => (
									<Button
										variant='bare'
										class={`${control} flex-none text-muted-foreground`}
										tip={`Silence "${rule()}" on this map: its problems are not said again, until it is spoken again`}
										onClick={() => props.client.checks.silence(rule())}
									>
										Silence
									</Button>
								)}
							</Show>
						</div>
					)}
				</For>
			</Show>
			<Show when={client().map.silence?.length}>
				<p class={note}>Silenced on this map:</p>
				<div class='flex flex-wrap gap-[3px]'>
					<For each={client().map.silence}>
						{(rule) => (
							<Button
								variant='bare'
								class={`${chip} flex items-center gap-1.5 text-muted-foreground`}
								tip='Check it again'
								onClick={() => props.client.checks.silence(rule, false)}
							>
								{rule}
								<Icon name='undo' size={12} />
							</Button>
						)}
					</For>
				</div>
			</Show>
		</div>
	)
}

/** Everything that was done to the map, the newest on top, to go back to any point of it */
export function HistoryPanel(props: { client: PanelClient }) {
	const client = follow(props.client, 'map', 'prefs')
	const steps = () => client().doc.steps
	const [words, setWords] = createSignal('')
	/** Whether a step's words are the ones typed: the others are left out, but keep their place among all, which undoing and doing again go by */
	const matches = (name: string) => !words().trim() || filterBy([name], words(), (each) => each).length > 0
	return (
		<div class={`${box} grid content-start`} data-history-panel>
			<SearchField size='sm' value={words()} onValue={setWords} placeholder='Find a step' aria-label='Find a step' class='mb-1' />
			<Show when={steps().undo.length || steps().redo.length} fallback={<p class={note}>Nothing has been done yet</p>}>
				{/* the newest on top, from one edge to the other: what was undone, dimmed, then what was done */}
				<div class='-mx-3 grid'>
					<Index each={[...steps().redo].reverse()}>
						{(name, index) => (
							<Show when={matches(name())}>
								<Button
									variant='bare'
									class={`${listRow} text-faint-foreground`}
									tip='Do again, up to here'
									onClick={() => props.client.redo(steps().redo.length - index)}
								>
									{name()}
								</Button>
							</Show>
						)}
					</Index>
					<Index each={steps().undo}>
						{(name, index) => (
							<Show when={matches(name())}>
								<Button
									variant='bare'
									class={cn(listRow, { [listRowPicked]: index === 0 })}
									tip='Undo, back to before this'
									onClick={() => props.client.undo(index + 1)}
								>
									{name()}
								</Button>
							</Show>
						)}
					</Index>
				</div>
			</Show>
			<p class={note}>The last {client().prefs.historySteps} steps are kept: more or fewer in the editor's settings (File)</p>
		</div>
	)
}

/**
 * The map as it was at each of its last saves (campaign plan EQ15), the newest on top: what changed since one, in the
 * words of `map diff --text`, and one taken back as a change to save
 */
export function VersionsPanel(props: { client: PanelClient }) {
	const client = follow(props.client, 'map')
	const versions = () => client().versions.entries()
	/** The version whose changes are shown, and what they are */
	const [shown, setShown] = createSignal<{ at: number; lines: string[] }>()
	const diff = async (version: MapVersion) => {
		if (shown()?.at === version.at) return setShown(undefined)
		setShown({ at: version.at, lines: await props.client.versions.diff(version) })
	}
	return (
		<div class={`${box} grid content-start`} data-versions-panel>
			<Show
				when={versions().length}
				fallback={
					<p class={note}>
						{client().file || client().mapId
							? 'No version yet: one is kept each time the map is saved'
							: 'The map is not saved yet: a version is kept each time it is'}
					</p>
				}
			>
				<div class='-mx-3 grid'>
					<For each={versions()}>
						{(version, index) => (
							<div data-version={version.at}>
								<div class={cn(listRow, 'pr-1', { [listRowPicked]: shown()?.at === version.at })}>
									<span class='min-w-0 flex-1 truncate'>
										{new Date(version.at).toLocaleString()}
										<span class='ml-2 text-[12px] text-faint-foreground'>
											{version.name} · {bytesText(version.size)} ({bytesText(version.kept)} kept)
											{index() === 0 ? ' · the last saved' : ''}
										</span>
									</span>
									<Button variant='bare' class={chip} tip='What changed from this version to the map as it is now' onClick={() => void diff(version)}>
										Diff
									</Button>
									<Button
										variant='bare'
										class={chip}
										tip='Take this version back, over the map as it is now: a change to save, its file not written until then'
										onClick={() => void props.client.versions.restore(version)}
									>
										Restore
									</Button>
								</div>
								<Show when={shown()?.at === version.at}>
									<pre
										class='mx-3 mb-1 overflow-x-auto rounded-md bg-panel-deep px-2 py-1 font-mono text-[12px] whitespace-pre-wrap'
										data-version-diff
									>
										{shown()!.lines.length ? shown()!.lines.join('\n') : 'no change'}
									</pre>
								</Show>
							</div>
						)}
					</For>
				</div>
			</Show>
			<p class={note}>The last 20 saves of each map are kept in this browser, not in the project</p>
		</div>
	)
}

/**
 * Where a line of the log leads in the editor: what on the map it is about (a field named as a thing of the editor's
 * own kinds is, `object`, `light`…, with its id), or where in the code it is
 */
export function logLeadsTo(client: PanelClient, entry: LogEntry): { tip: string; go: () => void } | undefined {
	const fields = entry.fields ?? {}
	for (const kind of BUILT_IN_COLLECTIONS) {
		const id = fields[namedKey(kind)]
		if (typeof id === 'number') return { tip: 'Select it, and look at it', go: () => client.selection.showTarget(named(kind, id)) }
	}
	if (!client.project.has()) return undefined
	if (typeof fields.file === 'string') {
		const file = fields.file
		return {
			tip: 'Open it in the code editor',
			go: () => void client.project.openInEditor(file, typeof fields.line === 'number' ? fields.line : undefined)
		}
	}
	const type = fields.type ?? fields.unit
	if (typeof type === 'string' && client.registry.units.has(type))
		return {
			tip: 'Open where it is defined, in the code editor',
			go: () => void client.project.openDefinition(client.game, type).catch(() => undefined)
		}
	return undefined
}

/**
 * The Console (S24): what the editor says, what the client says (a model that did not load), what a game played here
 * says, and the errors nobody caught, with their stacks. A line about something of the map selects it; a place in a
 * stack opens the code
 */
export function ConsolePanel(props: { client: PanelClient }) {
	return (
		<div class='h-full bg-panel text-foreground' data-console-panel>
			<LogConsole
				ring={props.client.logs}
				leadsTo={(entry) => logLeadsTo(props.client, entry)}
				openCode={props.client.project.has() ? (file, line) => void props.client.project.openInEditor(file, line) : undefined}
			/>
		</div>
	)
}

/** How many Metrics panels are open, by what they measure with */
const watching = new WeakMap<object, number>()

/** How often the Metrics panel reads the measures again, in milliseconds */
const METRICS_EVERY = 500

/**
 * How the editor's frame is spent, what is drawn and what memory is used, as a game's stats window says it: measured
 * while the panel is open (`client.perf`), as measuring costs a little
 */
export function MetricsPanel(props: { client: PanelClient }) {
	const [sample, setSample] = createSignal<PerfSample>()
	/** Moves with every read: what the grass's rows are read again by */
	const [reads, setReads] = createSignal(0)
	const read = () => {
		const { map } = props.client
		setSample(props.client.perf.sample(map.objects.length))
		setReads((n) => n + 1)
	}
	onMount(() => {
		// measured while any Metrics panel is open: pinned or unpinned, the new one is open before the old one goes
		const { perf } = props.client
		watching.set(perf, (watching.get(perf) ?? 0) + 1)
		perf.enabled = true
		const timer = setInterval(read, METRICS_EVERY)
		onCleanup(() => {
			clearInterval(timer)
			const left = (watching.get(perf) ?? 1) - 1
			watching.set(perf, left)
			if (!left) perf.enabled = false
		})
	})
	return (
		<div class={`${box} font-text`} data-metrics-panel>
			<Show when={sample()} fallback={<p class={note}>Measuring…</p>}>
				{(s) => (
					// the lists side by side as the drawer is wide, each kept whole
					<div class='columns-[260px] gap-2 [&_dd]:font-mono [&_dd]:text-[12px] [&_dl]:mb-2 [&_dl]:break-inside-avoid [&_dl]:rounded-md [&_dl]:border [&_dl]:border-border [&_dl]:bg-panel-deep [&_dl]:px-3 [&_dl]:py-2.5'>
						<h3 class='mb-2 break-inside-avoid rounded-md border border-border bg-panel-deep px-3 py-2.5 text-[12px] text-faint-foreground'>
							Renderer
							<span class='block font-mono text-[20px] text-foreground'>{s().renderer}</span>
							<span class='block text-[11px]'>{s().gpu}</span>
						</h3>
						<PerfList
							sample={s()}
							work='editor'
							simulation={false}
							counts={[
								{ label: 'Objects on the map', value: props.client.map.objects.length },
								{ label: 'Doodads', value: props.client.map.doodads.length }
							]}
						/>
						<FoliageMetrics client={props.client} tick={reads()} />
					</div>
				)}
			</Show>
		</div>
	)
}
