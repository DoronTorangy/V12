import { createSignal, For, Show } from 'solid-js'
import { Portal } from 'solid-js/web'
import type { EditorClient } from '#editor/editor/EditorClient'
import { doEntry, type EditorMenu, type EditorMenuEntry, entriesOf, keysOf, labelOf } from '#editor/editor/menus'
import { Button, Kbd, Menu, TextField, useOverlayMount } from '@v12-engine/client/kit'
import { cn } from '@v12-engine/client/kit'
import { Icon } from './icons'
import { keyOf, follow, uiScaled } from './shared'

/*
 * The bar at the top of the editor (S22): its menus (File, Edit, View, Map, Play, Window, Help, and the game's), with
 * everything it does in them and its key beside it; the map's name; a field that searches everything; undo and redo;
 * and play. What each menu holds is data (`editor/menus.ts`), read as it opens.
 */

/** The lines of a menu, and the menus under them */
function Entries(props: { client: EditorClient; entries: EditorMenuEntry[] }) {
	const place = useOverlayMount()
	const { client } = props
	return (
		<For each={props.entries}>
			{(entry) => (
				<>
					<Show when={entry.separator}>
						<Menu.Separator />
					</Show>
					<Show
						when={entry.items}
						fallback={
							<Menu.Item
								value={entry.id}
								valueText={labelOf(entry, client)}
								disabled={entry.disabled?.(client)}
								data-menu-entry={entry.id}
								// once the menu has closed: a dialog it opens would take the menu's closing for a press outside it, and close
								onSelect={() => setTimeout(() => void doEntry(entry, client))}
							>
								{/* room for a tick in every line of a menu that has one: the words line up */}
								<Show when={props.entries.some((each) => each.checked)}>
									<span class='grid w-3.5 flex-none place-content-center text-accent' aria-hidden='true'>
										<Show when={entry.checked?.(client)}>
											<Icon name='check' size={14} />
										</Show>
									</span>
								</Show>
								<Show when={props.entries.some((each) => each.icon)}>
									<span class='grid w-4 flex-none place-content-center text-faint-foreground' aria-hidden='true'>
										<Show when={entry.icon}>{(icon) => <Icon name={icon()} size={14} />}</Show>
									</span>
								</Show>
								<span class='flex-1 whitespace-nowrap'>{labelOf(entry, client)}</span>
								<Show when={keysOf(entry, client)}>{(keys) => <Kbd>{keys()}</Kbd>}</Show>
							</Menu.Item>
						}
					>
						<Menu.Root lazyMount unmountOnExit positioning={{ placement: 'right-start', gutter: 2 }}>
							<Menu.TriggerItem data-menu-entry={entry.id}>
								<Show when={props.entries.some((each) => each.checked)}>
									<span class='w-3.5 flex-none' />
								</Show>
								<Show when={props.entries.some((each) => each.icon)}>
									<span class='w-4 flex-none' />
								</Show>
								<span class='flex-1 whitespace-nowrap'>{labelOf(entry, client)}</span>
								<Icon name='submenu' size={14} class='text-faint-foreground' />
							</Menu.TriggerItem>
							<Portal mount={place}>
								<Menu.Positioner>
									<Menu.Content class='max-h-[70vh] min-w-[200px] overflow-y-auto text-[14px]'>
										<Entries client={client} entries={entriesOf(entry, client)} />
									</Menu.Content>
								</Menu.Positioner>
							</Portal>
						</Menu.Root>
					</Show>
				</>
			)}
		</For>
	)
}

/** A menu of the bar: its name, and its lines under it while it is open */
function BarMenu(props: { client: EditorClient; menu: EditorMenu; open: boolean; anyOpen: boolean; onOpen: (open: boolean) => void }) {
	const place = useOverlayMount()
	return (
		<Menu.Root
			lazyMount
			unmountOnExit
			open={props.open}
			onOpenChange={(details) => props.onOpen(details.open)}
			positioning={{ placement: 'bottom-start', gutter: 2 }}
		>
			<Menu.Trigger
				class='h-7 rounded-panel px-2.5 text-[14px] leading-[normal] text-muted-foreground transition-colors hover:text-foreground data-[state=open]:bg-panel-raised data-[state=open]:text-foreground'
				data-menu={props.menu.id}
				// with one of them open, the pointer over another opens that one: as every menu bar
				onPointerEnter={() => props.anyOpen && !props.open && props.onOpen(true)}
			>
				{props.menu.label}
			</Menu.Trigger>
			<Portal mount={place}>
				<Menu.Positioner>
					<Menu.Content class='max-h-[80vh] min-w-[248px] overflow-y-auto text-[14px]'>
						{/* read as it opens: what it says is what is so now */}
						<Entries client={props.client} entries={props.client.menus.items(props.menu.id, props.client)} />
					</Menu.Content>
				</Menu.Positioner>
			</Portal>
		</Menu.Root>
	)
}

const tool =
	'grid size-[30px] flex-none place-content-center rounded-panel text-muted-foreground transition-colors hover:bg-panel-raised hover:text-foreground disabled:opacity-40 disabled:hover:bg-transparent'

const divider = 'mx-1.5 h-5 w-px flex-none bg-border'

/** The bar's buttons for the panels of each side: put away, or back */
const SIDES = [
	{ id: 'left', label: 'Left panels', tip: 'The panels at the left: put away, or back as they were' },
	{ id: 'bottom', label: 'Bottom panels', tip: 'The panels at the bottom: put away, or back as they were' },
	{ id: 'right', label: 'Right panels', tip: 'The panels at the right: put away, or back as they were' }
] as const

export function MenuBar(props: { client: EditorClient }) {
	const client = follow(props.client, 'map', 'files', 'status', 'view', 'dock', 'registries', 'play', 'dialog')
	const [open, setOpen] = createSignal<string>()
	const steps = () => client().doc.steps
	return (
		<header
			class={`@container relative z-20 flex h-11 flex-none items-center gap-2 border-b border-border bg-panel px-2 text-[13px] ${uiScaled}`}
			data-menu-bar
		>
			<div class='flex flex-1 items-center gap-0.5'>
				<Show when={props.client.shell.leave}>
					{(out) => (
						<Button
							variant='bare'
							class={tool}
							onClick={() => void props.client.mayDiscard().then((may) => may && out().run())}
							tip={out().tip ?? out().label}
							aria-label={out().label}
							data-leave
						>
							<Icon name='back' />
						</Button>
					)}
				</Show>
				<nav class='flex items-center gap-px' aria-label='Menus'>
					<For each={client().menus.list()}>
						{(menu) => (
							<BarMenu
								client={props.client}
								menu={menu}
								open={open() === menu.id}
								anyOpen={open() !== undefined}
								onOpen={(now) => setOpen(now ? menu.id : open() === menu.id ? undefined : open())}
							/>
						)}
					</For>
				</nav>
				<span class={divider} />
				<Show when={client().prefabEditing}>
					{(editing) => (
						<Button
							variant='bare'
							class='h-7 flex-none rounded-panel border border-accent-line bg-accent-soft px-2 text-[13px] text-accent hover:bg-accent-soft/80'
							data-prefab-back
							tip={`The prefab ${editing().name} is open on a stage of its own: Save writes it back, a version on. Back to ${editing().kept.map.name}`}
							onClick={() => props.client.clipboard.leavePrefab()}
						>
							‹ Back to {editing().kept.map.name}
						</Button>
					)}
				</Show>
				<TextField
					variant='bare'
					class='h-7 max-w-[140px] min-w-[60px] flex-none @5xl:max-w-[260px] rounded-panel border [field-sizing:content] border-transparent bg-transparent px-1.5 font-display text-[17px] leading-[normal] font-bold text-foreground outline-none select-text hover:border-border focus:border-accent-line'
					value={client().map.name}
					aria-label='Map name'
					data-tip='The name of the map'
					onChange={(e) => props.client.edit((editor) => editor.info.describe({ name: e.currentTarget.value }))}
				/>
				<Show when={client().unsaved}>
					<span class='size-1.5 flex-none rounded-full bg-accent' data-tip='Not saved' />
				</Show>
				<MapTabs client={props.client} />
			</div>
			<Button
				variant='bare'
				class='hidden h-[30px] w-[clamp(200px,26vw,380px)] min-w-[140px] items-center @5xl:flex gap-2 rounded-md border border-border bg-panel-deep pr-1.5 pl-2.5 text-[14px] text-faint-foreground transition-colors hover:border-border-strong'
				data-search
				tip='Search everything: what the editor does, its tools, what can be put down, what is on the map, the files, the settings. > @ # first search one kind alone'
				onClick={() => ((props.client.shellState.paletteOpen = true), props.client.changes.mark('dialog'))}
			>
				<Icon name='search' size={16} />
				<span class='flex-1 truncate text-left'>Search commands, objects, files</span>
				<Kbd>{keyOf(client(), 'palette')}</Kbd>
			</Button>
			<Button
				variant='bare'
				class={cn(tool, '@5xl:hidden')}
				tip='Search everything'
				data-tip-key={keyOf(client(), 'palette')}
				aria-label='Search'
				onClick={() => ((props.client.shellState.paletteOpen = true), props.client.changes.mark('dialog'))}
			>
				<Icon name='search' />
			</Button>
			<div class='flex flex-1 items-center justify-end gap-0.5'>
				<For each={SIDES}>
					{(side) => (
						<Button
							variant='bare'
							class={cn(tool, { 'text-accent!': client().dock?.sideOpen(side.id) })}
							onClick={() => props.client.dock?.toggleSide(side.id)}
							tip={side.tip}
							aria-label={side.label}
							aria-pressed={!!client().dock?.sideOpen(side.id)}
							data-side-toggle={side.id}
						>
							<Icon name={`side.${side.id}`} />
						</Button>
					)}
				</For>
				<Button
					variant='bare'
					class={cn(tool, { 'text-accent!': client().fullScreen })}
					onClick={() => props.client.toggleFullScreen()}
					tip={client().fullScreen ? 'Back in the page' : 'Fill the screen with the editor'}
					data-tip-key={keyOf(client(), 'full-screen')}
					aria-label={client().fullScreen ? 'Leave full screen' : 'Full screen'}
					aria-pressed={client().fullScreen}
					data-full-screen
				>
					<Icon name={client().fullScreen ? 'leave-full-screen' : 'full-screen'} />
				</Button>
				<span class={divider} />
				<Button
					variant='bare'
					class={tool}
					disabled={!client().doc.canUndo}
					onClick={() => props.client.undo()}
					tip={`Undo${steps().undo.length ? `: ${steps().undo[0]}` : ''}`}
					data-tip-key={keyOf(client(), 'undo')}
					aria-label='Undo'
				>
					<Icon name='undo' />
				</Button>
				<Button
					variant='bare'
					class={tool}
					disabled={!client().doc.canRedo}
					onClick={() => props.client.redo()}
					tip={`Redo${steps().redo.length ? `: ${steps().redo[0]}` : ''}`}
					data-tip-key={keyOf(client(), 'redo')}
					aria-label='Redo'
				>
					<Icon name='redo' />
				</Button>
				<Button
					variant='bare'
					class={cn(tool, { 'text-accent': client().unsaved })}
					onClick={() => void props.client.save()}
					tip={
						props.client.project.has()
							? `Write the map to its file in ${props.client.project.folder(props.client.game)}/maps`
							: 'Keep the map in this browser'
					}
					data-tip-key={keyOf(client(), 'save')}
					aria-label='Save'
				>
					<Icon name='save' />
				</Button>
				<span class={divider} />
				<Show when={props.client.shell.playHere}>
					{/* play here, pause, a tick at a time, stop: as Unity's */}
					<div class='mr-1.5 flex items-center gap-0.5' data-play-controls={client().playState}>
						<Button
							variant='bare'
							class={cn(
								'flex h-[30px] items-center gap-1.5 rounded-md border px-2.5 text-[13px] whitespace-nowrap text-foreground transition-colors hover:border-accent-line hover:bg-accent-soft',
								client().playState === 'stopped' ? 'border-border-strong' : 'border-accent-line bg-accent-soft'
							)}
							onClick={() => props.client.plays.playOrStop()}
							tip={
								client().playState === 'stopped'
									? 'Play the map here, as it is, without saving it, from where the view is: Stop comes back to the editor as it was. As whom, and with the fog or without, is in the Play menu'
									: 'Stop: back to the map, as it was'
							}
							data-tip-key={keyOf(client(), 'play-here')}
							data-play-here
							aria-label={client().playState === 'stopped' ? 'Play here' : 'Stop'}
						>
							<Icon name={client().playState === 'stopped' ? 'play-here' : 'stop'} size={16} />
							<span class='hidden @6xl:inline'>{client().playState === 'stopped' ? 'Play here' : 'Stop'}</span>
						</Button>
						<Show when={client().playState === 'running' || client().playState === 'paused'}>
							<Button
								variant='bare'
								class={cn(tool, { 'bg-accent-soft text-accent': client().playState === 'paused' })}
								onClick={() => props.client.plays.pausePlay()}
								tip={client().playState === 'paused' ? 'Go on' : 'Pause'}
								data-tip-key={keyOf(client(), 'pause-play')}
								aria-label='Pause'
								aria-pressed={client().playState === 'paused'}
								data-pause-play
							>
								<Icon name='pause' />
							</Button>
							<Button
								variant='bare'
								class={tool}
								onClick={() => props.client.plays.stepPlay()}
								tip='A tick on, paused'
								data-tip-key={keyOf(client(), 'step-play')}
								aria-label='Step'
								data-step-play
							>
								<Icon name='step' />
							</Button>
							<Button
								variant='bare'
								class={cn(tool, { 'bg-accent-soft text-accent': props.client.shellState.tuningOpen })}
								onClick={() => ((props.client.shellState.tuningOpen = !props.client.shellState.tuningOpen), props.client.changes.mark('dialog'))}
								tip="The game's numbers to tune while it runs, and a scenario saved for tests"
								aria-label='Tuning'
								aria-pressed={props.client.shellState.tuningOpen}
								data-tuning-toggle
							>
								<Icon name='inspector' />
							</Button>
						</Show>
					</div>
				</Show>
				<Show when={props.client.canPlay}>
					<Button
						variant='bare'
						class='flex h-[30px] items-center gap-1 rounded-md bg-accent pr-3.5 pl-2.5 text-[14px] font-bold text-accent-foreground transition-[filter,scale] hover:brightness-110 active:scale-[.97]'
						onClick={() => void props.client.plays.play()}
						tip='Save the map and start a game on it'
						data-play
					>
						<Icon name='play' size={16} />
						Play
					</Button>
				</Show>
			</div>
			<Show when={client().status}>
				<p
					class='pointer-events-none absolute top-full left-1/2 z-10 mt-12 -translate-x-1/2 rounded-md border border-border bg-panel px-3 py-1 whitespace-nowrap text-foreground shadow-raised'
					data-status-line
				>
					{client().status}
				</p>
			</Show>
		</header>
	)
}

/**
 * The maps pinned as tabs (`editor.tabs`): a click opens one as it was left, its pin lets go of it; and a pin for the
 * open map where it is not pinned yet
 */
function MapTabs(props: { client: EditorClient }) {
	const client = follow(props.client, 'map', 'files')
	const tabs = () => client().tabs.list
	return (
		<div class='flex min-w-0 items-center gap-0.5 overflow-x-auto' data-map-tabs>
			<Show when={!client().tabs.keepsOpen && !client().prefabEditing}>
				<Button
					variant='bare'
					class={tool}
					tip='Pin this map as a tab: another opened keeps it as it is, to come back to'
					aria-label='Pin this map as a tab'
					onClick={() => props.client.tabs.pin()}
					data-pin-map
				>
					<Icon name='pin' size={15} />
				</Button>
			</Show>
			<For each={tabs()}>
				{(tab, index) => (
					<span
						class={cn(
							'flex h-7 flex-none items-center rounded-panel border text-[13px]',
							tab.open ? 'border-accent-line bg-accent-soft text-accent' : 'border-border text-muted-foreground'
						)}
						data-map-tab={index()}
					>
						<Button
							variant='bare'
							class='h-full max-w-[160px] truncate px-2 hover:text-foreground'
							tip={tab.open ? `${tab.name}: open` : `Open ${tab.name} as it was left`}
							onClick={() => void props.client.said(props.client.tabs.switchTo(index()))}
						>
							{tab.name}
							{tab.unsaved ? ' •' : ''}
						</Button>
						<Button
							variant='bare'
							class='grid h-full w-6 place-items-center text-faint-foreground hover:text-foreground'
							tip={tab.open ? 'Unpin: the map stays open' : `Unpin: ${tab.name} is let go of, changes and all`}
							aria-label={`Unpin ${tab.name}`}
							// changes of a map not open are not saved anywhere else: asked first
							onClick={() =>
								void (tab.unsaved && !tab.open ? props.client.shell.confirmDiscard() : Promise.resolve(true)).then(
									(may) => may && props.client.tabs.unpin(index())
								)
							}
						>
							<Icon name='unpin' size={13} />
						</Button>
					</span>
				)}
			</For>
		</div>
	)
}
