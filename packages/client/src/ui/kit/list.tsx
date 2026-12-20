import { Listbox as ArkListbox } from '@ark-ui/solid/listbox'
import { createListCollection } from '@ark-ui/solid/collection'
import { createEffect, createMemo, createSignal, type JSX, on, onCleanup, onMount, Show } from 'solid-js'
import { Key } from '@solid-primitives/keyed'
import { cn } from './cn'
import { SearchField } from './components'
import { Highlight } from './highlight'
import type { MenuItem } from './overlays'
import { useOverlays } from './place'
import { createReorder, reorderLine } from './reorder'
import { filterBy, rankBy } from './search'
import { createWindow } from './window'
import { WindowMore } from './windowMore'

/*
 * The list kit (master plan FC2): one list for every panel that lists things. Ark's listbox under it (the arrows,
 * Home and End, a letter typed goes to what begins with it, Shift and Ctrl for many when asked), a search field on
 * top when asked (every word typed somewhere in what a thing says of itself, or nearly; or ranked), the letters found
 * marked in each row (`Highlight`), a page of rows at a time
 * for a list of thousands (`createWindow`), Enter opens, Delete deletes, F2 renames (each through a prop), rows
 * dragged to reorder (or Alt with the arrows) when `onReorder` is given, a right-click menu, an empty state, a count.
 */

/**
 * What a list panel is given of each item: its id, what it says (searched, typed to), and how it is drawn
 *
 * @beta
 */
export interface ListPanelProps<T> {
	/** The things to list, in their order */
	items: readonly T[]
	/** A thing's id, unique among the items: what `value` and `onValue` go by */
	id: (item: T) => string
	/** What the item says of itself: its label, and words it is found by (searched, and the letters typed go to it) */
	label: (item: T) => string
	/** More words a thing is found by, beyond its label */
	words?: (item: T) => string
	/** How a row is drawn, given the words typed (for a `Highlight` of its own): its label with the letters found marked, when left out */
	render?: (item: T, query: string) => JSX.Element
	/** The ids picked: one, many with Ctrl and Shift (`extended`), or many by clicks (`multiple`); `single` when left out */
	value?: readonly string[]
	/** Told the ids picked and their items whenever the picking changes */
	onValue?: (ids: string[], items: T[]) => void
	/** How rows are picked: one, many with Ctrl and Shift (`extended`), or many by clicks (`multiple`) */
	selectionMode?: 'single' | 'multiple' | 'extended'
	/**
	 * A search field on top: every word typed somewhere in the label and words (a typo's nearest when nothing has them);
	 * `'rank'` puts what starts with them first, and a typo's nearest last
	 */
	search?: boolean | 'rank'
	/** What the search field says while empty */
	placeholder?: string
	/** What is typed, said from outside */
	query?: string
	/** Told what is typed in the search field as it changes */
	onQuery?: (query: string) => void
	/** How many rows are drawn at first, and more as the end comes into view: 200 when left out */
	page?: number
	/** Enter, or a double click */
	onOpen?: (item: T) => void
	/** Delete or Backspace */
	onDelete?: (items: T[]) => void
	/** F2 */
	onRename?: (item: T) => void
	/** Rows dragged to another place (or moved with Alt and the arrows): the item, and where it goes among the items as given */
	onReorder?: (from: number, to: number) => void
	/** A right click on a row: its menu */
	menu?: (item: T) => MenuItem[]
	/** What is said with nothing to list, or nothing found */
	empty?: JSX.Element
	/** Whether the count is shown beside the field: yes when there is a field */
	count?: boolean
	/** CSS classes added to the whole list */
	class?: string
	/** For the rows: their height, their words */
	rowClass?: string
	/** The list's name for a screen reader */
	'aria-label'?: string
	/** A `data-list` attribute on the list's element, which tests and styles find it by */
	'data-list'?: string
}

/**
 * A list for a panel: searched, walked with the keys, a page at a time, picked one or many, opened, deleted,
 * renamed, reordered, with a menu. See `ListPanelProps`
 *
 * @beta
 */
export function ListPanel<T>(props: ListPanelProps<T>) {
	const overlays = useOverlays()
	const [ownQuery, setOwnQuery] = createSignal('')
	const query = () => props.query ?? ownQuery()
	const setQuery = (value: string) => {
		setOwnQuery(value)
		props.onQuery?.(value)
	}
	const textOf = (item: T) => `${props.label(item)} ${props.words?.(item) ?? ''}`
	/** The items the words typed find, in the order given or ranked */
	const found = createMemo((): readonly T[] => {
		const typed = query().trim()
		if (!typed) return props.items
		return props.search === 'rank'
			? rankBy(props.items, typed, (item) => ({ label: props.label(item), all: textOf(item) }))
			: filterBy(props.items, typed, textOf)
	})
	const window = createWindow(found, { page: props.page })
	const byId = createMemo(() => new Map(props.items.map((item) => [props.id(item), item])))
	const collection = createMemo(() =>
		createListCollection<T>({ items: [...found()], itemToValue: (item) => props.id(item), itemToString: (item) => props.label(item) })
	)
	const [highlighted, setHighlighted] = createSignal<string | null>(null)
	// what is highlighted deep in the list is drawn: a page up to it
	createEffect(
		on(highlighted, (id) => {
			if (!id) return
			const index = found().findIndex((item) => props.id(item) === id)
			if (index >= 0) window.upTo(index)
		})
	)
	const itemsOf = (ids: readonly string[]) => ids.map((id) => byId().get(id)).filter((item): item is T => item !== undefined)
	const picked = () => itemsOf(props.value ?? [])
	const current = (): T | undefined => (highlighted() ? byId().get(highlighted()!) : undefined) ?? picked()[0]
	const indexOf = (item: T) => props.items.indexOf(item)
	const onKey = (event: KeyboardEvent) => {
		if ((event.target as HTMLElement).closest('input, textarea')) return
		const item = current()
		if (event.key === 'Enter' && item && props.onOpen) {
			event.preventDefault()
			props.onOpen(item)
		} else if ((event.key === 'Delete' || event.key === 'Backspace') && props.onDelete) {
			const items = picked().length ? picked() : item ? [item] : []
			if (!items.length) return
			event.preventDefault()
			props.onDelete(items)
		} else if (event.key === 'F2' && item && props.onRename) {
			event.preventDefault()
			props.onRename(item)
		} else if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown') && item && props.onReorder) {
			// moved a place up or down among the items as given (heard before the listbox's own, see `onMount`)
			if (event.defaultPrevented) return
			event.preventDefault()
			const from = indexOf(item)
			const to = event.key === 'ArrowUp' ? from - 1 : from + 1
			if (from >= 0 && to >= 0 && to < props.items.length) props.onReorder(from, to)
		}
	}
	// rows dragged to another place (`createReorder`, which any rows can use)
	const reorder = createReorder({ onReorder: (from, to) => props.onReorder?.(from, to), enabled: () => !!props.onReorder })
	// the keys heard before the listbox's own: Alt with an arrow moves the row, not the highlight
	let root: HTMLDivElement | undefined
	onMount(() => {
		const heard = (event: KeyboardEvent) => {
			if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown') && props.onReorder) {
				onKey(event)
				event.stopPropagation()
			}
		}
		root?.addEventListener('keydown', heard, true)
		onCleanup(() => root?.removeEventListener('keydown', heard, true))
	})
	return (
		<div ref={root} class={cn('flex min-h-0 flex-col', props.class)} data-list={props['data-list'] ?? ''}>
			<Show when={props.search}>
				<div class='flex flex-none items-center gap-2 pb-1.5'>
					<SearchField
						class='min-w-0 flex-1'
						size='sm'
						placeholder={props.placeholder ?? 'Search'}
						value={query()}
						onValue={setQuery}
						data-list-search
					/>
					<Show when={props.count ?? true}>
						<span class='text-[12px] text-faint-foreground tabular-nums' data-list-count>
							{query().trim() ? `${found().length} of ${props.items.length}` : props.items.length}
						</span>
					</Show>
				</div>
			</Show>
			<ArkListbox.Root
				collection={collection()}
				value={[...(props.value ?? [])]}
				onValueChange={(details) => props.onValue?.(details.value, itemsOf(details.value))}
				selectionMode={props.selectionMode ?? 'single'}
				highlightedValue={highlighted()}
				onHighlightChange={(details) => setHighlighted(details.highlightedValue)}
				typeahead
				loopFocus={false}
				class='flex min-h-0 flex-1 flex-col'
				onKeyDown={onKey}
			>
				<ArkListbox.Content
					class='scroll-thin min-h-0 flex-1 overflow-y-auto outline-none focus-visible:outline-accent'
					aria-label={props['aria-label']}
				>
					<Key each={window.shown()} by={(item) => props.id(item)}>
						{(item) => (
							<ArkListbox.Item
								item={item()}
								class={cn(
									'flex w-full cursor-default items-center gap-2 rounded-[3px] px-2 py-1 text-start text-[13px] outline-none select-none hover:bg-panel-raised data-[highlighted]:bg-panel-raised data-[selected]:text-accent data-[disabled]:opacity-40',
									reorderLine(reorder.lineAt(indexOf(item()))),
									props.rowClass
								)}
								data-list-row={props.id(item())}
								{...reorder.row(indexOf(item()))}
								onDblClick={() => props.onOpen?.(item())}
								onContextMenu={(event) => {
									if (!props.menu) return
									event.preventDefault()
									overlays.openMenu({ x: event.clientX, y: event.clientY }, props.menu(item()))
								}}
							>
								<ArkListbox.ItemText class='min-w-0 flex-1 truncate'>
									{props.render ? props.render(item(), query().trim()) : <Highlight text={props.label(item())} query={query().trim()} />}
								</ArkListbox.ItemText>
							</ArkListbox.Item>
						)}
					</Key>
					<i ref={window.sentinel} class='block h-px' />
					<WindowMore window={window} data-list-more />
					<Show when={!found().length}>
						<p class='px-2 py-1.5 text-[12px] text-faint-foreground' data-list-empty>
							{props.empty ?? (query().trim() ? 'Nothing by those words' : 'Nothing here')}
						</p>
					</Show>
				</ArkListbox.Content>
			</ArkListbox.Root>
		</div>
	)
}
