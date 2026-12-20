import { createContext, createSignal, type JSX, onCleanup, Show, useContext } from 'solid-js'
import type { FoliageLookParts, MapBushes } from '@v12-engine/client'
import { Button, cn, Collapsible, Label, NumberField, Slider } from '@v12-engine/client/kit'
import type { PanelClient } from '#editor/editor/panels'
import { lookAt, type LookPath } from '#editor/editor/foliageLook'
import { ChoiceRow, ColourRow, createFold, type FoldMemory, SliderRow, TextRow, ToggleRow } from '../rows'
import { foldBar, foldPart, row, rowName, sliderRow } from '../shared'
import { useFieldFilter } from '../fieldGroups'
import { Icon } from '../icons'

/*
 * The rows of the Grass and bushes fold, each a field of a look (`LookPath`): its value as drawn, set as a step of the
 * history (slider steps one after another one step, by the field's `merge` key), and given back. A style's row that the
 * style does not set shows the layer's value greyed, with Its own to set it here; one it sets, As the layer to give it
 * back. A layer's row set here has a button that gives it back to what the game says.
 */

/**
 * What the rows of the Grass and bushes fold reach of the look they set (`LookContext`): the layer's, or one style's
 * over it, for this map or every map
 */
export interface LookEditor {
	readonly client: PanelClient
	/** The layer of cells, by its id */
	readonly layer: string
	/** The layer's name, or the style's: what the history's steps are named with */
	readonly name: string
	/** The style set here, by its value: none for the layer */
	readonly style: number | undefined
	/** What is drawn: tall grass, models, or nothing */
	kind(): 'grass' | 'models' | 'none'
	/** The look as it is drawn, by its groups: a style's over the layer's */
	look(): Omit<FoliageLookParts, 'styles'>
	/** Whether the style says the field of its own, where it is said (this map, the game's file or code): always for the layer */
	says(path: LookPath): boolean
	/** Whether what is set here (the map's entry, or the game file's) says the field */
	owns(path: LookPath): boolean
	/** The entry set here: the layer's or the style's, as a map's or `cellLayers.json`'s entry says it */
	entry(): MapBushes | false | undefined
	/** Sets a field here, as a step of the history: one after another with the same `merge` key are one step */
	set(path: LookPath, value: unknown, name: string, merge?: string): void
	/** Puts a whole entry here, as a step of the history; `undefined` for none of its own */
	put(entry: MapBushes | false | undefined, name: string, merge?: string): void
}

/** The look the rows set (`LookEditor`), from the section that shows them */
export const LookContext = createContext<LookEditor>()

/** The look the rows set: given by the section around them */
export function useLook(): LookEditor {
	const look = useContext(LookContext)
	if (!look) throw new Error('A row of a look of grass is shown in the Grass and bushes fold alone')
	return look
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** A field's key, as its rows are found by (`data-look-field`) and as its slider's steps are merged */
export const keyOf = (path: LookPath, sub?: string) => [...path, ...(sub ? [sub] : [])].join('.')

/**
 * The folds of one Grass and bushes section (`LookFold`, `LookMore`), so that Collapse all and Expand all reach every
 * one: those drawn now are opened or folded, and what each holds under More is remembered so for when it is drawn
 */
export interface LookFolds {
	/** A fold drawn: told to open or fold with the others. Gives back what takes it out */
	add(fold: { title: string; more: boolean; set(open: boolean): void }): () => void
	/** Every fold opened, or every one folded, and remembered so */
	setAll(open: boolean): void
}

/** The folds of a section, as its Collapse all and Expand all reach them (`LookFolds`) */
export function createLookFolds(memory?: FoldMemory): LookFolds {
	const folds = new Set<{ title: string; more: boolean; set(open: boolean): void }>()
	return {
		add(fold) {
			folds.add(fold)
			return () => folds.delete(fold)
		},
		setAll(open) {
			for (const fold of [...folds]) {
				fold.set(open)
				// what a group holds under More, drawn only once the group is open: remembered as the rest, for then
				if (!fold.more) memory?.set(moreTitle(fold.title), open)
			}
		}
	}
}

/** The folds of the section around, where there is one */
export const LookFoldsContext = createContext<LookFolds>()

/** The fold a row is in, by its title: what its More is remembered by */
const FoldTitleContext = createContext<string>()

/** What a fold of the Grass and bushes section is remembered by (`createFold`): its title, after the section's */
const foldTitle = (title: string) => `Grass and bushes › ${title}`
/** What the More of a group is remembered by */
const moreTitle = (title: string) => `${foldTitle(title)} › More`

/**
 * A part of the Grass and bushes section, folded away until wanted: open or folded as it was left (`createFold`), by
 * its title (open at first where `open` says). Its bar says what is set in it (`summary`, `data-look-summary`), and a
 * dot where the style set here says a field of it of its own (`paths`, `data-look-overrides`). Opened while the
 * section's fields are searched, and by Expand all. Found by `data-look-fold`
 */
export function LookFold(props: {
	title: string
	open?: boolean
	/** What is set in it, in a line: words, or a few swatches */
	summary?: () => JSX.Element
	/** The fields of the look it sets, by their groups (`['colors']`): a style that says any of them of its own has the dot */
	paths?: readonly LookPath[]
	children: JSX.Element
}) {
	const fold = createFold(foldTitle(props.title), props.open)
	const searched = useFieldFilter()
	const look = useContext(LookContext)
	const folds = useContext(LookFoldsContext)
	if (folds) onCleanup(folds.add({ title: props.title, more: false, set: (open) => fold.onOpenChange({ open }) }))
	const overrides = () => !!look && look.style !== undefined && !!props.paths?.some((path) => look.says(path))
	return (
		<Collapsible.Root
			lazyMount
			unmountOnExit
			data-look-fold={props.title}
			data-field-section={props.title}
			class={foldPart}
			ref={fold.ref}
			open={fold.open() || !!searched()}
			onOpenChange={fold.onOpenChange}
		>
			<Collapsible.Trigger class={foldBar}>
				<span class='flex-none text-left'>{props.title}</span>
				<Show when={overrides()}>
					<span
						class='size-1.5 flex-none rounded-full bg-accent'
						data-look-overrides
						title='This style says some of these of its own, over the layer'
					/>
				</Show>
				<span class='min-w-0 flex-1 truncate text-right text-[11px] font-normal text-muted-foreground' data-look-summary>
					{props.summary?.()}
				</span>
				<Collapsible.Indicator class='text-faint-foreground!'>
					<Icon name='submenu' size={16} />
				</Collapsible.Indicator>
			</Collapsible.Trigger>
			<Collapsible.Content>
				<FoldTitleContext.Provider value={props.title}>
					<div class='grid gap-[5px] px-1 pt-0.5 pb-2'>{props.children}</div>
				</FoldTitleContext.Provider>
			</Collapsible.Content>
		</Collapsible.Root>
	)
}

/**
 * The rows of a group that are wanted less often, under the common ones: folded until opened (remembered as the
 * group's More), opened while the fields are searched and by Expand all. Found by `data-look-more` (the group's title)
 */
export function LookMore(props: { children: JSX.Element }) {
	const title = useContext(FoldTitleContext) ?? ''
	const fold = createFold(moreTitle(title), false)
	const searched = useFieldFilter()
	const folds = useContext(LookFoldsContext)
	if (folds) onCleanup(folds.add({ title, more: true, set: (open) => fold.onOpenChange({ open }) }))
	return (
		<Collapsible.Root
			lazyMount
			unmountOnExit
			data-look-more={title}
			data-field-section='More'
			class='rounded-panel border border-border/60'
			ref={fold.ref}
			open={fold.open() || !!searched()}
			onOpenChange={fold.onOpenChange}
		>
			<Collapsible.Trigger class='flex w-full items-center gap-1 px-1.5 py-1 text-[12px] text-muted-foreground hover:text-foreground'>
				<span class='flex-1 text-left'>More</span>
				<Collapsible.Indicator class='text-faint-foreground!'>
					<Icon name='submenu' size={14} />
				</Collapsible.Indicator>
			</Collapsible.Trigger>
			<Collapsible.Content>
				<div class='grid gap-[5px] px-1 pt-0.5 pb-1'>{props.children}</div>
			</Collapsible.Content>
		</Collapsible.Root>
	)
}

/**
 * A row of a field of the look, with what gives it back: a style's greyed while it is the layer's, Its own to set it
 * here (at what it is now) and As the layer to give it back; a layer's, the button that gives it back to the game's
 */
export function LookField(props: { path: LookPath; label: string; current: () => unknown; children: JSX.Element }) {
	const look = useLook()
	const style = () => look.style !== undefined
	const greyed = () => style() && !look.says(props.path)
	const owned = () => look.owns(props.path)
	const key = () => keyOf(props.path)
	return (
		<div
			class='flex min-w-0 items-center gap-1'
			data-look-field={key()}
			data-look-own={owned() ? '' : undefined}
			data-look-greyed={greyed() ? '' : undefined}
		>
			<div class={cn('min-w-0 flex-1', greyed() && 'opacity-50')}>{props.children}</div>
			<Show when={style()}>
				<Show
					when={owned()}
					fallback={
						<Button
							size='sm'
							variant='ghost'
							class='flex-none px-1 text-[11px]'
							tip={`${props.label}: the layer’s now. Its own sets it for this style alone, at what it is now`}
							data-look-its-own={key()}
							onClick={() => look.set(props.path, props.current(), `${look.name}: its own ${props.label.toLowerCase()}`)}
						>
							Its own
						</Button>
					}
				>
					<Button
						size='sm'
						variant='ghost'
						class='flex-none px-1 text-[11px] text-accent'
						tip={`${props.label}: this style’s own. As the layer gives it back: drawn as the layer is`}
						data-look-as-layer={key()}
						onClick={() => look.set(props.path, undefined, `${look.name}: ${props.label.toLowerCase()} as the layer`)}
					>
						As the layer
					</Button>
				</Show>
			</Show>
			<Show when={!style() && owned()}>
				<Button
					size='icon-sm'
					variant='ghost'
					class='flex-none'
					aria-label={`${props.label}: as the game has it`}
					tip={`${props.label}: set here. A click gives it back to what the game says`}
					data-look-reset={key()}
					onClick={() => look.set(props.path, undefined, `${look.name}: ${props.label.toLowerCase()} as the game has it`)}
				>
					↺
				</Button>
			</Show>
		</div>
	)
}

/** What the props of a row of a field say alike: where it is, its name and hint; a field of a group that is a few fields (`sub`) */
interface FieldProps {
	path: LookPath
	label: string
	hint: string
	/** The field of what is at `path` that this row sets, the rest of it kept (`sizes.noise.scale`): `path` given back whole */
	sub?: string
	/** What `path` is made of where nothing says it yet, `sub` set over it: the fields it must have (`{ amount: 0.3 }`) */
	base?: Record<string, unknown>
}

/** A row's value now, and how it is set: of the field, or of the field of what is at `path` (`sub`) */
function fieldOf(props: FieldProps, fallback: () => unknown) {
	const look = useLook()
	const value = (): unknown => {
		const at = lookAt(look.look(), props.path)
		const own = props.sub ? (isObject(at) ? at[props.sub] : undefined) : at
		return own ?? fallback()
	}
	const set = (to: unknown) => {
		const merge = keyOf(props.path, props.sub)
		const name = `Change ${props.label.toLowerCase()} of ${look.name.toLowerCase()}`
		if (!props.sub) return look.set(props.path, to, name, merge)
		const at = lookAt(look.look(), props.path)
		look.set(props.path, { ...props.base, ...(isObject(at) ? at : {}), [props.sub]: to }, name, merge)
	}
	/** What Its own sets: the whole of what is at `path`, as it is now */
	const whole = () => (props.sub ? { ...props.base, ...((lookAt(look.look(), props.path) as object) ?? {}) } : value())
	return { value, set, whole }
}

/** A number of the look on a slider */
export function LookNumber(props: FieldProps & { min: number; max: number; step: number; fallback: number; shown?: (value: number) => string }) {
	const field = fieldOf(props, () => props.fallback)
	return (
		<LookField path={props.path} label={props.label} current={field.whole}>
			<SliderRow
				label={props.label}
				title={props.hint}
				value={typeof field.value() === 'number' ? (field.value() as number) : props.fallback}
				min={props.min}
				max={props.max}
				step={props.step}
				shown={props.shown}
				onChange={field.set}
			/>
		</LookField>
	)
}

/** Two numbers of the look, the least and the greatest, on a slider of two thumbs */
export function LookRange(
	props: FieldProps & { min: number; max: number; step: number; fallback: readonly [number, number]; shown?: (value: number) => string }
) {
	const field = fieldOf(props, () => props.fallback)
	const pair = (): [number, number] => {
		const value = field.value()
		if (typeof value === 'number') return [value, value]
		return Array.isArray(value) && value.length === 2 ? [value[0], value[1]] : [props.fallback[0], props.fallback[1]]
	}
	return (
		<LookField path={props.path} label={props.label} current={field.whole}>
			<RangeRow
				label={props.label}
				title={props.hint}
				value={pair()}
				min={props.min}
				max={props.max}
				step={props.step}
				shown={props.shown}
				onChange={field.set}
			/>
		</LookField>
	)
}

/**
 * Two numbers on a slider of two thumbs, the least and the greatest: told once a thumb is let go (a key on it, a drag),
 * the two in order. Its row is a `SliderRow`'s
 */
export function RangeRow(props: {
	label: string
	title?: string
	value: readonly [number, number]
	min: number
	max: number
	step: number
	shown?: (value: number) => string
	onChange: (value: [number, number]) => void
}) {
	const [sliding, setSliding] = createSignal<number[]>()
	const now = () => sliding() ?? [props.value[0], props.value[1]]
	const shown = (value: number) => (props.shown ? props.shown(value) : String(value))
	return (
		<Label class={sliderRow} data-tip={props.title} data-range-row={props.label}>
			<span class='truncate text-muted-foreground'>{props.label}</span>
			<Slider.Root
				class='flex items-center gap-2'
				thumbSize={{ width: 14, height: 14 }}
				min={props.min}
				max={props.max}
				step={props.step}
				value={now()}
				onValueChange={(details) => setSliding(details.value)}
				onValueChangeEnd={(details) => {
					setSliding(undefined)
					const [a, b] = details.value
					props.onChange([Math.min(a, b), Math.max(a, b)])
				}}
			>
				<Slider.Control>
					<Slider.Track>
						<Slider.Range />
					</Slider.Track>
					<Slider.Thumb index={0}>
						<Slider.HiddenInput />
					</Slider.Thumb>
					<Slider.Thumb index={1}>
						<Slider.HiddenInput />
					</Slider.Thumb>
				</Slider.Control>
				<span class='min-w-16 text-end font-mono text-[12px] whitespace-nowrap text-foreground tabular-nums'>
					{shown(now()[0])}–{shown(now()[1])}
				</span>
			</Slider.Root>
		</Label>
	)
}

/** One of a few words (or numbers) of the look, picked */
export function LookChoice(
	props: FieldProps & {
		options: { value: string; label: string }[]
		fallback: unknown
		/** The option a value is shown as: its words when left out */
		shownAs?: (value: unknown) => string | undefined
		/** What an option picked sets: its words when left out */
		parse?: (value: string) => unknown
	}
) {
	const field = fieldOf(props, () => props.fallback)
	const shown = () => {
		const value = field.value()
		if (props.shownAs) return props.shownAs(value)
		return value === undefined ? undefined : String(value)
	}
	return (
		<LookField path={props.path} label={props.label} current={field.whole}>
			<ChoiceRow
				label={props.label}
				hint={props.hint}
				value={shown()}
				options={props.options}
				onChange={(value) => field.set(props.parse ? props.parse(value) : value)}
			/>
		</LookField>
	)
}

/** A yes or no of the look */
export function LookToggle(props: FieldProps & { fallback: boolean }) {
	const field = fieldOf(props, () => props.fallback)
	return (
		<LookField path={props.path} label={props.label} current={field.whole}>
			<ToggleRow label={props.label} hint={props.hint} value={field.value() === true} onChange={field.set} />
		</LookField>
	)
}

/**
 * A colour of the look, picked or typed, with how much of it is seen (its alpha: `[r, g, b, a]`, drawn by a pattern of
 * pixels left out) unless `alpha` is `false` (a glow's colour, a light's: what is added has no "seen")
 */
export function LookColour(props: FieldProps & { fallback: readonly [number, number, number]; alpha?: boolean }) {
	const field = fieldOf(props, () => props.fallback)
	return (
		<LookField path={props.path} label={props.label} current={field.whole}>
			<ColourRow
				typed
				alpha={props.alpha !== false}
				label={props.label}
				hint={props.hint}
				value={Array.isArray(field.value()) ? (field.value() as number[]) : props.fallback}
				onChange={field.set}
			/>
		</LookField>
	)
}

/**
 * Words of the look: a name, a file of the game's (`accepts`), or a list with commas (`list`). Emptied, `empty` is set
 * (`false` for none, where the field takes it); nothing for the field left out
 */
export function LookText(
	props: FieldProps & { placeholder?: string; accepts?: readonly ('sound' | 'model' | 'texture')[]; list?: boolean; empty?: false }
) {
	const field = fieldOf(props, () => undefined)
	const shown = () => {
		const value = field.value()
		if (props.list) return Array.isArray(value) ? value.join(', ') : undefined
		return typeof value === 'string' ? value : undefined
	}
	return (
		<LookField path={props.path} label={props.label} current={field.whole}>
			<TextRow
				label={props.label}
				hint={props.hint}
				value={shown()}
				placeholder={props.placeholder}
				accepts={props.accepts}
				onChange={(text) => {
					if (text === undefined) return field.set(props.empty)
					field.set(
						props.list
							? text
									.split(',')
									.map((each) => each.trim())
									.filter(Boolean)
							: text
					)
				}}
			/>
		</LookField>
	)
}

/** A whole number of the look typed in (a seed), with what to put beside it (the dice) */
export function LookWhole(props: FieldProps & { fallback: number; children?: JSX.Element }) {
	const field = fieldOf(props, () => props.fallback)
	return (
		<LookField path={props.path} label={props.label} current={field.whole}>
			<Label class={row} data-tip={props.hint}>
				<span class={`${rowName} flex-1`}>{props.label}</span>
				<NumberField
					size='sm'
					class='w-[120px]'
					settle
					step={1}
					value={typeof field.value() === 'number' ? (field.value() as number) : props.fallback}
					onValue={(value) => value !== undefined && field.set(Math.round(value))}
				/>
				{props.children}
			</Label>
		</LookField>
	)
}

/** Whether a group of the look is drawn at all (`walked`, `fire`): `false` for none of it, a group of its own for it */
export function LookGroupSwitch(props: { group: string; label: string; hint: string }) {
	const look = useLook()
	const on = () => lookAt(look.look(), [props.group]) !== false
	return (
		<LookField path={[props.group]} label={props.label} current={() => (on() ? (lookAt(look.look(), [props.group]) ?? {}) : false)}>
			<ToggleRow
				label={props.label}
				hint={props.hint}
				value={on()}
				onChange={(yes) =>
					look.set(
						[props.group],
						yes ? {} : false,
						yes ? `${look.name}: ${props.label.toLowerCase()}` : `${look.name}: no ${props.label.toLowerCase()}`
					)
				}
			/>
		</LookField>
	)
}
