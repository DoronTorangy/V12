import { createContext, createSignal, For, type JSX, onCleanup, onMount, Show, useContext } from 'solid-js'
import { fieldOptions, type MapCamp, MAP_CREEPS, type MapFieldDef, MAP_NEUTRAL, type MapObject, type MapRegion } from '@v12-engine/engine'
import type { PanelClient } from '#editor/editor/panels'
import type { FoldAnchors } from '#editor/editor/shell'
import { type Named, REGION_COLORS } from '#editor/editor/MapEditor'
import { idOf } from '#editor/editor/map/collections'
import { button, chosen as chosenClass } from '#editor/ui/looks'
import { row, rowName, rowFieldInGroup, input, hex, hexa, unhex, unhexa, note, chip, css, h3, foldBar, foldPart, sliderRow } from './shared'
import { GroupedFields, useFieldFilter } from './fieldGroups'
import { Button, cn, Label, TextField } from '@v12-engine/client/kit'
import { Collapsible } from '@v12-engine/client/kit'
import { createReorder, reorderLine } from '@v12-engine/client/kit'
import { Icon } from './icons'
import { assetDrop } from './assetDrop'
import { outlineDrop } from './outlineDrop'
import type { AssetKind } from '@v12-engine/client'
import { Key } from '@solid-primitives/keyed'
import { Checkbox, ColorField, NumberField, Select, Slider } from '@v12-engine/client/kit'

/**
 * Fields of the game's own, on one thing: the map, or a player. Each change goes through `onChange`
 *
 * @beta
 */
export function DataFields(props: {
	client: PanelClient
	fields: MapFieldDef[]
	data: Record<string, unknown> | undefined
	onChange: (id: string, value: unknown) => void
	/** A field kept takes a dot that takes it back to its default (EQ6): nothing kept */
	reset?: (id: string) => void
}) {
	const { registry } = props.client
	const players = () => [
		{ value: String(MAP_NEUTRAL), label: 'Neutral' },
		...props.client.map.players.map((player) => ({ value: String(player.id), label: player.name })),
		{ value: String(MAP_CREEPS), label: 'Creeps' }
	]
	const units = () => registry.units.all().map((def) => ({ value: def.id, label: def.name }))
	return (
		<GroupedFields fields={props.fields} group={(each) => each.group}>
			{(each) => {
				const field = () => each
				const value = () => props.data?.[field().id] ?? field().default
				const set = (to: unknown) => props.onChange(field().id, to)
				const placeholder = () => (field().default === undefined ? 'none' : String(field().default))
				const reset = () => (props.reset && props.data?.[field().id] !== undefined ? () => props.reset!(field().id) : undefined)
				switch (field().kind) {
					case 'number':
						return (
							<NumberRow
								label={field().name}
								hint={field().hint}
								value={value()}
								placeholder={placeholder()}
								min={field().min}
								max={field().max}
								step={field().step}
								onChange={set}
								reset={reset()}
							/>
						)
					case 'text':
						return <TextRow label={field().name} hint={field().hint} value={value()} placeholder={placeholder()} onChange={set} reset={reset()} />
					case 'toggle':
						return <ToggleRow label={field().name} hint={field().hint} value={value() ?? false} onChange={set} reset={reset()} />
					case 'choice':
						return (
							<ChoiceRow
								label={field().name}
								hint={field().hint}
								value={value()}
								options={fieldOptions(registry, field())}
								onChange={set}
								reset={reset()}
							/>
						)
					case 'unit':
						return <ChoiceRow label={field().name} hint={field().hint} value={value()} options={units()} onChange={set} reset={reset()} />
					case 'player':
						return (
							<ChoiceRow
								label={field().name}
								hint={field().hint}
								value={value() === undefined ? value() : String(value())}
								options={players()}
								onChange={(player) => set(Number(player))}
								reset={reset()}
							/>
						)
					default:
						return <KindRow client={props.client} field={field()} value={value()} onChange={set} />
				}
			}}
		</GroupedFields>
	)
}

/** The folds drawn, where the editor's page keeps them for the shell to show one (`EditorShell.revealFold`) @beta */
export const FoldsContext = createContext<FoldAnchors>()

/**
 * Where folds are remembered, by their titles: what the user opened or folded stays so the next time the panel is drawn,
 * in a later session too (kept in this browser per game, `editor-folds:<game>`). Nothing remembered where the page gives none
 *
 * @beta
 */
export interface FoldMemory {
	/** Whether the fold of that title was left open (`true`) or folded (`false`); nothing for one never touched */
	get(title: string): boolean | undefined
	/** Remembers whether the fold of that title is open */
	set(title: string, open: boolean): void
}

/** The folds' memory, where the page keeps one (the dock gives each panel the editor's) @beta */
export const FoldMemoryContext = createContext<FoldMemory>()

/**
 * What a fold needs to be shown by its title: whether it is open (`open`, `onOpenChange`) and its element (`ref`), on the
 * folds the page keeps while it is drawn. For a `Collapsible.Root` with `data-fold` of the title. Open or folded as it
 * was left (`FoldMemory`), `defaultOpen` for one never touched
 *
 * @beta
 */
export function createFold(title: string, defaultOpen = false) {
	const anchors = useContext(FoldsContext)
	const memory = useContext(FoldMemoryContext)
	const [open, setOpen] = createSignal(memory?.get(title) ?? defaultOpen)
	let element: HTMLElement | undefined
	onMount(() => {
		if (anchors && element) onCleanup(anchors.add(title, { element, open: () => setOpen(true) }))
	})
	return {
		open,
		ref: (made: HTMLElement) => (element = made),
		onOpenChange: (details: { open: boolean }) => {
			setOpen(details.open)
			memory?.set(title, details.open)
		}
	}
}

/**
 * A part of the look of the map, folded away until wanted: made as it is opened, gone as it is folded. `icon` by its name, before its title
 *
 * @beta
 */
export function Fold(props: { title: string; icon?: string; children: JSX.Element }) {
	// (found by its title: the search opens a panel at it, `EditorClient.showSetting`)
	const fold = createFold(props.title)
	// open while the panel's fields are searched: what is folded is not drawn, and could not be found
	const searched = useFieldFilter()
	return (
		<Collapsible.Root
			lazyMount
			unmountOnExit
			data-fold={props.title}
			class={foldPart}
			ref={fold.ref}
			open={fold.open() || !!searched()}
			onOpenChange={fold.onOpenChange}
		>
			<Collapsible.Trigger class={foldBar}>
				<Show when={props.icon}>{(icon) => <Icon name={icon()} size={16} class='flex-none text-faint-foreground' />}</Show>
				<span class='flex-1 text-left'>{props.title}</span>
				<Collapsible.Indicator class='text-faint-foreground!'>
					<Icon name='submenu' size={16} />
				</Collapsible.Indicator>
			</Collapsible.Trigger>
			<Collapsible.Content>
				<div class='grid gap-[5px] px-3 pt-0.5 pb-3'>{props.children}</div>
			</Collapsible.Content>
		</Collapsible.Root>
	)
}

/**
 * What a `ColourRow` is given, whether or not it says how much of the colour is seen
 *
 * @beta
 */
export interface ColourRowProps {
	/** What it is called, beside it */
	label: string
	/** What it is, in a tooltip */
	hint?: string
	/** The colour, 0..1 each: `[r, g, b]`, or `[r, g, b, a]` where it says how much of it is seen (`alpha`) */
	value: readonly number[]
	/** With a field beside it to type it in, as `#rrggbb` (`#rrggbbaa` with `alpha`). No when left out */
	typed?: boolean
}

/**
 * A colour of the look of the map; with `alpha`, how much of it is seen too (an alpha slider in what opens): told as
 * `[r, g, b]` where it is whole, as a colour written before alpha was, else `[r, g, b, a]`
 *
 * @beta
 */
export function ColourRow<C extends readonly number[] = [number, number, number]>(
	props: ColourRowProps & {
		/** With how much of it is seen: told `[r, g, b, a]` where it is not whole (so `C` takes four) */
		alpha?: boolean
		onChange: (color: C) => void
	}
): JSX.Element {
	return (
		<Label
			class={row}
			data-tip={props.hint ?? (props.alpha ? 'Picked, or typed as #rrggbbaa: the last two how much of it is seen' : 'Picked, or typed as #rrggbb')}
			data-colour-alpha={props.alpha ? '' : undefined}
		>
			<span class={`${rowName} flex-1`}>{props.label}</span>
			<ColorField
				value={props.alpha ? hexa(props.value) : hex(props.value)}
				typed={props.typed}
				alpha={props.alpha}
				onCommit={(value) => props.onChange((props.alpha ? unhexa(value) : unhex(value)) as readonly number[] as C)}
			/>
		</Label>
	)
}

/**
 * A number of the look of the map, on a slider
 *
 * @beta
 */
export function SliderRow(props: {
	label: string
	title?: string
	value: number
	min: number
	max: number
	step: number
	shown?: (value: number) => string
	onChange: (value: number) => void
}) {
	return (
		<Label class={sliderRow} data-tip={props.title}>
			<span class='truncate text-muted-foreground'>{props.label}</span>
			<Slider
				show={(value) => (props.shown ? props.shown(value) : String(value))}
				min={props.min}
				max={props.max}
				step={props.step}
				value={props.value}
				onCommit={(value) => props.onChange(value)}
			/>
		</Label>
	)
}

/**
 * Shows a 0..1 number as a percentage, rounded: 0.25 reads `25%`
 *
 * @beta
 */
export const asPercent = (value: number) => `${Math.round(value * 100)}%`

/**
 * Shows a number of degrees rounded, with a degree sign: 45.4 reads `45°`
 *
 * @beta
 */
export const asDegrees = (value: number) => `${Math.round(value)}°`

/**
 * Chips to pick one of a list of named things by, each in its colour
 *
 * @beta
 */
export function MarkerChips<T extends { id: number; name: string; color?: [number, number, number] }>(props: {
	items: T[]
	picked: number | undefined
	empty: string
	onPick: (item: T) => void
	/** Dragged to another place among them (master plan OC2): where it was and where it goes */
	onReorder?: (from: number, to: number) => void
}) {
	const reorder = createReorder({ onReorder: (from, to) => props.onReorder?.(from, to), enabled: () => !!props.onReorder })
	const indexOf = (item: T) => props.items.findIndex((each) => each.id === item.id)
	return (
		<Show when={props.items.length} fallback={<p class={note}>{props.empty}</p>}>
			<div class='flex flex-wrap gap-[3px]'>
				<Key each={props.items} by={(item) => item.id}>
					{(item) => (
						<Button
							variant='bare'
							class={cn(chip, { [chosenClass]: props.picked === item().id }, reorderLine(reorder.lineAt(indexOf(item())), 'x'))}
							style={{ 'border-color': css(item().color ?? [1, 1, 1]) }}
							data-marker-chip={item().name}
							{...reorder.row(indexOf(item()))}
							onClick={() => props.onPick(item())}
						>
							{item().name}
						</Button>
					)}
				</Key>
			</div>
		</Show>
	)
}

/**
 * Colours to draw a point, a path or a region in
 *
 * @beta
 */
export function ColorRow(props: { color: readonly number[] | undefined; onPick: (color: [number, number, number]) => void }) {
	return (
		<div class={row}>
			<span class={rowName}>Colour</span>
			<For each={REGION_COLORS}>
				{(color) => (
					<Button
						variant='bare'
						class={`${button} size-[18px] flex-none`}
						style={{ background: css(color), outline: props.color?.join() === color.join() ? '2px solid white' : undefined }}
						onClick={() => props.onPick(color)}
					/>
				)}
			</For>
		</div>
	)
}

/**
 * Renames a point or a path; the field shows the name it has in the end
 *
 * @beta
 */
export function renameMarker(client: PanelClient, target: Named, field: HTMLInputElement, before: string): void {
	const wanted = field.value.trim()
	if (!client.said(client.setName(target, wanted || undefined)).ok) field.value = before
	else field.value = wanted
}

/**
 * The name of the one thing selected: what the rules of the game find it by
 *
 * @beta
 */
export function NameField(props: { name: string | undefined; onChange: (field: HTMLInputElement) => void }) {
	return (
		<Label class={row} data-tip="A name of its own, for the game's code to find it by: world.named('gate'). No two things on a map have the same">
			<span class={rowName}>Name</span>
			<TextField
				variant='bare'
				class={`${input} min-w-0 flex-1`}
				value={props.name ?? ''}
				placeholder='none'
				spellcheck={false}
				onChange={(e) => props.onChange(e.currentTarget)}
			/>
		</Label>
	)
}

/**
 * The id of the one thing selected, as the map keeps it, to copy: what code and the map's file name it by
 * (`world.get(id)` for what the map places, the file's `id`)
 *
 * @beta
 */
export function IdField(props: { id: number }) {
	const [copied, setCopied] = createSignal(false)
	const copy = () =>
		void navigator.clipboard?.writeText(String(props.id)).then(
			() => (setCopied(true), setTimeout(() => setCopied(false), 1200)),
			() => undefined
		)
	return (
		<div class={row} data-tip='Its id on the map: what code and the map’s file name it by' data-thing-id={props.id}>
			<span class={rowName}>Id</span>
			<span class='min-w-0 flex-1 font-mono tabular-nums select-all'>{props.id}</span>
			<Button variant='bare' class={button} tip={copied() ? 'Copied' : 'Copy the id'} aria-label='Copy the id' onClick={copy} data-copy-id>
				<Icon name='copy' size={14} />
			</Button>
		</div>
	)
}

/**
 * What several things have for something, when it is not the same for all of them
 *
 * @beta
 */
export const MIXED = Symbol('mixed')

/**
 * What a list of things has in common for something: what it is for all of them, or `MIXED`. Of none, `MIXED` too: a
 * panel asks once more as its selection empties, before it is taken away
 *
 * @beta
 */
export function common<T>(items: readonly T[], get: (item: T) => unknown): unknown {
	if (!items.length) return MIXED
	const first = JSON.stringify(get(items[0]))
	return items.every((item) => JSON.stringify(get(item)) === first) ? get(items[0]) : MIXED
}

/**
 * After a field was changed: shows what it is now, once the panel has caught up. What was typed may have been made to
 * fit (a level above the highest), and a field that is bound to a value that did not change is not written again
 */
const settle = (field: HTMLInputElement, shown: () => string) => setTimeout(() => (field.value = shown()), 0)

/**
 * The dot of a field set apart from its default (EQ6), at the start of its row as the Data panel has one: a click
 * takes it back to the default (the kind's for a thing, a new map's for the map). Its row is `relative`
 *
 * @beta
 */
export function ResetDot(props: { onReset: () => void; label?: string }) {
	return (
		<Button
			variant='bare'
			class={`${button} absolute top-[9px] -left-2.5 size-[7px] rounded-full border-0 bg-accent p-0`}
			aria-label={props.label ? `${props.label}: back to the default` : 'Back to the default'}
			tip='Set apart from its default: a click takes it back'
			data-reset-field={props.label ?? ''}
			onClick={(event) => {
				// (in a row's label: not the field's click)
				event.preventDefault()
				props.onReset()
			}}
		/>
	)
}

/**
 * A number of the inspector. Emptied, it goes back to what it is when nothing is said: the placeholder says what that is
 *
 * @beta
 */
export function NumberRow(props: {
	label: string
	hint?: string
	value: unknown
	placeholder?: string
	/**
	 * What it is when nothing is said, as a number: shown as its value, greyed, so that a step of the keys goes on from it
	 * and not from the least
	 */
	fallback?: number
	min?: number
	max?: number
	step?: number
	onChange: (value: number | undefined) => void
	/** Where it is set apart from its default: the dot that takes it back (`ResetDot`) */
	reset?: () => void
}) {
	const leftOut = () => typeof props.value !== 'number' && props.value !== MIXED && props.fallback !== undefined
	return (
		<Label class={cn(row, props.reset && 'relative')} data-tip={props.hint}>
			<Show when={props.reset}>{(reset) => <ResetDot label={props.label} onReset={reset()} />}</Show>
			<span class={`${rowName} flex-1`}>{props.label}</span>
			<NumberField
				size='sm'
				class={`${leftOut() ? 'w-[110px] opacity-60' : 'w-[110px]'} ${rowFieldInGroup}`}
				// what was typed may have been made to fit (a level above the highest): it shows what it is in the end
				settle
				min={props.min}
				max={props.max}
				step={props.step ?? 1}
				value={typeof props.value === 'number' ? props.value : leftOut() ? props.fallback : undefined}
				placeholder={props.value === MIXED ? 'mixed' : props.placeholder}
				onValue={(value) => props.onChange(value)}
				onEmpty={() => props.onChange(undefined)}
			/>
		</Label>
	)
}

/**
 * A line of words. One that names a file (`accepts`: a model, a sound...) takes one dragged from the Assets panel, as
 * the field keeps it (`assetDrop`)
 *
 * @beta
 */
export function TextRow(props: {
	label: string
	hint?: string
	value: unknown
	placeholder?: string
	onChange: (value: string | undefined) => void
	accepts?: readonly AssetKind[]
	/** Where it is set apart from its default: the dot that takes it back (`ResetDot`) */
	reset?: () => void
}) {
	const shown = () => (typeof props.value === 'string' ? props.value : '')
	const drop = props.accepts?.length ? assetDrop(props.accepts, (value) => props.onChange(value)) : {}
	return (
		<Label class={cn(row, props.reset && 'relative')} data-tip={props.hint} {...drop}>
			<Show when={props.reset}>{(reset) => <ResetDot label={props.label} onReset={reset()} />}</Show>
			<span class={rowName}>{props.label}</span>
			<TextField
				variant='bare'
				class={`${input} min-w-0 flex-1`}
				value={shown()}
				placeholder={props.value === MIXED ? 'mixed' : props.placeholder}
				spellcheck={false}
				onChange={(e) => {
					const field = e.currentTarget
					props.onChange(field.value === '' ? undefined : field.value)
					settle(field, shown)
				}}
			/>
		</Label>
	)
}

/**
 * A row with a checkbox: its label, and what to do when it is ticked or cleared; shows a mixed value as unticked, marked `(mixed)`
 *
 * @beta
 */
export function ToggleRow(props: { label: string; hint?: string; value: unknown; onChange: (value: boolean) => void; reset?: () => void }) {
	return (
		<Label class={cn(row, props.reset && 'relative')} data-tip={props.hint}>
			<Show when={props.reset}>{(reset) => <ResetDot label={props.label} onReset={reset()} />}</Show>
			<span class={`${rowName} flex-1`}>
				{props.label}
				{props.value === MIXED ? ' (mixed)' : ''}
			</span>
			<Checkbox checked={props.value === true} onValue={(checked) => props.onChange(checked)} />
		</Label>
	)
}

/**
 * A row with a select of a few options: its label, the one picked, and what to do when another is; may be a place to drop a row of the Hierarchy on
 *
 * @beta
 */
export function ChoiceRow(props: {
	label: string
	hint?: string
	value: unknown
	options: { value: string; label: string }[]
	onChange: (value: string) => void
	/** Where it is set apart from its default: the dot that takes it back (`ResetDot`) */
	reset?: () => void
	/** What makes it a place to drop a row of the Hierarchy on (`outlineDrop`): the things it takes, and what it does with one */
	drop?: ReturnType<typeof outlineDrop>
}) {
	return (
		<Label class={cn(row, props.reset && 'relative')} data-tip={props.hint} {...props.drop}>
			<Show when={props.reset}>{(reset) => <ResetDot label={props.label} onReset={reset()} />}</Show>
			<span class={rowName}>{props.label}</span>
			<Select
				size='sm'
				class='min-w-0 flex-1'
				value={props.value === MIXED || props.value === undefined ? undefined : String(props.value)}
				placeholder={props.value === MIXED ? 'mixed' : 'none'}
				options={props.options}
				onValue={(value) => props.onChange(value)}
			/>
		</Label>
	)
}

/** What an `EitherRow` is picked as, by the value its select keeps: yes, no, a word, or a number */
const YES = 'yes'
const NO = 'no'
const A_NUMBER = 'a number'
const word = (each: string) => `word:${each}`

/**
 * A row of a value of more than one kind (`EditableField`'s `either`): yes, no, one of its words, or a number where it
 * may be one (`orNumber`), picked from a select; a number picked shows its field beside it, set to the least it may be
 * until one is typed. Nothing picked shows `none`
 *
 * @beta
 */
export function EitherRow(props: {
	label: string
	hint?: string
	value: unknown
	/** The words it may be besides yes and no */
	options?: readonly string[]
	/** It may be a number besides: any, or a whole one */
	orNumber?: 'number' | 'integer'
	min?: number
	max?: number
	step?: number
	onChange: (value: boolean | string | number) => void
	/** Where it is set apart from its default: the dot that takes it back (`ResetDot`) */
	reset?: () => void
}) {
	const picked = () => {
		const { value } = props
		if (value === true) return YES
		if (value === false) return NO
		if (typeof value === 'string') return word(value)
		if (typeof value === 'number') return A_NUMBER
		return undefined
	}
	const options = () => [
		{ value: YES, label: 'yes' },
		{ value: NO, label: 'no' },
		...(props.options ?? []).map((each) => ({ value: word(each), label: each })),
		...(props.orNumber ? [{ value: A_NUMBER, label: A_NUMBER }] : [])
	]
	const pick = (value: string) => {
		if (value === YES) props.onChange(true)
		else if (value === NO) props.onChange(false)
		else if (value === A_NUMBER) {
			if (typeof props.value !== 'number') props.onChange(Math.max(props.min ?? 0, 0))
		} else if (value.startsWith('word:')) props.onChange(value.slice('word:'.length))
	}
	return (
		<Label class={cn(row, props.reset && 'relative')} data-tip={props.hint} data-either-row>
			<Show when={props.reset}>{(reset) => <ResetDot label={props.label} onReset={reset()} />}</Show>
			<span class={rowName}>{props.label}</span>
			<Select
				size='sm'
				class='min-w-0 flex-1'
				value={picked()}
				placeholder={props.value === MIXED ? 'mixed' : 'none'}
				options={options()}
				onValue={(value) => value && pick(value)}
			/>
			<Show when={typeof props.value === 'number'}>
				<NumberField
					size='sm'
					class={`w-[72px] ${rowFieldInGroup}`}
					settle
					min={props.min}
					max={props.max}
					step={props.step ?? (props.orNumber === 'integer' ? 1 : 0.1)}
					value={props.value as number}
					onValue={(value) => value !== undefined && props.onChange(value)}
				/>
			</Show>
		</Label>
	)
}

/**
 * The fields of the game's own for what is selected (see `defineMapField`): those that are fields of every one of
 * them. What they mean is the game's business; the editor shows them by their kind, and keeps what they are set to
 *
 * @beta
 */
export function GameFields(props: { client: PanelClient; objects: MapObject[]; camps: MapCamp[]; regions?: MapRegion[] }) {
	const { registry } = props.client
	const things = (): { data?: Record<string, unknown> }[] => [...props.objects, ...props.camps, ...(props.regions ?? [])]
	const fields = (): MapFieldDef[] => {
		const lists = [
			...props.objects.map((object) => props.client.doc.names.fields({ object: object.id })),
			...props.camps.map((camp) => props.client.doc.names.fields({ camp: camp.id })),
			...(props.regions ?? []).map((region) => props.client.doc.names.fields({ region: region.id }))
		]
		return lists.length ? lists[0].filter((field) => lists.every((list) => list.some((other) => other.id === field.id))) : []
	}
	return (
		<Show when={fields().length}>
			<div data-field-section={registry.module?.name ?? 'The game'}>
				<h3 class={h3}>{registry.module?.name ?? 'The game'}</h3>
				<Show when={props.client.project.has()}>
					<p class={note}>Alt+click a field to open where it is defined</p>
				</Show>
				<GroupedFields fields={fields()} group={(field) => field.group}>
					{(field) => (
						<div class='min-w-0' onClick={(e) => e.altKey && props.client.openDefinition(field.id)}>
							<FieldRow client={props.client} field={field} things={things()} />
						</div>
					)}
				</GroupedFields>
			</div>
		</Show>
	)
}

/** One field of the game's own, on the things selected: what all of them have, or that they differ */
function FieldRow(props: { client: PanelClient; field: MapFieldDef; things: { data?: Record<string, unknown> }[] }) {
	const { registry } = props.client
	const field = props.field
	const players = () => [
		{ value: String(MAP_NEUTRAL), label: 'Neutral' },
		...props.client.map.players.map((player) => ({ value: String(player.id), label: player.name })),
		{ value: String(MAP_CREEPS), label: 'Creeps' }
	]
	const units = () => registry.units.all().map((def) => ({ value: def.id, label: def.name }))
	/** What it is set to: what all of them have, with what was not set at its default */
	const value = () => common(props.things, (thing) => thing.data?.[field.id] ?? field.default)
	const set = (to: unknown) => props.client.said(props.client.setField(field.id, to)).ok
	const placeholder = field.default === undefined ? 'none' : String(field.default)
	/** Kept on any of them: the dot that takes every one back to the field's default (EQ6) */
	const reset = () =>
		props.things.some((thing) => thing.data?.[field.id] !== undefined)
			? () => props.client.said(props.client.resetSelectionField(`data.${field.id}`))
			: undefined
	switch (field.kind) {
		case 'number':
			return (
				<NumberRow
					label={field.name}
					hint={field.hint}
					value={value()}
					placeholder={placeholder}
					min={field.min}
					max={field.max}
					step={field.step}
					onChange={set}
					reset={reset()}
				/>
			)
		case 'text':
			return <TextRow label={field.name} hint={field.hint} value={value()} placeholder={placeholder} onChange={set} reset={reset()} />
		case 'toggle':
			return <ToggleRow label={field.name} hint={field.hint} value={value() ?? false} onChange={set} reset={reset()} />
		case 'choice':
			return <ChoiceRow label={field.name} hint={field.hint} value={value()} options={fieldOptions(registry, field)} onChange={set} reset={reset()} />
		case 'unit':
			return (
				<ChoiceRow
					label={field.name}
					hint={field.hint}
					value={value()}
					options={units()}
					onChange={set}
					reset={reset()}
					// an object of the map dropped from the Hierarchy: its type
					drop={outlineDrop(['objects'], (target) => {
						const type = 'object' in target ? props.client.doc.objects.object(target.object)?.type : undefined
						if (type && registry.units.has(type)) set(type)
					})}
				/>
			)
		case 'player':
			return (
				<ChoiceRow
					label={field.name}
					hint={field.hint}
					value={value() === MIXED || value() === undefined ? value() : String(value())}
					options={players()}
					onChange={(player) => set(Number(player))}
					reset={reset()}
				/>
			)
		default:
			return <KindRow client={props.client} field={field} value={value()} onChange={set} />
	}
}

/**
 * A field of one of the kinds that came later (S32): a region, a point or a path of the map (picked by name, kept by
 * id), a colour, a list of words (written with commas between), a place on the ground (x and z)
 */
function KindRow(props: { client: PanelClient; field: MapFieldDef; value: unknown; onChange: (value: unknown) => void }) {
	const field = props.field
	const things = () => {
		const { map } = props.client
		const list = field.kind === 'region' ? map.regions : field.kind === 'point' ? map.points : field.kind === 'path' ? map.paths : []
		return list.map((thing) => ({ value: String(thing.id), label: thing.name }))
	}
	const mixed = () => props.value === MIXED
	switch (field.kind) {
		case 'region':
		case 'point':
		case 'path':
			return (
				<ChoiceRow
					label={field.name}
					hint={field.hint ?? `A ${field.kind} of the map, by its name: kept by its id, so that a new name does not lose it`}
					value={mixed() || props.value === undefined ? props.value : String(props.value)}
					options={things()}
					onChange={(id) => props.onChange(Number(id))}
					// a region, point or path dropped from the Hierarchy: kept by its id, as one picked by its name is
					drop={outlineDrop([`${field.kind}s`], (target) => props.onChange(idOf(target)))}
				/>
			)
		case 'color':
			return (
				<Label class={row} data-tip={field.hint}>
					<span class={`${rowName} flex-1`}>{field.name}</span>
					<ColorField
						value={Array.isArray(props.value) ? hex(props.value as number[]) : '#ffffff'}
						onCommit={(value) => props.onChange(unhex(value))}
					/>
					<Show when={mixed()}>
						<span class={note}>mixed</span>
					</Show>
				</Label>
			)
		case 'list':
			return (
				<TextRow
					label={field.name}
					hint={field.hint ?? 'Words, with a comma between each'}
					value={mixed() ? MIXED : Array.isArray(props.value) ? (props.value as string[]).join(', ') : undefined}
					placeholder='one, another'
					onChange={(text) => props.onChange(text ?? [])}
				/>
			)
		case 'vector': {
			const at = () => (mixed() ? undefined : (props.value as { x: number; z: number } | undefined))
			return (
				<div class={row} data-tip={field.hint}>
					<span class={`${rowName} flex-1`}>{field.name}</span>
					<For each={['x', 'z'] as const}>
						{(axis) => (
							<NumberField
								size='sm'
								class='w-[64px]'
								steppers={false}
								step={0.5}
								value={at()?.[axis]}
								placeholder={mixed() ? 'mixed' : axis}
								aria-label={axis}
								onValue={(value) => props.onChange({ x: at()?.x ?? 0, z: at()?.z ?? 0, [axis]: value })}
							/>
						)}
					</For>
				</div>
			)
		}
		default:
			return null
	}
}
