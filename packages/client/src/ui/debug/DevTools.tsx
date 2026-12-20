import type { EntityRow, InspectedSection, Inspection, InspectTarget, LoggedEvent, SessionDebug, WorldListing } from '@v12-engine/engine'
import { createEffect, createMemo, createSignal, For, on, onCleanup, Show, untrack } from 'solid-js'
import type { HudClient } from '#client/client/hudClient'
import { Button, IconButton, Label, NumberField, Tabs, Toggle } from '#client/ui/kit/index'
import { SearchField } from '#client/ui/kit/components.tsx'
import { matchWords, wordsOf } from '#client/ui/kit/search'
import { panel } from '#client/ui/kit/classes'
import { cn } from '#client/ui/kit/cn'
import { Collapsible, TreeView } from '#client/ui/kit/more.tsx'
import { Key } from '@solid-primitives/keyed'
import { LogConsole } from './LogConsole'
import { AiTab } from './AiTab'

/** How often the windows read what came back from the simulation */
const READ_EVERY = 250

/** The windows of the debug tools, beside the debug panel */
export const devWindow = panel({ class: 'flex max-h-[calc(100vh-260px)] w-[340px] animate-hud-in flex-col text-[12px]' })

const link = 'cursor-pointer text-accent underline decoration-dotted hover:text-foreground'

/** The window's heading */
const title = 'font-display text-[15px] font-bold text-accent'

/** Reads `read` every so often while the window is open, not while `paused` says so. What it starts with is the signal's own */
function poll(read: () => void, paused: () => boolean = () => false) {
	const timer = setInterval(() => paused() || read(), READ_EVERY)
	onCleanup(() => clearInterval(timer))
}

/** An entity as the inspector writes it, `footman#12`: a link to it */
const ENTITY = /^[\w.-]+#(\d+)$/

/** What the inspector's rows can do: change a number, open something else in it */
interface Hands {
	change(path: (string | number)[], value: number | boolean): void
	open(target: InspectTarget): void
}

/**
 * An entity, a player or the world as the rules have it: numbers, stats, orders, buffs, the game's own state and the
 * timers about it, updated live. A number of what it keeps can be changed in place, and what it has to do with is a
 * link. It follows the selection, until something is opened in it from elsewhere (`pinned`)
 *
 * @beta
 */
export function Inspector(props: {
	client: HudClient
	debug: SessionDebug
	pinned: InspectTarget | null
	open: (target: InspectTarget | null) => void
	/** Closes its window: no ✕ without, for one drawn in a place of its own (the editor's Inspector, a game played there) */
	onClose?: () => void
	/** In the place of its window's look */
	class?: string
}) {
	const ui = () => props.client.ui
	// the one the command card is about, or the first
	const followed = createMemo(() => {
		const selection = ui().selection()
		return (selection.find((item) => item.active) ?? selection[0])?.id ?? null
	})
	// selecting something on the map goes back to following the selection. Not as it opens: it may open on something else
	let opening = true
	createEffect(
		on(followed, () => {
			if (!opening) props.open(null)
			opening = false
		})
	)
	const target = createMemo(() => props.pinned ?? (followed() === null ? null : { entity: followed()! }))
	createEffect(() => props.debug.inspect(target()))
	onCleanup(() => props.debug.inspect(null))

	const [seen, setSeen] = createSignal<Inspection | null>(
		untrack(() => props.debug.inspection),
		{ equals: false }
	)
	// while a number is being typed, what is shown stays as it is
	let editing = false
	const typing = (target: EventTarget | null) =>
		target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || (target instanceof HTMLElement && target.isContentEditable)
	poll(
		() => setSeen(props.debug.inspection),
		() => editing
	)
	const hands: Hands = {
		change(path, value) {
			props.debug.set(path, value)
			setSeen(props.debug.inspection)
		},
		open: (opened) => props.open(opened)
	}

	return (
		<section class={props.class ?? devWindow} aria-label='Inspector'>
			<header class='flex items-baseline gap-2 px-3 pt-2 pb-1'>
				<h3 class={title}>Inspector</h3>
				<Show when={props.pinned}>
					<Button variant='bare' class={`${link} text-[11px]`} onClick={() => props.open(null)} tip='Show what is selected again'>
						back to the selection
					</Button>
				</Show>
				<Show when={props.onClose}>
					{(close) => (
						<IconButton class='ml-auto' variant='ghost' size='icon-sm' label='Close the inspector' onClick={() => close()()}>
							✕
						</IconButton>
					)}
				</Show>
			</header>
			<Show
				when={seen()}
				fallback={
					<p class='px-3 pb-3 text-muted-foreground'>Select something, or open it from the list of entities, to see it as the rules have it.</p>
				}
			>
				{(inspected) => (
					<div
						class='scroll-thin overflow-y-auto px-3 pb-3'
						// a number being typed, not a goal or a part opened with a click: those leave the inspector reading on
						onFocusIn={(event) => (editing = typing(event.target))}
						onFocusOut={() => {
							editing = false
							setSeen(props.debug.inspection)
						}}
					>
						<p class='mb-1 text-[13px]'>
							<strong>{inspected().title}</strong> <span class='text-muted-foreground'>{inspected().about}</span>
						</p>
						<p class='mb-2 text-muted-foreground tabular-nums'>
							<Show when={inspected().at}>
								{(at) => (
									<Button variant='bare' class={link} tip='Look at it' onClick={() => props.client.camera.lookAt(at())}>
										at {at().x.toFixed(1)}, {at().z.toFixed(1)}
									</Button>
								)}
							</Show>
							{inspected().at ? ' · ' : ''}tick {inspected().tick}
							{inspected().alive ? '' : ' · gone'}
							{inspected().flags.length ? ` · ${inspected().flags.join(', ')}` : ''}
						</p>
						<Show when={inspected().ai} fallback={<For each={inspected().sections}>{(section) => <Section section={section} hands={hands} />}</For>}>
							{/* a player a brain plays: what the rules have of them, and what the computer is thinking */}
							<Tabs tabs={PLAYER_TABS} value={playerTab()} onValue={setPlayerTab}>
								{(tab) =>
									tab === 'ai' ? (
										<Show when={inspected().ai}>
											{(report) => (
												<AiTab client={props.client} report={report()} open={props.open} tree={(value) => <Tree value={value} hands={hands} />} />
											)}
										</Show>
									) : (
										<For each={inspected().sections}>{(section) => <Section section={section} hands={hands} />}</For>
									)
								}
							</Tabs>
						</Show>
					</div>
				)}
			</Show>
		</section>
	)
}

/** The tabs of a player a brain plays: the rules' and the computer's */
const PLAYER_TABS = [
	{ id: 'player', label: 'Player' },
	{ id: 'ai', label: 'AI' }
] as const
/** The tab last picked, kept as the inspector opens on another player */
const [playerTab, setPlayerTab] = createSignal<(typeof PLAYER_TABS)[number]['id']>('player')

/** Shut at first: what is long and seldom looked at */
const SHUT = new Set(['Stats', 'Abilities', 'Production', 'Shop', 'Systems', 'Timers'])

function Section(props: { section: InspectedSection; hands: Hands }) {
	return (
		<Collapsible.Root class='mb-1.5 border-t border-border pt-1' defaultOpen={!SHUT.has(props.section.title)}>
			<Collapsible.Trigger class={cn('text-[12px] font-bold', props.section.own ? 'text-accent' : 'text-foreground')}>
				<Collapsible.Indicator>▸</Collapsible.Indicator>
				{props.section.title}
				{props.section.own ? <span class='ml-1 font-normal text-muted-foreground'>(the game’s)</span> : null}
				{props.section.path ? null : <span class='ml-1 font-normal text-muted-foreground'>(to read)</span>}
			</Collapsible.Trigger>
			<Collapsible.Content>
				<Tree value={props.section.value} path={props.section.path} hands={props.hands} />
			</Collapsible.Content>
		</Collapsible.Root>
	)
}

/** A value as rows of keys and what they hold. Numbers of what can be changed (`path`) are fields, entities links */
function Tree(props: { value: unknown; path?: (string | number)[]; hands: Hands }) {
	const rows = () => {
		const value = props.value
		if (Array.isArray(value)) return value.map((item, index) => [index, item] as const)
		if (value && typeof value === 'object') return Object.entries(value)
		return null
	}
	return (
		<Show when={rows()} fallback={<Leaf value={props.value} path={props.path} hands={props.hands} />}>
			{(list) => (
				<Show when={list().length} fallback={<span class='text-muted-foreground'>{Array.isArray(props.value) ? '[]' : '{}'}</span>}>
					<dl class='grid grid-cols-[auto_1fr] gap-x-2 gap-y-px pl-1.5'>
						<For each={list()}>
							{([key, item]) => {
								const at = props.path && [...props.path, key]
								const nested = item !== null && typeof item === 'object'
								return (
									<>
										<dt class={cn('text-muted-foreground', { 'col-span-2': nested })}>{key}</dt>
										<dd class={nested ? 'col-span-2 border-l border-border' : 'min-w-0 truncate tabular-nums'}>
											<Tree value={item} path={at} hands={props.hands} />
										</dd>
									</>
								)
							}}
						</For>
					</dl>
				</Show>
			)}
		</Show>
	)
}

function Leaf(props: { value: unknown; path?: (string | number)[]; hands: Hands }) {
	const entity = () => (typeof props.value === 'string' ? ENTITY.exec(props.value) : null)
	const text = () => <span data-tip={String(props.value)}>{String(props.value)}</span>
	return (
		<Show
			when={(typeof props.value === 'number' || typeof props.value === 'boolean') && props.path}
			fallback={
				<Show when={entity()} fallback={text()}>
					{(match) => (
						<Button variant='bare' class={link} onClick={() => props.hands.open({ entity: Number(match()[1]) })}>
							{String(props.value)}
						</Button>
					)}
				</Show>
			}
		>
			{(path) => (
				<Show
					when={typeof props.value === 'boolean'}
					fallback={
						<NumberField
							size='sm'
							class='w-22'
							steppers={false}
							value={props.value as number}
							onValue={(value) => props.hands.change(path(), value)}
						/>
					}
				>
					<Toggle on={props.value as boolean} onValue={(value) => props.hands.change(path(), value)} />
				</Show>
			)}
		</Show>
	)
}

/** Rows of one type shown at most: a forest has thousands of trees */
const ROWS = 60

/** A line of the tree of entities: a player, a type of theirs, or one entity (or the note that there are more) */
interface WorldNode {
	id: string
	label: string
	/** What is said after it, quietly */
	note?: string
	player?: WorldListing['players'][number]
	/** A type with few enough of it to show them from the start */
	few?: boolean
	entity?: number
	children?: WorldNode[]
}

/** A type of entity of a player, and those of it that are shown */
interface TypeGroup {
	type: string
	name: string
	count: number
	scenery: boolean
	rows: EntityRow[]
}

/**
 * Everything in the world, out of sight, hidden and scenery too: the world, each player, and what they have by type.
 * The world has no tree of entities of its own: this is the one it is shown as. A click opens it in the inspector
 *
 * @beta
 */
export function Entities(props: {
	client: HudClient
	debug: SessionDebug
	open: (target: InspectTarget) => void
	/** Closes its window: no ✕ without (the editor's Hierarchy, a game played there) */
	onClose?: () => void
	/** In the place of its window's look */
	class?: string
}) {
	props.debug.listing = true
	onCleanup(() => (props.debug.listing = false))
	const [world, setWorld] = createSignal<WorldListing | null>(
		untrack(() => props.debug.world),
		{ equals: false }
	)
	poll(() => setWorld(props.debug.world))
	const [words, setWords] = createSignal('')

	const players = createMemo(() => {
		const listing = world()
		if (!listing) return []
		const find = words().trim().toLowerCase().replace(/^#/, '')
		const sought = wordsOf(find)
		return listing.players.map((player) => {
			const groups = new Map<string, TypeGroup>()
			let count = 0
			for (const row of listing.entities) {
				if (row.owner !== player.id) continue
				if (find && !matchWords(sought, `${row.type} ${row.name} ${row.id}`) && String(row.id) !== find) continue
				count++
				let group = groups.get(row.type)
				if (!group) groups.set(row.type, (group = { type: row.type, name: row.name, count: 0, scenery: row.scenery, rows: [] }))
				group.count++
				if (group.rows.length < ROWS) group.rows.push(row)
			}
			return { player, count, groups: [...groups.values()].sort((a, b) => Number(a.scenery) - Number(b.scenery) || b.count - a.count) }
		})
	})

	// the tree it is shown as: each player, what they have by type, and each of those
	const tree = createMemo(() =>
		TreeView.createTreeCollection<WorldNode>({
			nodeToValue: (node) => node.id,
			nodeToString: (node) => node.label,
			rootNode: {
				id: 'world',
				label: '',
				children: players().map(({ player, count, groups }) => ({
					id: `p${player.id}`,
					label: player.name,
					note: `team ${player.team}${player.defeated ? ', defeated' : ''} · ${count}`,
					player,
					children: groups.map((group) => ({
						id: `p${player.id}:${group.type}`,
						label: group.name,
						note: `(${group.count})`,
						few: !group.scenery && group.count <= 12,
						children: [
							...group.rows.map((row) => ({
								id: `e${row.id}`,
								label: `#${row.id}`,
								note: `${row.health}/${row.maxHealth}${row.order ? ` · ${row.order}` : ''}${row.hidden ? ' · hidden' : ''}`,
								entity: row.id
							})),
							...(group.count > group.rows.length
								? [{ id: `p${player.id}:${group.type}:more`, label: `… ${group.count - group.rows.length} more: find them by id` }]
								: [])
						]
					}))
				}))
			}
		})
	)
	// open: what was opened by hand, once anything was; until then the players who play and the types with few of
	// them; and everything while something is searched for
	const [opened, setOpened] = createSignal<string[]>()
	const expanded = () => {
		const owners = tree().rootNode.children ?? []
		if (words()) return owners.flatMap((owner) => [owner.id, ...(owner.children ?? []).map((group) => group.id)])
		return (
			opened() ??
			owners.flatMap((owner) => [
				...(owner.player?.neutral ? [] : [owner.id]),
				...(owner.children ?? []).filter((group) => group.few).map((group) => group.id)
			])
		)
	}

	return (
		<section class={props.class ?? devWindow} aria-label='Entities'>
			<header class='flex items-baseline justify-between px-3 pt-2 pb-1'>
				<h3 class={title}>
					Entities <span class='font-text text-[12px] font-normal text-muted-foreground'>{world()?.entities.length ?? 0}</span>
				</h3>
				<Show when={props.onClose}>
					{(close) => (
						<IconButton variant='ghost' size='icon-sm' label='Close the list of entities' onClick={() => close()()}>
							✕
						</IconButton>
					)}
				</Show>
			</header>
			<div class='px-3 pb-1.5'>
				<SearchField size='sm' placeholder='Find: a type, a name, #id…' aria-label='Find' value={words()} onValue={setWords} />
			</div>
			<div class='scroll-thin min-h-0 overflow-y-auto px-3 pb-3'>
				<Button variant='bare' class={`${link} mb-1 block font-bold`} onClick={() => props.open({ world: true })}>
					World
				</Button>
				{/* Ark's tree: the arrows walk it and open and close a player or a type */}
				<TreeView.Root collection={tree()} expandedValue={expanded()} onExpandedChange={(details) => setOpened(details.expandedValue)}>
					<TreeView.Tree aria-label='Everything in the world'>
						<Key each={tree().rootNode.children ?? []} by={(node) => node.id}>
							{(owner, at) => (
								<TreeView.NodeProvider node={owner()} indexPath={[at()]}>
									<TreeView.Branch class='border-t border-border py-0.5'>
										<TreeView.BranchControl class='text-[12px]'>
											<TreeView.BranchIndicator>▸</TreeView.BranchIndicator>
											<TreeView.BranchText>
												<Button
													variant='bare'
													class={`${link} font-bold`}
													onClick={(event) => {
														// the name opens the player in the inspector; the rest of the line folds
														event.stopPropagation()
														props.open({ player: owner().player!.id })
													}}
												>
													{owner().label}
												</Button>{' '}
												<span class='text-muted-foreground'>{owner().note}</span>
											</TreeView.BranchText>
										</TreeView.BranchControl>
										<TreeView.BranchContent>
											<Key each={owner().children ?? []} by={(node) => node.id}>
												{(group, groupAt) => (
													<TreeView.NodeProvider node={group()} indexPath={[at(), groupAt()]}>
														<TreeView.Branch>
															<TreeView.BranchControl class='text-[12px]'>
																<TreeView.BranchIndicator>▸</TreeView.BranchIndicator>
																<TreeView.BranchText>
																	{group().label} <span class='text-muted-foreground'>{group().note}</span>
																</TreeView.BranchText>
															</TreeView.BranchControl>
															<TreeView.BranchContent class='tabular-nums'>
																<Key each={group().children ?? []} by={(node) => node.id}>
																	{(row, rowAt) => (
																		<TreeView.NodeProvider node={row()} indexPath={[at(), groupAt(), rowAt()]}>
																			<TreeView.Item
																				class='text-[12px]'
																				onClick={() => row().entity !== undefined && props.open({ entity: row().entity! })}
																				onKeyDown={(event) =>
																					event.key === 'Enter' && row().entity !== undefined && props.open({ entity: row().entity! })
																				}
																			>
																				<TreeView.ItemText>
																					<Show when={row().entity !== undefined} fallback={<span class='text-muted-foreground'>{row().label}</span>}>
																						<span class={link}>{row().label}</span> <span class='text-muted-foreground'>{row().note}</span>
																					</Show>
																				</TreeView.ItemText>
																			</TreeView.Item>
																		</TreeView.NodeProvider>
																	)}
																</Key>
															</TreeView.BranchContent>
														</TreeView.Branch>
													</TreeView.NodeProvider>
												)}
											</Key>
										</TreeView.BranchContent>
									</TreeView.Branch>
								</TreeView.NodeProvider>
							)}
						</Key>
					</TreeView.Tree>
				</TreeView.Root>
			</div>
		</section>
	)
}

/** Rows shown at most, newest first */
const SHOWN = 150

const describe = (detail: unknown) => (detail === undefined ? '' : typeof detail === 'string' ? detail : JSON.stringify(detail))

/**
 * The events and hooks of the last seconds as they happen, the game's own among them, with the listeners and handlers
 * that ran on them. Filtered by words, and by what they are
 *
 * @beta
 */
export function EventLog(props: { client: HudClient; debug: SessionDebug; onClose: () => void }) {
	props.debug.logging = true
	onCleanup(() => (props.debug.logging = false))

	const [entries, setEntries] = createSignal<readonly LoggedEvent[]>(untrack(() => [...props.debug.log()]))
	const [words, setWords] = createSignal('')
	const [engine, setEngine] = createSignal(true)
	const [hooks, setHooks] = createSignal(true)
	const [frozen, setFrozen] = createSignal(false)
	poll(() => setEntries([...props.debug.log()]), frozen)

	const tickRate = props.client.session.tickRate
	const shown = createMemo(() => {
		const find = wordsOf(words())
		const out: { entry: LoggedEvent; detail: string }[] = []
		const list = entries()
		for (let i = list.length - 1; i >= 0 && out.length < SHOWN; i--) {
			const entry = list[i]
			if (!hooks() && entry.kind === 'hook') continue
			if (!engine() && !entry.own) continue
			const detail = describe(entry.detail)
			if (!matchWords(find, `${entry.name} ${entry.ran.join(' ')} ${detail}`)) continue
			out.push({ entry, detail })
		}
		return out
	})

	return (
		<section class={devWindow} aria-label='Event log'>
			<header class='flex items-baseline justify-between px-3 pt-2 pb-1'>
				<h3 class={title}>Event log</h3>
				<IconButton variant='ghost' size='icon-sm' label='Close the event log' onClick={() => props.onClose()}>
					✕
				</IconButton>
			</header>
			<div class='grid gap-1 px-3 pb-1.5'>
				<SearchField size='sm' placeholder='Filter: a name, a listener, an id…' aria-label='Filter' value={words()} onValue={setWords} />
				<div class='flex flex-wrap items-center gap-x-3 gap-y-1'>
					<Label class='flex items-center gap-1.5'>
						<Toggle on={engine()} onValue={setEngine} />
						The engine’s
					</Label>
					<Label class='flex items-center gap-1.5'>
						<Toggle on={hooks()} onValue={setHooks} />
						Hooks
					</Label>
					<Button
						size='sm'
						variant={frozen() ? 'chosen' : 'default'}
						class='ml-auto'
						onClick={() => setFrozen(!frozen())}
						aria-pressed={frozen() ? 'true' : 'false'}
					>
						{frozen() ? 'Go on' : 'Hold'}
					</Button>
					<Button
						size='sm'
						onClick={() => {
							props.debug.clearLog()
							setEntries([])
						}}
					>
						Clear
					</Button>
				</div>
			</div>
			<ol class='scroll-thin min-h-0 overflow-y-auto px-3 pb-2 font-mono text-[11px] leading-[1.35]'>
				<For each={shown()} fallback={<li class='text-muted-foreground'>Nothing yet.</li>}>
					{({ entry, detail }) => (
						<li class='border-t border-border/50 py-0.5' data-tip={detail}>
							<span class='text-muted-foreground tabular-nums'>{(entry.tick / tickRate).toFixed(2)}s </span>
							<span class={entry.own ? 'font-bold text-accent' : entry.kind === 'hook' ? 'text-mana' : 'text-foreground'}>
								{entry.kind === 'hook' ? `hook ${entry.name}` : entry.name}
							</span>
							<Show when={entry.count && entry.count > 1}>
								<span class='text-muted-foreground'> ×{entry.count}</span>
							</Show>
							<Show when={entry.ran.length}>
								<span class='text-health-high'> → {entry.ran.join(', ')}</span>
							</Show>
							<Show when={detail}>
								<span class='block truncate text-muted-foreground'>{detail}</span>
							</Show>
						</li>
					)}
				</For>
			</ol>
		</section>
	)
}

/**
 * What the client and the game played said (S24), beside the event log: the same console as the editor's, over the
 * client's own (`client.logs`). A line about an entity opens it in the inspector; a place in a stack opens the code,
 * while a dev server serves the page
 *
 * @beta
 */
export function ConsoleWindow(props: { client: HudClient; open?: (target: InspectTarget) => void; onClose: () => void }) {
	return (
		<section class={panel({ class: 'flex h-[420px] max-h-[calc(100vh-200px)] w-[520px] animate-hud-in flex-col text-[12px]' })} aria-label='Console'>
			<header class='flex items-baseline justify-between px-3 pt-2 pb-1'>
				<h3 class={title}>Console</h3>
				<IconButton variant='ghost' size='icon-sm' label='Close the console' onClick={() => props.onClose()}>
					✕
				</IconButton>
			</header>
			<div class='min-h-0 flex-1'>
				<LogConsole
					ring={props.client.logs}
					leadsTo={(entry) => {
						const entity = entry.fields?.entity
						const open = props.open
						return typeof entity === 'number' && open ? { tip: 'Open it in the inspector', go: () => open({ entity }) } : undefined
					}}
					openCode={props.client.runtime.openCode}
				/>
			</div>
		</section>
	)
}
