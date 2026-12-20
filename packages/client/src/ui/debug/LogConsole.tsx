import { LOG_LEVELS, type LogEntry, type LogLevel, type LogRing } from '@v12-engine/engine'
import { createEffect, createMemo, createSignal, For, onCleanup, onMount, Show } from 'solid-js'
import { categoriesOf, countLevels, filterLog, foldRepeats, type LogRow, sourcesOf, stackFrames } from '#client/client/logView'
import { Button } from '#client/ui/kit/index'
import { SearchField } from '#client/ui/kit/components.tsx'
import { cn } from '#client/ui/kit/cn'
import { Select } from '#client/ui/kit/fields.tsx'

/** How high a line is, in pixels: every line is, so that only those in view are drawn */
const ROW = 20

const LEVEL_LOOK: Record<LogLevel, { label: string; class: string }> = {
	debug: { label: 'Debug', class: 'text-muted-foreground' },
	info: { label: 'Info', class: 'text-foreground' },
	warn: { label: 'Warnings', class: 'text-warning' },
	error: { label: 'Errors', class: 'text-danger' }
}

const time = (at: number) => new Date(at).toLocaleTimeString(undefined, { hour12: false })

/** What a line says it is about, in a few words: the fields but an error, which is shown under it when it is picked */
function fieldsLine(entry: LogEntry): string {
	if (!entry.fields) return ''
	const { error: _error, ...rest } = entry.fields
	return Object.keys(rest).length ? JSON.stringify(rest) : ''
}

/** Whether words of the page are selected: a click that ends a drag over them selects, and does nothing else */
/** The source a Select says for the page's own lines: no game's id has a space */
const PAGE = ' page'

const selecting = () => !!globalThis.getSelection?.()?.toString()

/** A line whole, as text: what it said, when, where, its fields and its stack */
function entryText(row: LogRow): string {
	const { entry } = row
	const fields = fieldsLine(entry)
	return [
		`${new Date(entry.time).toISOString()} ${entry.level} [${entry.category}] ${entry.message}${row.count > 1 ? ` (×${row.count})` : ''}`,
		...(fields ? [fields] : []),
		...(stackOf(entry) ? [stackOf(entry)!] : [])
	].join('\n')
}

const stackOf = (entry: LogEntry): string | undefined => {
	const error = entry.fields?.error
	return error && typeof error === 'object' && 'stack' in error && typeof error.stack === 'string' ? error.stack : undefined
}

/**
 * What the log console is given: the ring it shows, what a line leads to, the levels shown
 *
 * @beta
 */
export interface LogConsoleProps {
	/** The entries kept, and told of as they come */
	ring: LogRing
	/**
	 * What a line leads to, when it leads somewhere: words for its tooltip ("Select it") with what a click does. The
	 * line is picked either way, and its whole entry shown under the list
	 */
	leadsTo?: (entry: LogEntry) => { tip: string; go: () => void } | undefined
	/** Opens a place in the code (a line of a stack): a file of the project and its line. No links without it */
	openCode?: (file: string, line: number) => void
	/** The levels shown at first: all but `debug` when left out */
	levels?: LogLevel[]
	/** CSS classes added to the console's element */
	class?: string
}

/**
 * A console of the log (S24): the last entries kept, newest at the bottom, lines said again and again folded into one
 * with a count; shown or hidden by level, by the part that said them, by words. A line picked is shown whole under the
 * list, an error with its stack, each place of it a link to the code. Only the lines in view are drawn
 *
 * @beta
 */
export function LogConsole(props: LogConsoleProps) {
	const [version, setVersion] = createSignal(0)
	const [levels, setLevels] = createSignal<ReadonlySet<LogLevel>>(new Set(props.levels ?? ['info', 'warn', 'error']))
	const [category, setCategory] = createSignal<string>('')
	/** The source picked: a game's id, `PAGE` for the page's own, or nothing for every source */
	const [source, setSource] = createSignal<string>('')
	const [words, setWords] = createSignal('')
	const [picked, setPicked] = createSignal<LogRow>()
	const [scroll, setScroll] = createSignal(0)
	const [height, setHeight] = createSignal(200)
	let list!: HTMLDivElement
	/** Whether the list follows what comes, as long as it is at its end */
	let following = true

	// many entries in a frame are one redraw
	let frame = 0
	onMount(() => {
		const stop = props.ring.onEntry(() => {
			if (!frame) frame = requestAnimationFrame(() => ((frame = 0), setVersion((n) => n + 1)))
		})
		const watched = new ResizeObserver(() => setHeight(list.clientHeight))
		watched.observe(list)
		setHeight(list.clientHeight)
		onCleanup(() => {
			stop()
			watched.disconnect()
			cancelAnimationFrame(frame)
		})
	})

	const entries = createMemo(() => (version(), [...props.ring.entries()]))
	const counts = createMemo(() => countLevels(entries()))
	const categories = createMemo(() => categoriesOf(entries()))
	const sources = createMemo(() => sourcesOf(entries()))
	const rows = createMemo(() =>
		filterLog(foldRepeats(entries()), {
			levels: levels(),
			category: category() || undefined,
			source: source() === '' ? undefined : source() === PAGE ? null : source(),
			words: words()
		})
	)
	const shown = createMemo(() => {
		const first = Math.max(0, Math.floor(scroll() / ROW) - 4)
		const last = Math.min(rows().length, Math.ceil((scroll() + height()) / ROW) + 4)
		return { first, rows: rows().slice(first, last) }
	})
	// to the end, as more comes, while it was there
	createEffect(() => {
		const count = rows().length
		if (following) queueMicrotask(() => list && (list.scrollTop = count * ROW))
	})

	const toggle = (level: LogLevel) => {
		const now = new Set(levels())
		if (now.has(level)) now.delete(level)
		else now.add(level)
		setLevels(now)
	}

	return (
		<div class={cn('flex h-full min-h-0 flex-col text-[12px]', props.class)} data-log-console>
			<div class='flex flex-none flex-wrap items-center gap-1.5 border-b border-border px-3 py-2'>
				<For each={[...LOG_LEVELS]}>
					{(level) => (
						<Button
							size='sm'
							class={cn(
								'h-[26px] rounded-full! px-2.5 text-[13px]',
								levels().has(level) ? 'border-accent-line! bg-accent-soft!' : 'text-muted-foreground!'
							)}
							aria-pressed={levels().has(level) ? 'true' : 'false'}
							data-level={level}
							tip={`${LEVEL_LOOK[level].label}: shown or not`}
							onClick={() => toggle(level)}
						>
							<span class={cn('size-[7px] rounded-full bg-current', LEVEL_LOOK[level].class)} />
							{LEVEL_LOOK[level].label}
							<span class='font-mono text-[11px] text-faint-foreground tabular-nums'>{counts()[level]}</span>
						</Button>
					)}
				</For>
				<Select
					size='sm'
					class='w-36'
					wide={false}
					value={category()}
					none='Every part'
					aria-label='The part that said it'
					data-tip='What one part said alone (the editor, the renderer, the game…), or every part'
					options={categories()}
					onValue={setCategory}
				/>
				{/* where it was said: a game's, or the page's own; where more than one said something */}
				<Show when={sources().length > 1 || source() !== ''}>
					<Select
						size='sm'
						class='w-36'
						wide={false}
						value={source()}
						none='Every source'
						aria-label='Where it was said'
						data-tip='What a game said alone, or the page itself (the editor, the client), or every source'
						options={sources().map((each) => (each === null ? { value: PAGE, label: 'The page' } : { value: each, label: each }))}
						onValue={setSource}
					/>
				</Show>
				<SearchField
					size='sm'
					class='h-[26px] max-w-[260px] min-w-24 flex-1'
					placeholder='Find words'
					aria-label='Find words'
					value={words()}
					onValue={setWords}
				/>
				<span class='flex-1' />
				<Button
					size='sm'
					variant='ghost'
					class='h-[26px] px-2.5 text-[13px] text-muted-foreground'
					tip='Empties the list: what is said from now on comes in'
					onClick={() => {
						props.ring.clear()
						setPicked(undefined)
						setVersion((n) => n + 1)
					}}
				>
					Clear
				</Button>
			</div>
			<div
				ref={list}
				class='scroll-thin relative min-h-0 flex-1 overflow-y-auto font-mono text-[11px]'
				onScroll={() => {
					setScroll(list.scrollTop)
					following = list.scrollTop + list.clientHeight >= list.scrollHeight - ROW
				}}
				data-log-lines
			>
				<div style={{ height: `${rows().length * ROW}px` }}>
					<div style={{ transform: `translateY(${shown().first * ROW}px)` }}>
						<For each={shown().rows}>
							{(row) => {
								const lead = () => props.leadsTo?.(row.entry)
								return (
									// not a button: the words of a button cannot be selected, and a line's are there to be copied
									<div
										role='button'
										tabIndex={0}
										class={cn(
											'flex w-full cursor-default items-center gap-2 border-b border-border/40 px-2 text-left select-text hover:bg-panel-raised',
											{
												'bg-panel-raised': picked()?.at === row.at
											}
										)}
										style={{ height: `${ROW}px` }}
										data-log-line={row.entry.level}
										data-tip={lead()?.tip}
										onClick={() => {
											// the end of a drag that selected words is not a pick
											if (selecting()) return
											setPicked(row)
											lead()?.go()
										}}
										onKeyDown={(event) => {
											if (event.key !== 'Enter' && event.key !== ' ') return
											event.preventDefault()
											setPicked(row)
											lead()?.go()
										}}
									>
										<span class='flex-none text-muted-foreground tabular-nums'>{time(row.entry.time)}</span>
										<span class={cn('flex-none', LEVEL_LOOK[row.entry.level].class)}>{row.entry.level}</span>
										<span class='flex-none text-muted-foreground'>[{row.entry.category}]</span>
										<span class={cn('min-w-0 flex-1 truncate', LEVEL_LOOK[row.entry.level].class)}>
											{row.entry.message} <span class='text-muted-foreground'>{fieldsLine(row.entry)}</span>
										</span>
										<Show when={row.count > 1}>
											<span class='flex-none rounded-full bg-panel-deep px-1.5 text-muted-foreground tabular-nums' data-log-count>
												{row.count}
											</span>
										</Show>
									</div>
								)
							}}
						</For>
					</div>
				</div>
				<Show when={!rows().length}>
					<p class='absolute inset-x-0 top-0 px-2 py-1 font-text text-[12px] text-muted-foreground'>
						{entries().length ? 'Nothing shown: the levels, the part or the words leave all of it out' : 'Nothing said yet'}
					</p>
				</Show>
			</div>
			<Show when={picked()}>{(row) => <Picked row={row()} openCode={props.openCode} onClose={() => setPicked(undefined)} />}</Show>
		</div>
	)
}

/** A line picked, whole: when, what part and what game said it, its fields, and an error's stack with links to the code */
function Picked(props: { row: LogRow; openCode?: (file: string, line: number) => void; onClose: () => void }) {
	const entry = () => props.row.entry
	const stack = () => stackOf(entry())
	return (
		<div
			class='scroll-thin max-h-[45%] flex-none overflow-y-auto border-t border-border px-2 py-1.5 font-mono text-[11px] select-text'
			data-log-picked
		>
			<div class='flex items-start gap-2'>
				<p class={cn('min-w-0 flex-1 font-text text-[13px] break-words', LEVEL_LOOK[entry().level].class)}>{entry().message}</p>
				<Button
					size='sm'
					class='h-5 flex-none px-1.5 text-[11px]'
					data-tip='Copy all of it: when, where, its fields and its stack'
					onClick={() => void navigator.clipboard?.writeText(entryText(props.row))}
				>
					Copy
				</Button>
				<Button variant='bare' class='flex-none text-muted-foreground hover:text-foreground' aria-label='Close' onClick={() => props.onClose()}>
					✕
				</Button>
			</div>
			<p class='text-muted-foreground'>
				{time(entry().time)} · {entry().level} · {entry().category}
				{entry().game !== undefined ? ` · ${entry().game}${entry().tick !== undefined ? `, tick ${entry().tick}` : ''}` : ''}
				{props.row.count > 1 ? ` · said ${props.row.count} times in a row` : ''}
			</p>
			<Show when={fieldsLine(entry())}>
				<pre class='whitespace-pre-wrap text-foreground'>{JSON.stringify({ ...entry().fields, error: undefined }, null, 1)}</pre>
			</Show>
			<Show when={stack()}>
				{(text) => (
					<ol class='mt-1'>
						<For each={stackFrames(text())}>
							{(frame) => (
								<li class='truncate'>
									<Show when={frame.file && props.openCode} fallback={<span class='text-muted-foreground'>{frame.text}</span>}>
										<Button
											variant='bare'
											class='text-accent underline decoration-dotted hover:text-foreground'
											tip='Open it in the code editor'
											onClick={() => props.openCode!(frame.file!, frame.line!)}
										>
											{frame.text}
										</Button>
									</Show>
								</li>
							)}
						</For>
					</ol>
				)}
			</Show>
		</div>
	)
}
