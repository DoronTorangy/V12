import { createEffect, createMemo, createSignal, For, on, onCleanup, onMount, Show } from 'solid-js'
import { Portal } from 'solid-js/web'
import type { EditorClient } from '#editor/editor/EditorClient'
import { type FoundEntry, panelOwns, splitPrefix } from '#editor/editor/search'
import { Dialog, Highlight } from '@v12-engine/client/kit'
import { Combobox } from '@v12-engine/client/kit'
import { useOverlayMount } from '@v12-engine/client/kit'
import { Icon } from './icons'
import { note } from './shared'
import { overLeaving } from './Lingering'

/** What a first character searches alone, said under the field while nothing is typed */
const PREFIX_NAMES: Record<string, string> = { '>': 'what the editor does', '@': 'what is on the map', '#': 'files' }

/**
 * Search everything (S49), from the field in the bar or Ctrl+K: what the editor does, its tools, what can be put
 * down, what is on the map, the files and the panels' settings, with a game's own (`client.search`). A first
 * character searches one kind alone (`>`, `@`, `#`); what was used last comes first. Opened with something typed
 * (`>`, Ctrl+Shift+P) and from a panel (`ShellState.openPalette`), the panel's own come first, and the keyboard goes
 * back to the panel before what is picked is done. On Ark's combobox, in a dialog
 */
export function CommandPalette(props: { client: EditorClient; open?: boolean }) {
	const { search, shellState } = props.client
	const [query, setQuery] = createSignal(shellState.paletteQuery)
	// as it was opened: kept while it closes, the shell's are let go of then
	const panel = shellState.palettePanel
	const from = shellState.paletteFrom
	const first = panel === undefined ? undefined : panelOwns(props.client, panel)
	const [entries, setEntries] = createSignal<FoundEntry[]>([])
	onMount(() => void search.gather(props.client, setEntries))
	// Escape closes the search: the combobox's own layer would take it first, to close no more than its list (which is the search)
	onMount(() => {
		const escape = (event: KeyboardEvent) => {
			if (event.key !== 'Escape' || props.open === false) return
			event.preventDefault()
			event.stopPropagation()
			close()
		}
		window.addEventListener('keydown', escape, true)
		onCleanup(() => window.removeEventListener('keydown', escape, true))
	})
	const found = createMemo(() => search.find(entries(), query(), first))
	/** The words typed, without a first character that searches one kind alone: what the rows light */
	const typed = () => splitPrefix(query(), search.prefixes()).text.trim()
	const valueOf = (entry: FoundEntry) => `${entry.source}:${entry.id}`
	// the line Enter runs: the first found as the words change, or the one the arrows went to. Ours to say, as the
	// combobox's own guess was made of the lines before they were found again, and missed (none after a second search)
	const [highlighted, setHighlighted] = createSignal<string | null>(null)
	createEffect(
		on(found, (now) => {
			const kept = highlighted()
			if (kept === null || !now.some((entry) => valueOf(entry) === kept)) setHighlighted(now[0] ? valueOf(now[0]) : null)
		})
	)
	const collection = createMemo(() => Combobox.createListCollection({ items: found(), itemToValue: valueOf, itemToString: (entry) => entry.label }))
	const close = () => {
		props.client.shellState.paletteOpen = false
		props.client.changes.mark('dialog')
	}
	const pick = (value: string | undefined) => {
		const entry = found().find((each) => valueOf(each) === value)
		if (!entry) return
		close()
		// once the search has let go of the keyboard: a dialog the entry opens is not taken for a press outside the search's.
		// Opened from a panel, the keyboard is the panel's again first: its keys' actions count only there
		setTimeout(() => {
			if (from?.isConnected) from.focus({ preventScroll: true })
			void search.run(entry, props.client)
		})
	}
	const prefixes = () =>
		Object.keys(search.prefixes())
			.map(
				(prefix) =>
					`${prefix} ${
						PREFIX_NAMES[prefix] ??
						search
							.sources()
							.find((source) => source.prefix === prefix)
							?.name.toLowerCase() ??
						''
					}`
			)
			.join(' · ')
	return (
		<Dialog.Root
			open={props.open ?? true}
			onRequestDismiss={overLeaving}
			// as it goes, it lets go of the keyboard where what was picked put it (a dialog it opened), and does not take it back
			trapFocus={props.open !== false}
			restoreFocus={false}
			lazyMount
			unmountOnExit
			onOpenChange={(details) => !details.open && close()}
		>
			<Portal mount={useOverlayMount()}>
				<Dialog.Backdrop />
				<Dialog.Positioner class='items-start pt-[12vh]'>
					<Dialog.Content size='lg' class='max-w-[min(640px,calc(100vw-24px))] gap-0! overflow-hidden p-0! text-[13px]' data-search-palette>
						<Dialog.Title class='sr-only'>Search everything</Dialog.Title>
						<Combobox.Root
							// a child of the dialog's grid: no wider than it, whatever the lines hold (min-width auto would be the input's own)
							class='min-w-0'
							// its list goes with the search, at once: not a layer left open under what the search ran
							open={props.open !== false}
							collection={collection()}
							inputValue={query()}
							selectionBehavior='clear'
							highlightedValue={highlighted()}
							onHighlightChange={(details) => setHighlighted(details.highlightedValue)}
							// what is found is ours to say: every word, in any of the entry's. New words, the first found
							onInputValueChange={(details) => {
								setQuery(details.inputValue)
								const first = found()[0]
								setHighlighted(first ? valueOf(first) : null)
							}}
							onValueChange={(details) => pick(details.value[0])}
							positioning={{ sameWidth: true }}
						>
							<Combobox.Control class='items-center gap-2.5 border-b border-border px-3.5'>
								<Icon name='search' size={18} class='flex-none text-accent' />
								<Combobox.Input
									class='h-[52px] w-full border-0! bg-transparent! px-0! text-[17px]'
									placeholder='Search everything'
									autofocus
									data-palette-panel={panel}
								/>
							</Combobox.Control>
							<Show when={!query()}>
								<p class={`${note} mt-0! border-b border-border px-4 py-2`}>Typed first, {prefixes()}, alone</p>
							</Show>
							<Combobox.Content class='scroll-thin static max-h-[min(380px,55vh)] w-full min-w-0 border-none bg-transparent p-1.5 shadow-none'>
								<For each={found()}>
									{(entry) => (
										<Combobox.Item item={entry} class='h-[38px] gap-3! rounded-md px-2.5! py-0! text-[15px]'>
											<Show when={entry.icon}>{(icon) => <Icon name={icon()} size={16} class='flex-none text-faint-foreground' />}</Show>
											<Combobox.ItemText class='min-w-0 flex-1 truncate'>
												<Highlight text={entry.label} query={typed()} />
											</Combobox.ItemText>
											<span class={`${note} mt-0! min-w-0 max-w-[40%] shrink truncate`}>{entry.detail ?? ''}</span>
											<span class='w-[110px] flex-none text-right text-[12px] whitespace-nowrap text-faint-foreground' data-entry-kind>
												{entry.kind}
											</span>
										</Combobox.Item>
									)}
								</For>
								<Show when={!found().length}>
									<p class={`${note} px-2 py-1`}>{query().trim() ? 'Nothing by that name' : 'Type to search'}</p>
								</Show>
							</Combobox.Content>
						</Combobox.Root>
					</Dialog.Content>
				</Dialog.Positioner>
			</Portal>
		</Dialog.Root>
	)
}
