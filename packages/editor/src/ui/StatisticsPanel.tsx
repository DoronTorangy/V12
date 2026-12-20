import { createMemo, createSignal, For, onCleanup, onMount, type JSX, Show } from 'solid-js'
import { QUALITY_PRESETS } from '@v12-engine/client/common'
import { Button, cn } from '@v12-engine/client/kit'
import type { EditorPanelProps } from '#editor/editor/panels'
import type { CountedThings } from '#editor/editor/statistics'
import type { TriangleStatistics } from '#editor/editor/parts/statistics'
import { follow, h3, listRow, note, selectionPanel } from './shared'

/** How often the triangles drawn are read again, in milliseconds */
const TRIANGLES_EVERY = 500

/** What each preset is called */
const PRESET_NAMES = { low: 'Low', medium: 'Medium', high: 'High' } as const

/** A share of a whole, as a person says it */
const percent = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : '–')

/** A count of thousands and millions, shortly */
const short = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M` : n >= 1e4 ? `${Math.round(n / 1e3)}k` : String(n))

/**
 * The Statistics panel (campaign plan EQ7): what is on the map, counted. Each player's units, buildings and supply,
 * the mines and trees in reach of each start, the shares of the ground walked and built on, the triangles drawn against
 * what each quality may draw. A click on a count selects what it counts (a share shows its overlay); in code,
 * `editor.statistics`
 */
export function StatisticsPanel(props: EditorPanelProps) {
	const client = follow(props.editor, 'map')
	const stats = createMemo(() => client().statistics.map())
	const [triangles, setTriangles] = createSignal<TriangleStatistics>()
	onMount(() => {
		const read = () => setTriangles(props.editor.statistics.triangles())
		read()
		const timer = setInterval(read, TRIANGLES_EVERY)
		onCleanup(() => clearInterval(timer))
	})
	/** A count that selects what it counts, or a plain number where there is nothing to select */
	const count = (label: string, counted: CountedThings, more?: JSX.Element) => (
		<Button
			variant='bare'
			class={cn(listRow, 'h-7!')}
			disabled={!counted.count}
			tip={counted.count ? `Select them (${counted.count})` : `No ${label.toLowerCase()} here to select`}
			data-statistic={label}
			onClick={() => props.editor.statistics.select(counted.things)}
		>
			<span class='min-w-0 flex-1 truncate'>{label}</span>
			<span class='font-mono text-[12px]' data-statistic-count>
				{counted.count}
			</span>
			{more}
		</Button>
	)
	const share = (label: string, part: number, overlay: 'walkable' | 'buildable', tip: string) => (
		<Button
			variant='bare'
			class={cn(listRow, 'h-7!')}
			tip={tip}
			pressed={(client().changes.of('view'), props.editor.overlays.has(overlay))}
			data-statistic={label}
			onClick={() => props.editor.toggleOverlay(overlay)}
		>
			<span class='min-w-0 flex-1 truncate'>{label}</span>
			<span class='font-mono text-[12px]' data-statistic-count>
				{percent(part, stats().cells)}
			</span>
		</Button>
	)
	return (
		<aside class={selectionPanel} data-statistics-panel>
			<h3 class={h3}>Players</h3>
			<For each={stats().players}>
				{(player) => (
					<div class='mb-2 grid gap-0.5 rounded-md border border-border bg-panel-deep p-2' data-statistics-player={player.player}>
						<p class='font-semibold'>{player.name}</p>
						{count('Units', player.units, <span class={`${note} mt-0!`}>{player.supply.used ? `· ${player.supply.used} supply` : ''}</span>)}
						{count(
							'Buildings',
							player.buildings,
							<span class={`${note} mt-0!`}>{player.supply.provided ? `· ${player.supply.provided} supply` : ''}</span>
						)}
						<Show when={player.start}>
							{(start) => (
								<>
									{count(
										'Mines at the start',
										start().mines,
										<span class={`${note} mt-0!`}>{start().amount ? `· ${start().amount} in them` : ''}</span>
									)}
									{count('Trees at the start', start().trees)}
								</>
							)}
						</Show>
					</div>
				)}
			</For>
			<h3 class={h3}>Ground</h3>
			<p class={note}>{stats().cells} cells in play</p>
			{share('Walked on', stats().pathable, 'walkable', 'Where something on foot goes, steep slopes left out: a click shows it (Shift+P)')}
			{share('Built on', stats().buildable, 'buildable', 'Where a building can go, what stands there left out: a click shows it (Shift+B)')}
			<h3 class={h3}>Triangles</h3>
			<Show when={triangles()} fallback={<p class={note}>Measuring…</p>}>
				{(drawn) => (
					<div class='grid gap-1' data-statistics-triangles>
						<p>
							<span class='font-mono' data-statistics-drawn>
								{short(drawn().drawn)}
							</span>{' '}
							drawn now{' '}
							<span class={`${note} mt-0!`}>
								{drawn().fits ? `· fits ${PRESET_NAMES[drawn().fits!].toLowerCase()} and up` : '· over every quality’s budget'}
							</span>
						</p>
						<For each={QUALITY_PRESETS}>
							{(preset) => {
								const part = () => drawn().drawn / drawn().budgets[preset]
								return (
									<div class='flex items-center gap-2 text-[12px]' data-statistics-budget={preset}>
										<span class='w-16 flex-none'>{PRESET_NAMES[preset]}</span>
										<span class='h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-border'>
											<span
												class={cn('block h-full rounded-full', part() > 1 ? 'bg-danger' : part() > 0.8 ? 'bg-warning' : 'bg-accent')}
												style={{ width: `${Math.min(1, part()) * 100}%` }}
											/>
										</span>
										<span class='w-20 flex-none text-right font-mono'>
											{percent(drawn().drawn, drawn().budgets[preset])} of {short(drawn().budgets[preset])}
										</span>
									</div>
								)
							}}
						</For>
						<p class={note}>What is in view now, the ground and the water too; the game says each quality’s budget (scene.quality.triangles)</p>
					</div>
				)}
			</Show>
		</aside>
	)
}
