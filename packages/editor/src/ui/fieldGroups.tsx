import { createContext, createEffect, createSignal, For, type JSX, onCleanup, Show, useContext } from 'solid-js'
import type { PanelFilter } from '#editor/editor/panels'
import { Button, cn, filterBy, matchWords, wordsOf as wordsTyped } from '@v12-engine/client/kit'
import { Icon } from './icons'
import { iconButton } from './shared'

/*
 * The Inspector's fields laid out and found (and any panel's, a game's among them): fields of a kind side by side, two
 * a line (`FieldGroup`: X and Y, width and height), the consecutive fields of a list that say one `group` laid out so
 * (`GroupedFields`: a lane's, a game's map fields, its kinds'); and the words typed in a panel's search showing only the
 * fields they are in (`FieldFilter`, `filterFields`). A row is found by what it says: the editor's rows (the `row` and
 * `sliderRow` of `./shared`, the rows of `./rows`), and any element of a game's marked `data-field` (its words, and
 * the value of the attribute, are searched) or `data-row`; and a button not in a row, by what it says
 */

/**
 * What marks a row the search goes by
 *
 * @beta
 */
export const FIELD_ROWS = '.field-row, [data-field], [data-row]'
/**
 * What holds rows, shown while any of them is: a group, a fold, a part of the Inspector
 *
 * @beta
 */
export const FIELD_HOLDERS = '[data-field-group], [data-fold], [data-field-section]'
/** What the search hides is marked so: hidden by the holder's stylesheet (`FieldFilter`) */
const HIDDEN = 'data-filtered-out'

/**
 * Fields of a kind side by side, two a line, under a name of theirs when given: the rows in it drawn narrower (their
 * names shorter, their numbers as wide as there is room), whatever row they are. Where it is narrower than two need
 * (17rem: a narrow Inspector), a line each, as rows are anywhere: a container query, of its own width
 *
 * @beta
 */
export function FieldGroup(props: { label?: string; hint?: string; children: JSX.Element }) {
	return (
		// a container of its own (`fields`): two a line where it is wide enough for two, a line each where it is not (a
		// narrow Inspector), the rows then as they are anywhere
		<div class='@container/fields mb-0.5' data-field-group={props.label ?? ''} data-tip={props.hint}>
			<Show when={props.label}>
				<div class='mb-1 text-[11px] font-semibold tracking-[0.06em] text-faint-foreground uppercase'>{props.label}</div>
			</Show>
			<div class='grid grid-cols-1 gap-x-3 @min-[17rem]/fields:grid-cols-2'>{props.children}</div>
		</div>
	)
}

/**
 * The consecutive fields of a list that say one group, as a group's run, the rest each alone: in the order of the list
 *
 * @beta
 */
export function groupRuns<Field>(fields: readonly Field[], groupOf: (field: Field) => string | undefined): { group?: string; fields: Field[] }[] {
	const runs: { group?: string; fields: Field[] }[] = []
	for (const field of fields) {
		const group = groupOf(field)
		const last = runs[runs.length - 1]
		if (group && last?.group === group) last.fields.push(field)
		else runs.push(group ? { group, fields: [field] } : { fields: [field] })
	}
	return runs
}

/**
 * A list of fields drawn each by `children`, those of a group (`group` of each, consecutive) side by side under its
 * name (`FieldGroup`); one alone in its group is drawn as the others. What a lane's fields, a game's map fields and its
 * kinds' are drawn by, and a panel of a game's may be
 *
 * @beta
 */
export function GroupedFields<Field>(props: {
	fields: readonly Field[]
	group: (field: Field) => string | undefined
	children: (field: Field) => JSX.Element
	/** The group's name over it: the group's own words when left out; none with `false` */
	label?: (group: string) => string | false
}) {
	return (
		<For each={groupRuns(props.fields, props.group)}>
			{(run) => (
				<Show when={run.group && run.fields.length > 1} fallback={<For each={run.fields}>{(field) => props.children(field)}</For>}>
					<FieldGroup label={(props.label ? props.label(run.group!) : run.group) || undefined}>
						<For each={run.fields}>{(field) => props.children(field)}</For>
					</FieldGroup>
				</Show>
			)}
		</For>
	)
}

/** Whether a button is the bar a fold opens by (`Collapsible.Trigger`): not a row of its own to the search */
const isFoldBar = (button: Element) => button.getAttribute('data-scope') === 'collapsible' && button.getAttribute('data-part') === 'trigger'

/** The words a row is found by: what it says (not what is typed in its fields), its `data-field`, its fields' names */
function wordsOf(row: Element): string {
	const named = [...row.querySelectorAll('[aria-label]')].map((each) => each.getAttribute('aria-label')).join(' ')
	return `${row.textContent ?? ''} ${row.getAttribute('data-field') ?? ''} ${row.getAttribute('aria-label') ?? ''} ${named}`.toLowerCase()
}

/**
 * Shows only the rows under `root` the words typed are all in (`FIELD_ROWS`), and what holds them (`FIELD_HOLDERS`):
 * the others are marked hidden (`data-filtered-out`). A group or a fold whose own name has them shows all of it.
 * When no row has the words as typed, the rows that nearly have them (a typo: `brigtness` shows Brightness; the
 * kit's search). Nothing typed shows everything again. Gives back how many rows show
 *
 * @beta
 */
export function filterFields(root: Element, query: string): number {
	const words = wordsTyped(query)
	for (const hidden of root.querySelectorAll(`[${HIDDEN}]`)) hidden.removeAttribute(HIDDEN)
	// a row, and a button of a part not in a row (an action of the selection's: found by what it says too)
	// (not a fold's bar: shown with the fold, which shows while any row of it does)
	const rows = [
		...root.querySelectorAll(FIELD_ROWS),
		...[...root.querySelectorAll('button')].filter((button) => !button.closest(FIELD_ROWS) && !isFoldBar(button))
	]
	if (!words.length) return rows.length
	const nameOf = (holder: Element) =>
		holder.getAttribute('data-field-group') || holder.getAttribute('data-fold') || holder.getAttribute('data-field-section') || ''
	const holders = [...root.querySelectorAll(FIELD_HOLDERS)]
	// as typed; or, where nothing is, nearly
	const texts = new Map<Element, string>([
		...rows.map((row) => [row, wordsOf(row)] as const),
		...holders.map((holder) => [holder, nameOf(holder)] as const)
	])
	let has = (element: Element) => matchWords(words, texts.get(element) ?? '')
	if (![...texts.keys()].some(has)) {
		const nearly = new Set(filterBy([...texts.keys()], query, (element) => texts.get(element) ?? ''))
		has = (element) => nearly.has(element)
	}
	// a holder whose name has the words: every row of it
	const named = holders.filter(has)
	const shown = new Set<Element>()
	// the rows inside rows (a ref's fields) first: a row shows where it has the words, or a row in it does
	for (const row of rows.reverse()) {
		const inside = [...row.querySelectorAll(FIELD_ROWS)].some((each) => shown.has(each))
		if (inside || has(row) || named.some((holder) => holder.contains(row))) shown.add(row)
	}
	let count = 0
	for (const row of rows) {
		if (shown.has(row)) count++
		else row.setAttribute(HIDDEN, '')
	}
	for (const holder of root.querySelectorAll(FIELD_HOLDERS)) {
		const inside = rows.filter((row) => holder.contains(row))
		if (inside.length && !inside.some((row) => shown.has(row))) holder.setAttribute(HIDDEN, '')
	}
	return count
}

/**
 * The words a panel's fields are searched by now, for what draws them: a fold opens while there are words (what is
 * folded is not drawn, and could not be found)
 *
 * @beta
 */
export const FieldFilterContext = createContext<() => string>(() => '')

/**
 * The words its fields are searched by, where a `FieldFilter` holds it: none elsewhere
 *
 * @beta
 */
export const useFieldFilter = () => useContext(FieldFilterContext)

/**
 * Holds fields the words typed find (`filterFields`): searched again as the words change and as what it holds is drawn
 * anew (a selection changed, a fold opened), the rows they are not in hidden. Says how many there are, and none
 *
 * @beta
 */
export function FieldFilter(props: { query: () => string; children: JSX.Element; class?: string }) {
	let root!: HTMLDivElement
	const shown = () => props.query().trim()
	let found = -1
	let none: HTMLParagraphElement | undefined
	const run = () => {
		found = filterFields(root, shown())
		if (none) none.hidden = !shown() || found > 0
	}
	createEffect(() => {
		shown()
		run()
		if (!shown()) return
		// what is drawn anew while there are words: searched again, at the next frame (a selection redraws many rows)
		let asked = 0
		const observer = new MutationObserver(() => {
			if (!asked) asked = requestAnimationFrame(() => ((asked = 0), run()))
		})
		observer.observe(root, { childList: true, subtree: true })
		onCleanup(() => {
			observer.disconnect()
			cancelAnimationFrame(asked)
		})
	})
	return (
		<FieldFilterContext.Provider value={shown}>
			<div ref={root} class={`[&_[data-filtered-out]]:hidden! ${props.class ?? ''}`} data-field-filter>
				<p ref={none} hidden class='px-3 py-2 text-[13px] text-muted-foreground' data-field-filter-none>
					No field has “{shown()}”
				</p>
				{props.children}
			</div>
		</FieldFilterContext.Provider>
	)
}

/**
 * A panel's fields with a search over them (`FieldFilter`): a button that opens the panel's own field to type in
 * (`panel.filter()`), and Ctrl+F (⌘F) or `/` while the keyboard is in the panel; Escape in the field empties it and
 * shuts it. What the Inspector is drawn in, and a panel of a game's may be
 *
 * @beta
 */
export function SearchedFields(props: { filter: PanelFilter; children: JSX.Element; placeholder?: string; actions?: JSX.Element }) {
	const [open, setOpen] = createSignal(false)
	let bar!: HTMLDivElement
	const shown = () => open() || !!props.filter().trim()
	const focus = () => queueMicrotask(() => bar.querySelector<HTMLInputElement>('input')?.focus())
	const openField = () => {
		setOpen(true)
		focus()
	}
	const shut = () => {
		props.filter.clear()
		setOpen(false)
	}
	const onKeyDown = (event: KeyboardEvent) => {
		const typing = (event.target as HTMLElement).closest('input, textarea, [contenteditable]')
		if (((event.ctrlKey || event.metaKey) && event.key === 'f') || (event.key === '/' && !typing)) {
			event.preventDefault()
			openField()
		} else if (event.key === 'Escape' && shown() && bar.contains(event.target as Node)) {
			event.preventDefault()
			shut()
		}
	}
	return (
		<div class='flex h-full min-h-0 flex-col' onKeyDown={onKeyDown} data-searched-fields>
			<div ref={bar} class='flex flex-none items-center gap-1 px-2 pt-1'>
				<Show when={shown()}>
					<div class='min-w-0 flex-1'>
						<props.filter.Field />
					</div>
				</Show>
				<Button
					variant='bare'
					class={cn(iconButton, 'ml-auto', { 'text-accent': shown() })}
					aria-label={shown() ? 'Stop searching the fields' : 'Search the fields'}
					aria-pressed={shown()}
					tip={shown() ? 'Show every field again (Escape)' : 'Find a field by its name (Ctrl+F, or /)'}
					onClick={() => (shown() ? shut() : openField())}
					data-search-fields
				>
					<Icon name={shown() ? 'close' : 'search'} size={14} />
				</Button>
				{props.actions}
			</div>
			<FieldFilter query={props.filter} class='relative min-h-0 flex-1 [&>*]:h-full'>
				{props.children}
			</FieldFilter>
		</div>
	)
}
