import { createSignal, For, onCleanup, onMount, Show } from 'solid-js'
import type { EditorClient } from '#editor/editor/EditorClient'
import type { DockSide } from '#editor/editor/layout'
import { badgeParts, type EditorPanelDef, panelFits, panelName } from '#editor/editor/panels'
import { Button, Popover, useOverlays } from '@v12-engine/client/kit'
import { cn } from '@v12-engine/client/kit'
import type { MenuItem } from '@v12-engine/client'
import { Icon } from './icons'
import { follow, uiScaled } from './shared'

/*
 * The rails of the editor (S22): a column of icons at its left and at its right, and a bar of names along its bottom,
 * one for each panel (VS Code's activity bar, IntelliJ's tool window bars). A click opens the panel beside its rail, a
 * second closes it; a right click has the rest: pinned into the layout or over the scene, floating, on another rail.
 */

const SIDE_NAMES: Record<DockSide, string> = { left: 'the left', right: 'the right', bottom: 'the bottom' }

/** What a right click on a panel's icon offers */
function menuOf(client: EditorClient, panel: EditorPanelDef): MenuItem[] {
	const dock = client.dock
	if (!dock) return []
	const open = dock.stateOf(panel.id) !== 'closed'
	const side = dock.sideOf(panel.id)
	return [
		{ label: open ? 'Close' : 'Open', run: () => dock.toggle(panel.id) },
		{
			label: 'Pinned into the layout',
			checked: dock.pinned(panel.id),
			separator: true,
			run: () => dock.pin(panel.id, !dock.pinned(panel.id))
		},
		{ label: 'Float on its own', checked: dock.stateOf(panel.id) === 'floating', run: () => dock.float(panel.id) },
		...(['left', 'right', 'bottom'] as const).map((to, index): MenuItem => ({
			label: `On ${SIDE_NAMES[to]}`,
			checked: side === to,
			separator: index === 0,
			run: () => dock.move(panel.id, to)
		}))
	]
}

/** What an icon's tooltip says of where its panel is */
const STATES = {
	closed: '',
	open: ' (open: click to close)',
	behind: ' (open, behind another: click to show)',
	over: ' (open over the scene: click to close)',
	floating: ' (floating: click to close)'
} as const

/** What a panel's icon carries while it is dragged to another rail */
const PANEL_DRAG = 'application/x-editor-panel'
/** The panel whose icon is being dragged, for the rails to show where it can go */
const [carried, setCarried] = createSignal<string>()

/** What makes a panel's icon one to drag to another rail */
const carrying = (id: string) => ({
	draggable: true,
	onDragStart: (event: DragEvent) => {
		event.dataTransfer?.setData(PANEL_DRAG, id)
		if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
		setCarried(id)
	},
	onDragEnd: () => {
		setCarried(undefined)
		setSlot(undefined)
	}
})

/** Where a dragged icon would go among the others: before or after the icon it is over */
const [slot, setSlot] = createSignal<{ id: string; after: boolean }>()

/**
 * What makes a panel's icon one to drop another on: the dragged one goes before it or after it (by which half of it
 * the pointer is over), on its rail, and keeps that place (the dock's `move` with `before`)
 */
function slotting(client: EditorClient, side: DockSide, id: string, across: boolean) {
	return {
		onDragOver: (event: DragEvent) => {
			if (!event.dataTransfer?.types.includes(PANEL_DRAG) || !carried()) return
			event.preventDefault()
			event.stopPropagation()
			event.dataTransfer.dropEffect = 'move'
			const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
			const after = across ? event.clientX > box.left + box.width / 2 : event.clientY > box.top + box.height / 2
			const now = slot()
			if (now?.id !== id || now.after !== after) setSlot({ id, after })
		},
		onDrop: (event: DragEvent) => {
			const moving = event.dataTransfer?.getData(PANEL_DRAG)
			const at = slot()
			setSlot(undefined)
			setCarried(undefined)
			if (!moving || !at) return
			event.preventDefault()
			event.stopPropagation()
			const list = panelsOf(client, side).map((panel) => panel.id)
			const index = list.indexOf(at.id)
			client.dock?.move(moving, side, at.after ? list[index + 1] : at.id)
		}
	}
}

/** The line where a dragged icon would go, at an icon's edge */
function SlotLine(props: { id: string; across: boolean }) {
	return (
		<Show when={carried() && carried() !== props.id && slot()?.id === props.id}>
			<span
				class={cn(
					'pointer-events-none absolute rounded-full bg-accent',
					props.across ? 'inset-y-0.5 w-0.5' : 'inset-x-0.5 h-0.5',
					props.across ? (slot()?.after ? '-right-px' : '-left-px') : slot()?.after ? '-bottom-0.5' : '-top-0.5'
				)}
				data-rail-slot={slot()?.after ? 'after' : 'before'}
			/>
		</Show>
	)
}

/**
 * What makes a rail (or the bar along the bottom) where a panel's icon is dropped: the panel is on that side from then on,
 * as its right click's "On the left" says. It shows, while an icon of another side is dragged
 */
function dropping(client: EditorClient, side: DockSide) {
	const [over, setOver] = createSignal(false)
	/** Shown as a place to drop while an icon of another side is dragged; one of its own is put last when dropped on it */
	const takes = () => {
		const id = carried()
		return !!id && client.dock?.sideOf(id) !== side
	}
	return {
		look: () =>
			takes()
				? over()
					? 'bg-accent-soft outline-1 -outline-offset-1 outline-solid outline-accent'
					: 'outline-1 -outline-offset-1 outline-dashed outline-accent-line'
				: '',
		handlers: {
			onDragOver: (event: DragEvent) => {
				if (!event.dataTransfer?.types.includes(PANEL_DRAG) || !carried()) return
				event.preventDefault()
				event.dataTransfer.dropEffect = 'move'
				setOver(true)
			},
			onDragLeave: () => setOver(false),
			onDrop: (event: DragEvent) => {
				const id = event.dataTransfer?.getData(PANEL_DRAG)
				setOver(false)
				setCarried(undefined)
				setSlot(undefined)
				if (!id) return
				event.preventDefault()
				// last on this rail
				client.dock?.move(id, side, undefined)
			}
		}
	}
}

/** The panels of a rail there are now (`EditorPanelDef.when`), in the order they were made known */
const panelsOf = (client: EditorClient, side: DockSide) =>
	client.dock?.all().filter((panel) => client.dock!.sideOf(panel.id) === side && panelFits(panel, client)) ?? []

/** What a panel's icon says it is: what it called itself while it is open, else its name */
const titleOf = (client: EditorClient, panel: EditorPanelDef) => client.dock?.panel(panel.id)?.title() ?? panelName(panel)

/** The key that opens and closes a panel, for its icon's tooltip: none when it has none */
const keyOf = (client: EditorClient, panel: EditorPanelDef) => client.keys.key(client.panels.actionsOf(panel.id).toggle) || undefined

/** What a panel's icon has on it: what it said while it is open, else what its definition works out */
const badgeOf = (client: EditorClient, panel: EditorPanelDef) => {
	const open = client.dock?.panel(panel.id)
	return badgeParts(open ? open.badge() : panel.badge?.(client))
}

/** What each rail says of itself behind its `?`: what it holds and what its icons do */
export const RAIL_HELP: Record<DockSide, string> = {
	left: 'The left rail: an icon for each panel on the left side of the editor (what can be put down, the brushes, the markers). A click opens a panel beside it and a second closes it; a right click pins it, floats it or puts it on another side.',
	right:
		'The right rail: an icon for each panel on the right side of the editor (what is selected, the look of the map, its settings, the game’s own panels). A click opens a panel beside it and a second closes it; a right click pins it, floats it or puts it on another side.',
	bottom:
		'The bar along the bottom: the drawers by their names (the console, the metrics), and what is known of the map under the pointer. A click opens a drawer over the scene and a second closes it.'
}

/** The `?` at the foot of a rail: what the rail is for, the same way a panel's own `?` says what the panel is for */
function RailHelp(props: { side: DockSide }) {
	const placement = { left: 'right-end', right: 'left-end', bottom: 'top-end' } as const
	return (
		<Popover
			placement={placement[props.side]}
			trigger={
				<Button
					variant='bare'
					class={cn(
						'grid place-content-center rounded-md text-faint-foreground transition-colors hover:bg-panel-raised hover:text-foreground',
						props.side === 'bottom' ? 'w-6' : 'size-8'
					)}
					tip={`What the rail on ${SIDE_NAMES[props.side]} is for`}
					aria-label={`Help: the rail on ${SIDE_NAMES[props.side]}`}
					data-rail-help={props.side}
				>
					<Icon name='help' size={props.side === 'bottom' ? 14 : 16} />
				</Button>
			}
			class='max-w-[280px]'
		>
			<Popover.Title>Panels on {SIDE_NAMES[props.side]}</Popover.Title>
			<p class='text-[13px]' data-rail-help-text>
				{RAIL_HELP[props.side]}
			</p>
		</Popover>
	)
}

/** A rail of icons down a side of the editor */
export function Rail(props: { client: EditorClient; side: 'left' | 'right' }) {
	const client = follow(props.client, 'dock', 'status', 'play', 'registries')
	const overlays = useOverlays()
	const drop = dropping(props.client, props.side)
	return (
		<nav
			class={cn(
				'flex w-11 flex-none flex-col items-center gap-1 border-border bg-panel py-2 transition-colors',
				uiScaled,
				props.side === 'left' ? 'border-r' : 'border-l',
				drop.look()
			)}
			data-rail={props.side}
			{...drop.handlers}
			aria-label={`Panels on ${SIDE_NAMES[props.side]}`}
		>
			<For each={panelsOf(client(), props.side)}>
				{(panel) => {
					const state = () => client().dock?.stateOf(panel.id) ?? 'closed'
					return (
						<Button
							variant='bare'
							class={cn('relative grid size-8 place-content-center rounded-md transition-colors hover:bg-panel-raised hover:text-foreground', {
								'bg-accent-soft text-accent': state() === 'open' || state() === 'over' || state() === 'floating',
								'text-foreground': state() === 'behind',
								'text-faint-foreground': state() === 'closed'
							})}
							data-rail-panel={panel.id}
							data-tip-key={keyOf(client(), panel)}
							data-state={state()}
							tip={`${titleOf(client(), panel)}${STATES[state()]}${badgeOf(client(), panel)?.tip ? `: ${badgeOf(client(), panel)!.tip}` : ''}. Drag it among the others to put it there, or to another side to have it open there`}
							aria-label={titleOf(client(), panel)}
							{...carrying(panel.id)}
							{...slotting(props.client, props.side, panel.id, false)}
							aria-pressed={state() !== 'closed'}
							onClick={() => props.client.dock?.toggle(panel.id)}
							onContextMenu={(event) => {
								event.preventDefault()
								overlays.openMenu({ x: event.clientX, y: event.clientY }, menuOf(props.client, panel))
							}}
						>
							<SlotLine id={panel.id} across={false} />
							<Icon name={panel.icon ?? 'panel'} size={18} />
							<Show when={badgeOf(client(), panel)}>
								{(badge) => (
									<span
										class={cn(
											'absolute -top-0.5 -right-0.5 min-w-3.5 rounded-full px-1 text-center text-[10px] leading-3.5 font-medium tabular-nums',
											badge().tone === 'danger'
												? 'bg-danger text-white'
												: badge().tone === 'warning'
													? 'bg-warning text-black'
													: 'bg-accent text-accent-foreground'
										)}
										data-panel-badge={panel.id}
									>
										{badge().text}
									</span>
								)}
							</Show>
							{/* open: a line at the edge the panel is on */}
							<Show when={state() !== 'closed'}>
								<span
									class={cn('absolute inset-y-1 w-0.5 rounded-full bg-accent', props.side === 'left' ? '-left-1.5' : '-right-1.5', {
										'opacity-40': state() === 'behind'
									})}
								/>
							</Show>
						</Button>
					)
				}}
			</For>
			<span class='flex-1' />
			<RailHelp side={props.side} />
		</nav>
	)
}

/**
 * The bar along the bottom: the panels of the bottom by their names (the drawer), and what the status bar said: the
 * cell under the pointer, what is selected, how much is on the map, how fast it is drawn and by what, its size and
 * whether it is saved
 */
export function BottomBar(props: { client: EditorClient }) {
	const client = follow(props.client, 'map', 'files', 'status', 'dock')
	const drop = dropping(props.client, 'bottom')
	const overlays = useOverlays()
	const [tick, setTick] = createSignal(0)
	// the pointer moves without the map changing: a few times a second is enough to follow it
	onMount(() => {
		const timer = setInterval(() => setTick((n) => n + 1), 150)
		onCleanup(() => clearInterval(timer))
	})
	const info = () => (tick(), client().statusInfo)
	return (
		<footer
			class={cn(
				'flex h-7 flex-none items-stretch gap-0.5 border-t border-border bg-background px-1 text-[12px] transition-colors',
				uiScaled,
				drop.look()
			)}
			data-bottom-bar
			{...drop.handlers}
		>
			<For each={panelsOf(client(), 'bottom')}>
				{(panel) => {
					const state = () => client().dock?.stateOf(panel.id) ?? 'closed'
					const badge = () => badgeOf(client(), panel)
					const wrong = () => badge()?.tone === 'danger'
					return (
						<Button
							variant='bare'
							class={cn('relative -mt-px flex items-center gap-1.5 border-t-2 px-2 transition-colors hover:text-foreground', {
								'border-accent': state() !== 'closed' && state() !== 'behind',
								'text-accent': state() !== 'closed' && state() !== 'behind' && !wrong(),
								'border-transparent': state() === 'closed' || state() === 'behind',
								'text-foreground': state() === 'behind' && !wrong(),
								'text-faint-foreground': state() === 'closed' && !wrong(),
								'text-danger': wrong()
							})}
							data-rail-panel={panel.id}
							data-tip-key={keyOf(client(), panel)}
							{...carrying(panel.id)}
							{...slotting(props.client, 'bottom', panel.id, true)}
							data-state={state()}
							tip={`${titleOf(client(), panel)}${STATES[state()]}`}
							aria-pressed={state() !== 'closed'}
							onClick={() => props.client.dock?.toggle(panel.id)}
							onContextMenu={(event) => {
								event.preventDefault()
								overlays.openMenu({ x: event.clientX, y: event.clientY }, menuOf(props.client, panel))
							}}
						>
							<SlotLine id={panel.id} across />
							<Icon name={panel.icon ?? 'panel'} size={14} />
							{titleOf(client(), panel)}
							<Show when={badge()}>
								{(shown) => (
									<span class={cn('tabular-nums', { 'text-warning': shown().tone === 'warning' })} data-panel-badge={panel.id} data-tip={shown().tip}>
										{shown().text}
									</span>
								)}
							</Show>
						</Button>
					)
				}}
			</For>
			<span class='flex-1' />
			<RailHelp side='bottom' />
			<div class='flex min-w-0 items-center gap-4 px-2 whitespace-nowrap text-faint-foreground tabular-nums *:min-w-0 *:truncate' data-status>
				<Show when={info().cell} fallback={<span>Off the map</span>}>
					{(cell) => (
						<span>
							{cell().x}, {cell().z} · height {cell().height} · level {cell().level} · {cell().tile}
							{cell().water ? ` · ${cell().water}` : ''}
						</span>
					)}
				</Show>
				<span class='flex-none'>{info().selected ? `${info().selected} selected` : 'Nothing selected'}</span>
				<span>
					{info().objects} objects · {info().doodads} doodads
				</span>
				<span data-status-drawn data-tip='Frames a second the scene is drawn at, and what draws it'>
					{info().fps} fps · {info().renderer}
				</span>
				<span class='flex min-w-20! flex-[0_1_auto] gap-1 overflow-visible!' data-map-state>
					<span class='min-w-0 truncate' data-tip={client().file ? `${client().file}.vgmap.json` : undefined}>
						{client().map.width} × {client().map.depth}
						{client().file ? ` · ${client().file}.vgmap.json` : ''} ·
					</span>
					<span class={cn('flex-none', { 'text-accent': client().unsaved })}>{client().unsaved ? 'not saved' : 'saved'}</span>
				</span>
			</div>
		</footer>
	)
}
