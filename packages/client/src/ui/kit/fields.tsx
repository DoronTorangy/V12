import { Checkbox as ArkCheckbox } from '@ark-ui/solid/checkbox'
import { Highlight } from './highlight'
import { rankBy } from './search'
import { ColorPicker as ArkColor, parseColor } from '@ark-ui/solid/color-picker'
import { NumberInput as ArkNumber } from '@ark-ui/solid/number-input'
import { Combobox as ArkCombobox } from '@ark-ui/solid/combobox'
import { createListCollection, Select as ArkSelect } from '@ark-ui/solid/select'
import { Slider as ArkSlider } from '@ark-ui/solid/slider'
import { Switch as ArkSwitch } from '@ark-ui/solid/switch'
import { Tabs as ArkTabs } from '@ark-ui/solid/tabs'
import { createEffect, createMemo, createSignal, For, type JSX, on, Show, splitProps } from 'solid-js'
import { Portal } from 'solid-js/web'
import { styled } from './ark'
import * as look from './classes'
import { cn } from './cn'
import { ColorPicker } from './more'
import { useOverlayMount } from './place'

/*
 * What is slid, switched, picked and stepped, on Ark's: each works from the keyboard as its kind does (arrows, Home and
 * End, a letter typed in a list), says what it is and where it stands to a screen reader, and is a field of a form.
 */

// ---- A slider

const sliderParts = {
	Control: styled(ArkSlider.Control, look.sliderControl),
	Track: styled(ArkSlider.Track, look.sliderTrack),
	Range: styled(ArkSlider.Range, look.sliderRange),
	Thumb: styled(ArkSlider.Thumb, look.sliderThumb)
}

/** The thumb's size, as `sliderThumb` makes it (`size-3.5`): told to Ark, which keeps the thumb hidden until it has measured it */
const THUMB_SIZE = { width: 14, height: 14 }

/**
 * What a `Slider` is given: its value, range and step, and what to tell of it
 *
 * @beta
 */
export interface SliderProps {
	/** The number it stands at, between `min` and `max` */
	value: number
	/** Told as it slides. Left out, it is told when let go alone (`onCommit`) */
	onValue?: (value: number) => void
	/** The least it slides to */
	min: number
	/** The most it slides to */
	max: number
	/** How far a step of it goes: 1 when left out */
	step?: number
	/** Whether it cannot be moved: dimmed */
	disabled?: boolean
	/** Its name, for a screen reader, when nothing next to it says it */
	'aria-label'?: string
	/** What to show of the value next to it: the value itself when left out, nothing for `false` */
	show?: ((value: number) => string) | false
	/** Told once it is let go, with where it was left: for what is too much to do at every step of the way */
	onCommit?: (value: number) => void
	/** CSS classes added to the slider's element */
	class?: string
	/**
	 * Of several things that have different values: the thumb stands faded where `value` is, the number says `mixed`,
	 * and a move sets every one
	 */
	mixed?: boolean
	/** The rest of Ark's slider, which it is (`orientation`, `origin`...): Ark's own, not the kit's to promise */
	ark?: Partial<Omit<ArkSlider.RootProps, 'value' | 'children' | 'class'>>
}

/**
 * A value to slide between `min` and `max`, told as it slides, and shown next to it. Its parts, with the kit's look:
 * `Slider.Root`, `Slider.Control`, `Slider.Track`, `Slider.Range`, `Slider.Thumb`
 */
function SliderBox(props: SliderProps) {
	const [own, root] = splitProps(props, ['value', 'onValue', 'show', 'onCommit', 'class', 'mixed', 'ark', 'aria-label'])
	// where it is while it slides, when nothing is told until it is let go
	const [sliding, setSliding] = createSignal<number>()
	const value = () => sliding() ?? own.value
	return (
		<ArkSlider.Root
			// a slider made while its panel is shut is never measured (nothing is laid out there): told, its thumb shows at once
			thumbSize={THUMB_SIZE}
			{...own.ark}
			{...root}
			class={cn('flex items-center gap-2', own.mixed && sliding() === undefined && '[&_[data-part=thumb]]:opacity-40', own.class)}
			data-mixed={own.mixed && sliding() === undefined ? '' : undefined}
			aria-label={own['aria-label'] === undefined ? undefined : [own['aria-label']]}
			value={[value()]}
			onValueChange={(details) => {
				own.ark?.onValueChange?.(details)
				if (own.onValue) own.onValue(details.value[0])
				else setSliding(details.value[0])
			}}
			onValueChangeEnd={(details) => {
				own.ark?.onValueChangeEnd?.(details)
				own.onCommit?.(details.value[0])
				setSliding(undefined)
			}}
		>
			<sliderParts.Control>
				<sliderParts.Track>
					<sliderParts.Range />
				</sliderParts.Track>
				<sliderParts.Thumb index={0}>
					<ArkSlider.HiddenInput />
				</sliderParts.Thumb>
			</sliderParts.Control>
			<Show when={own.show !== false}>
				<span class='w-10 text-end text-[12px] text-muted-foreground tabular-nums'>
					{own.mixed && sliding() === undefined ? 'mixed' : own.show ? own.show(value()) : value()}
				</span>
			</Show>
		</ArkSlider.Root>
	)
}

/**
 * A slider with its value shown next to it, as `SliderBox`, with Ark's parts (`Slider.Root`, `Slider.Thumb`...) for one put together otherwise
 *
 * @public
 */
export const Slider = Object.assign(SliderBox, { Root: ArkSlider.Root, HiddenInput: ArkSlider.HiddenInput, ...sliderParts })

/**
 * A click flips the browser's box at once, and the machine of the switch reads the next click's wish from it. Where
 * the value it was given has not changed yet (it is the simulation's: a debug switch flips when a tick has done it) or
 * never does, the box is put back to the value, once the click has been told: else the next click would ask for the
 * value there already, which the machine lets go of, and that click would do nothing
 */
function askedOnly(box: HTMLInputElement, value: () => boolean): void {
	queueMicrotask(() => {
		box.checked = value()
	})
}

// ---- A switch

/**
 * What a `Toggle` is given: whether it is on, and what to do when it is flipped
 *
 * @beta
 */
export interface ToggleProps {
	/** Whether the switch is on */
	on: boolean
	/** Told the new state when the switch is flipped */
	onValue: (on: boolean) => void
	/** What it switches, for a screen reader, when nothing next to it says so */
	label?: string
	/** CSS classes added to the switch's track */
	class?: string
	/** Whether it cannot be flipped: dimmed */
	disabled?: boolean
	/** The rest of Ark's switch, which it is (`name`, `readOnly`...): Ark's own, not the kit's to promise */
	ark?: Partial<Omit<ArkSwitch.RootProps, 'checked' | 'children' | 'class' | 'label'>>
}

/**
 * On or off. Its parts:
 * `Toggle.Root`, `Toggle.Control`, `Toggle.Thumb`, `Toggle.Label`, `Toggle.HiddenInput`
 */
function ToggleBox(props: ToggleProps) {
	const [own, root] = splitProps(props, ['on', 'onValue', 'label', 'class', 'ark'])
	return (
		<ArkSwitch.Root
			{...own.ark}
			{...root}
			class='inline-flex flex-none'
			checked={own.on}
			onCheckedChange={(details) => {
				own.ark?.onCheckedChange?.(details)
				own.onValue(details.checked)
			}}
		>
			<ArkSwitch.Control class={look.toggleTrack({ on: own.on, class: cn('cursor-pointer data-[disabled]:opacity-40', own.class) })}>
				<ArkSwitch.Thumb class={look.toggleThumb({ on: own.on })} />
			</ArkSwitch.Control>
			<ArkSwitch.HiddenInput aria-label={own.label} onClick={(event) => askedOnly(event.currentTarget, () => own.on)} />
		</ArkSwitch.Root>
	)
}

/**
 * An on-off switch, as `ToggleBox`, with Ark's parts (`Toggle.Root`, `Toggle.Thumb`...) for one put together otherwise
 *
 * @public
 */
export const Toggle = Object.assign(ToggleBox, {
	Root: ArkSwitch.Root,
	Control: ArkSwitch.Control,
	Thumb: ArkSwitch.Thumb,
	Label: ArkSwitch.Label,
	HiddenInput: ArkSwitch.HiddenInput
})

// ---- A box to tick

/**
 * What a `Checkbox` is given: whether it is ticked, what is next to it, and what to do when it is clicked
 *
 * @beta
 */
export interface CheckboxProps {
	/** Ticked, not, or neither (`'mixed'`: of several things, some are and some are not) */
	checked: boolean | 'mixed'
	/** Told whether it is now ticked; `mixed` counts as not, once clicked */
	onValue: (checked: boolean) => void
	/** What it is of, said next to it: anything */
	children?: JSX.Element
	/** For the line of the box and what it says */
	class?: string
	/** Whether it cannot be clicked: dimmed */
	disabled?: boolean
	/** The rest of Ark's checkbox, which it is (`name`, `readOnly`...): Ark's own, not the kit's to promise */
	ark?: Partial<Omit<ArkCheckbox.RootProps, 'checked' | 'children' | 'class'>>
}

/**
 * A box to tick, with what it is of next to it. Its parts: `Checkbox.Root`, `Checkbox.Control`, `Checkbox.Indicator`, `Checkbox.Label`
 */
function CheckboxBox(props: CheckboxProps) {
	const [own, root] = splitProps(props, ['checked', 'onValue', 'children', 'class', 'ark'])
	return (
		<ArkCheckbox.Root
			{...own.ark}
			{...root}
			class={cn('inline-flex items-center gap-1.5', own.class)}
			checked={own.checked === 'mixed' ? 'indeterminate' : own.checked}
			onCheckedChange={(details) => {
				own.ark?.onCheckedChange?.(details)
				own.onValue(details.checked === true)
			}}
		>
			<ArkCheckbox.Control class={look.checkBox()}>
				<ArkCheckbox.Indicator>✓</ArkCheckbox.Indicator>
				<ArkCheckbox.Indicator indeterminate>–</ArkCheckbox.Indicator>
			</ArkCheckbox.Control>
			<Show when={own.children}>
				<ArkCheckbox.Label>{own.children}</ArkCheckbox.Label>
			</Show>
			<ArkCheckbox.HiddenInput onClick={(event) => askedOnly(event.currentTarget, () => own.checked === true)} />
		</ArkCheckbox.Root>
	)
}

/**
 * A box to tick, as `CheckboxBox`, with Ark's parts (`Checkbox.Root`, `Checkbox.Indicator`...) for one put together otherwise
 *
 * @public
 */
export const Checkbox = Object.assign(CheckboxBox, {
	Root: ArkCheckbox.Root,
	Control: ArkCheckbox.Control,
	Indicator: ArkCheckbox.Indicator,
	Label: ArkCheckbox.Label,
	HiddenInput: ArkCheckbox.HiddenInput
})

// ---- A colour

/**
 * What a `ColorField` is given: the colour, what to tell when it is picked, swatches, and where it opens
 *
 * @beta
 */
export interface ColorFieldProps {
	/** The colour, as `#rrggbb`; `#rrggbbaa` where it says how much of it is seen (`alpha`) */
	value: string
	/** Told as it is picked */
	onValue?: (hex: string) => void
	/** Told once the picking is done, with where it was left */
	onCommit?: (hex: string) => void
	/** Colours to pick at a press, under the rest */
	swatches?: readonly string[]
	/** With a field to type it in, next to what shows it. No when left out */
	typed?: boolean
	/**
	 * With how much of it is seen (its alpha): a slider over a checkerboard under the hue's, the swatch shown over one, a
	 * field of 0 to 1 beside the typed hex (`typed`), and the colour told as `#rrggbbaa`. No when left out: `#rrggbb`, whole
	 */
	alpha?: boolean
	/** CSS classes added to the field's element */
	class?: string
	/** Where what opens goes: the place it is in (a game's element), or the page's body, when left out */
	mount?: Element
	/** Whether it cannot be opened: dimmed */
	disabled?: boolean
	/** The rest of Ark's colour picker, which it is (`positioning`, `format`...): Ark's own, not the kit's to promise */
	ark?: Partial<Omit<ArkColor.RootProps, 'value' | 'children' | 'class'>>
}

/**
 * A colour, shown, and picked in what opens under it: Ark's colour picker, put together. For one put together
 * otherwise, `ColorPicker` has its parts
 *
 * @public
 */
export function ColorField(props: ColorFieldProps) {
	const [own, root] = splitProps(props, ['value', 'onValue', 'onCommit', 'swatches', 'typed', 'alpha', 'class', 'mount', 'ark'])
	// as it is told: with its alpha where it has one
	const told = (value: { toString(format: 'hex' | 'hexa'): string }) => value.toString(own.alpha ? 'hexa' : 'hex')
	const place = useOverlayMount()
	// where it is while it is picked, when nothing is told until it is done
	const [picking, setPicking] = createSignal<string>()
	const colour = createMemo(() => {
		try {
			return parseColor(picking() ?? own.value)
		} catch {
			return parseColor('#000000')
		}
	})
	return (
		<ArkColor.Root
			positioning={{ placement: 'bottom-start', gutter: 4 }}
			{...own.ark}
			{...root}
			class={cn('inline-flex min-w-0', own.class)}
			value={colour()}
			onValueChange={(details) => {
				own.ark?.onValueChange?.(details)
				if (own.onValue) own.onValue(told(details.value))
				else setPicking(told(details.value))
			}}
			onValueChangeEnd={(details) => {
				own.ark?.onValueChangeEnd?.(details)
				own.onCommit?.(told(details.value))
				setPicking(undefined)
			}}
		>
			<ColorPicker.Control class='min-w-0'>
				<ColorPicker.Trigger>
					<Show when={own.alpha}>
						<ColorPicker.TransparencyGrid size='8px' />
					</Show>
					<ColorPicker.ValueSwatch class='relative' />
				</ColorPicker.Trigger>
				<Show when={own.typed}>
					<ColorPicker.ChannelInput channel='hex' class={own.alpha ? 'min-w-[5.5rem]' : undefined} />
					{/* how much of it is seen, typed: 0 to 1 */}
					<Show when={own.alpha}>
						<ColorPicker.ChannelInput channel='alpha' class='w-12 flex-none' data-color-alpha-input />
					</Show>
				</Show>
			</ColorPicker.Control>
			<Portal mount={own.mount ?? place}>
				<ColorPicker.Positioner>
					<ColorPicker.Content>
						<ColorPicker.Area>
							<ColorPicker.AreaBackground />
							<ColorPicker.AreaThumb />
						</ColorPicker.Area>
						<ColorPicker.ChannelSlider channel='hue'>
							<ColorPicker.ChannelSliderTrack />
							<ColorPicker.ChannelSliderThumb />
						</ColorPicker.ChannelSlider>
						<Show when={own.alpha}>
							<ColorPicker.ChannelSlider channel='alpha' data-color-alpha>
								<ColorPicker.TransparencyGrid size='8px' class='rounded-full' />
								<ColorPicker.ChannelSliderTrack class='relative' />
								<ColorPicker.ChannelSliderThumb />
							</ColorPicker.ChannelSlider>
						</Show>
						<Show when={own.swatches?.length}>
							<ColorPicker.SwatchGroup>
								<For each={own.swatches}>
									{(swatch) => (
										<ColorPicker.SwatchTrigger value={swatch}>
											<ColorPicker.Swatch value={swatch} />
										</ColorPicker.SwatchTrigger>
									)}
								</For>
							</ColorPicker.SwatchGroup>
						</Show>
					</ColorPicker.Content>
				</ColorPicker.Positioner>
			</Portal>
			<ArkColor.HiddenInput />
		</ArkColor.Root>
	)
}

// ---- One of a few, from a list

type Option<T extends string> = T | { value: T; label: string; disabled?: boolean }

/**
 * What a `Select` is given: the options, the one picked and what to tell when another is
 *
 * @beta
 */
export type SelectProps<T extends string> = {
	/** The one picked: none of the list, or left out, shows `placeholder` (or is `none`, where there is one) */
	value: T | undefined
	onValue: (value: T) => void
	options: readonly Option<T>[]
	/** A first line for nothing at all, by what it says ("None", "As the game says"): picked, `onValue` is told `''` */
	none?: string
	/** What it says with nothing picked */
	placeholder?: string
	size?: 'sm' | 'md'
	/** As wide as where it is (the default), or as its `class` says */
	wide?: boolean
	/** For the whole of it, where it sits: its width, its place in a row */
	class?: string
	disabled?: boolean
	/** Said of it: a tooltip, and its name for a screen reader where nothing next to it says it */
	'data-tip'?: string
	'aria-label'?: string
	/** Where its list goes: the place it is in (a game's element), or the page's body, when left out */
	mount?: Element
	/** The rest of Ark's select, which it is (`positioning`, `name`, `loopFocus`...): Ark's own, not the kit's to promise */
	ark?: Partial<Omit<ArkSelect.RootProps<{ value: string; label: string; disabled?: boolean }>, 'collection' | 'value' | 'children'>>
	/**
	 * Found by typing instead of a list to scroll (`SearchSelect`): always, never, or `auto` (when left out), which is
	 * past eight options, where a list of the registry's things gets long
	 */
	searchable?: boolean | 'auto'
}

/**
 * Past this many options, a select of `searchable: 'auto'` is found by typing
 *
 * @internal
 */
export const SEARCHABLE_PAST = 8

/** The line for nothing at all: Ark's lines each have a value, and an empty one is none */
const NONE = '\u0000none'

const selectParts = {
	Content: styled(ArkSelect.Content, () => look.floating({ kind: 'menu', class: 'max-h-72 overflow-auto outline-none' })),
	Item: styled(ArkSelect.Item, look.option),
	ItemGroupLabel: styled(ArkSelect.ItemGroupLabel, 'px-3 py-1 text-[12px] text-muted-foreground')
}

/**
 * One of a few, from a list that opens under it, in the theme's look (where the browser's own list was the system's).
 * Its parts, with the kit's look, for a list put together otherwise: `Select.Root`, `Select.Trigger`,
 * `Select.Content`, `Select.Item`... with `createListCollection` for what it picks from
 */
function SelectBox<T extends string>(props: SelectProps<T>) {
	const searchable = () => props.searchable === true || ((props.searchable ?? 'auto') === 'auto' && props.options.length > SEARCHABLE_PAST)
	return (
		<Show when={searchable()} fallback={<PlainSelect {...props} />}>
			<SearchSelect
				value={props.value}
				onValue={(value) => props.onValue(value as T)}
				options={props.options.map((option) =>
					typeof option === 'string' ? { value: option, label: option } : { value: option.value, label: option.label }
				)}
				none={props.none}
				placeholder={props.placeholder}
				size={props.size}
				class={cn(props.wide === false ? '' : 'w-full', props.class)}
				data-tip={props['data-tip']}
				aria-label={props['aria-label']}
				mount={props.mount}
			/>
		</Show>
	)
}

function PlainSelect<T extends string>(props: SelectProps<T>) {
	const place = useOverlayMount()
	const collection = createMemo(() =>
		createListCollection<{ value: string; label: string; disabled?: boolean }>({
			items: [
				...(props.none === undefined ? [] : [{ value: NONE, label: props.none }]),
				...props.options.map((option) => (typeof option === 'string' ? { value: option as string, label: option as string } : option))
			],
			isItemDisabled: (item) => !!item.disabled
		})
	)
	const picked = () => {
		// (read each time `picked` is: a function, so it follows the prop)
		const { value } = props
		if (value !== undefined && value !== '' && collection().has(value)) return [value as string]
		return props.none === undefined ? [] : [NONE]
	}
	let trigger: HTMLButtonElement | undefined
	return (
		<ArkSelect.Root
			positioning={{ sameWidth: true, gutter: 4 }}
			{...props.ark}
			onOpenChange={(details) => {
				props.ark?.onOpenChange?.(details)
				// closed with a pick: the focus back on it, not left on its list (elsewhere on the page, shut), where the keys of
				// what it is in (undo, the editor's tools) would not be heard
				if (!details.open)
					queueMicrotask(() => {
						const focused = document.activeElement
						if (focused === document.body || focused?.closest('[data-scope="select"][data-part="content"]')) trigger?.focus({ preventScroll: true })
					})
			}}
			class={cn('min-w-0', props.wide === false ? 'inline-block' : 'block w-full', props.class)}
			collection={collection()}
			value={picked()}
			disabled={props.disabled}
			onValueChange={(details) => {
				props.ark?.onValueChange?.(details)
				// one is always picked: picking it again leaves it
				const value = details.value[0]
				if (value !== undefined) props.onValue((value === NONE ? '' : value) as T)
			}}
		>
			<ArkSelect.Control>
				<ArkSelect.Trigger
					ref={(element: HTMLButtonElement) => (trigger = element)}
					class={look.field({ size: props.size, class: 'flex items-center justify-between gap-2 text-start data-[disabled]:opacity-40' })}
					data-tip={props['data-tip']}
					aria-label={props['aria-label']}
				>
					<ArkSelect.ValueText class='truncate' placeholder={props.placeholder ?? ''} />
					<ArkSelect.Indicator class='text-[10px] text-muted-foreground'>▾</ArkSelect.Indicator>
				</ArkSelect.Trigger>
			</ArkSelect.Control>
			<Portal mount={props.mount ?? place}>
				<ArkSelect.Positioner>
					<selectParts.Content>
						<For each={collection().items}>
							{(item) => (
								<selectParts.Item item={item}>
									<ArkSelect.ItemText class='flex-1 truncate'>{item.label}</ArkSelect.ItemText>
									<ArkSelect.ItemIndicator>✓</ArkSelect.ItemIndicator>
								</selectParts.Item>
							)}
						</For>
					</selectParts.Content>
				</ArkSelect.Positioner>
			</Portal>
			<ArkSelect.HiddenSelect />
		</ArkSelect.Root>
	)
}

/**
 * One of a few options from a list, as `SelectBox`, with Ark's parts (`Select.Root`, `Select.Trigger`...) for one put together otherwise
 *
 * @public
 */
export const Select = Object.assign(SelectBox, {
	Root: ArkSelect.Root,
	Control: ArkSelect.Control,
	Trigger: ArkSelect.Trigger,
	ValueText: ArkSelect.ValueText,
	Indicator: ArkSelect.Indicator,
	Positioner: ArkSelect.Positioner,
	ItemText: ArkSelect.ItemText,
	ItemIndicator: ArkSelect.ItemIndicator,
	HiddenSelect: ArkSelect.HiddenSelect,
	...selectParts,
	createListCollection
})

// ---- One of many, found by typing

/**
 * A line of a `SearchSelect`: what it is, what it says, and more words it is found by
 *
 * @beta
 */
export interface SearchOption {
	/** The value `onValue` is told when the line is picked */
	value: string
	/** What the line says */
	label: string
	/** Said after it, fainter: what kind of thing it is */
	detail?: string
	/** Found by these too, not shown */
	words?: string
}

/**
 * What a `SearchSelect` is given: the options, the one picked, how they are found by typing and what to tell when one is picked
 *
 * @beta
 */
export type SearchSelectProps = {
	/** The one picked: its label shows in the field while nothing is typed */
	value: string | undefined
	onValue: (value: string) => void
	options: readonly SearchOption[]
	/** A first line for nothing at all ("The ground"): picked, `onValue` is told `''` */
	none?: string
	placeholder?: string
	/**
	 * Which options a query finds, in order: every option whose label, detail and words have every word typed, the best
	 * first and a typo's nearest last (`rankBy`), when left out. Every option, as they are, while nothing is typed
	 */
	find?: (options: readonly SearchOption[], query: string) => readonly SearchOption[]
	/**
	 * What is typed may be picked as it is: a first line for it, saying this after it, while it is no option's value
	 * (a name the code will have, not here yet)
	 */
	free?: string
	/** Told of the line the keys or the pointer are on as the list is open (a look at it), and of none as it shuts */
	onHighlight?: (value: string | undefined) => void
	size?: 'sm' | 'md'
	class?: string
	/** Said of it: a tooltip, and its name for a screen reader */
	'data-tip'?: string
	'aria-label'?: string
	/** Where its list goes: the page's body when left out */
	mount?: Element
}

/** How tall a line of a `SearchSelect`'s list is, in pixels, and how many more than are in view are drawn each way */
const SEARCH_ROW = 30
const SEARCH_EXTRA = 6

/** Every word typed in a line's label, detail or words, the best first (`rankBy`), a typo's nearest last */
const finds = (options: readonly SearchOption[], query: string) =>
	rankBy(options, query, (option) => ({ label: option.label, all: `${option.label} ${option.detail ?? ''} ${option.words ?? ''}` }))

/**
 * One of many, found by typing (an autocomplete): a field that shows the one picked, and a list that floats under it
 * with every option as it opens, and those found as words are typed, the best first. Ark's combobox
 * (`Combobox` of `kit/more` for its parts put together otherwise)
 *
 * @beta
 */
export function SearchSelect(props: SearchSelectProps) {
	const place = useOverlayMount()
	const [query, setQuery] = createSignal('')
	const all = createMemo((): SearchOption[] => [...(props.none === undefined ? [] : [{ value: NONE, label: props.none }]), ...props.options])
	const labelOf = (value: string | undefined) =>
		all().find((option) => option.value === (value === '' || value === undefined ? NONE : value))?.label ?? ''
	// what is typed finds; the label of the one picked, as the field shows it, is every one
	const typed = () => {
		const text = query().trim()
		return !text || text === labelOf(props.value) ? '' : text
	}
	const found = createMemo(() => {
		const text = typed()
		if (!text) return all()
		const out = [...(props.find ?? finds)(all(), text)]
		if (props.free !== undefined && !all().some((option) => option.value === text)) out.unshift({ value: text, label: text, detail: props.free })
		return out
	})
	const collection = createMemo(() =>
		createListCollection<SearchOption>({ items: found(), itemToString: (item) => item.label, itemToValue: (item) => item.value })
	)
	const picked = () => (props.value ? [props.value] : props.none === undefined ? [] : [NONE])
	// the list drawn in a window: the lines in view, a few more each way
	let list: HTMLDivElement | undefined
	const [scrolled, setScrolled] = createSignal(0)
	/** The line the list was last scrolled to for the keys */
	let scrolledTo = -1
	const shown = createMemo(() => {
		const all = found()
		const from = Math.max(0, Math.floor(scrolled() / SEARCH_ROW) - SEARCH_EXTRA)
		const count = Math.ceil((list?.clientHeight || 320) / SEARCH_ROW) + SEARCH_EXTRA * 2
		return { from, items: all.slice(from, from + count) }
	})
	return (
		<ArkCombobox.Root
			class={cn('block min-w-0', props.class)}
			collection={collection()}
			value={picked()}
			inputValue={query() || labelOf(props.value)}
			openOnClick
			// its lines made as it opens, gone as it shuts: a list of hundreds costs nothing while shut
			lazyMount
			unmountOnExit
			selectionBehavior='replace'
			positioning={{ sameWidth: true, gutter: 4 }}
			onInputValueChange={(details) => {
				setQuery(details.inputValue)
				// what is found is shown from its first
				if (list) list.scrollTop = 0
				setScrolled(0)
				scrolledTo = -1
			}}
			// a line the keys go to, out of the window drawn: scrolled to, which draws it. Not the same line again (until the
			// list opens anew): the one highlighted, scrolled out of the window, is no longer drawn, and the list says so as
			// if it had moved, or goes through its opening again
			scrollToIndexFn={(details) => {
				if (!list || details.index === scrolledTo) return
				scrolledTo = details.index
				const top = details.index * SEARCH_ROW
				if (top < list.scrollTop) list.scrollTop = top
				else if (top + SEARCH_ROW > list.scrollTop + list.clientHeight) list.scrollTop = top + SEARCH_ROW - list.clientHeight
				setScrolled(list.scrollTop)
			}}
			onHighlightChange={(details) => {
				const value = details.highlightedValue ?? undefined
				props.onHighlight?.(value === NONE ? undefined : value)
			}}
			onOpenChange={(details) => {
				// shut without a pick: what was typed goes, so that the next opening shows every option, the one picked among
				// them (typing opens it too: what is typed stays)
				if (!details.open) setQuery('')
				if (!details.open) props.onHighlight?.(undefined)
				scrolledTo = -1
			}}
			onValueChange={(details) => {
				const value = details.value[0]
				setQuery('')
				if (value !== undefined) props.onValue(value === NONE ? '' : value)
			}}
		>
			{/* (the tip on the control: its button to open the list says it too) */}
			<ArkCombobox.Control class='relative flex' data-tip={props['data-tip']}>
				<ArkCombobox.Input
					class={look.field({ size: props.size, class: 'w-full pe-7' })}
					placeholder={props.placeholder}
					aria-label={props['aria-label']}
					onFocus={(event) => event.currentTarget.select()}
				/>
				<ArkCombobox.Trigger class='absolute inset-y-0 end-0 grid w-7 place-content-center text-[10px] text-muted-foreground hover:text-foreground'>
					▾
				</ArkCombobox.Trigger>
			</ArkCombobox.Control>
			<Portal mount={props.mount ?? place}>
				<ArkCombobox.Positioner>
					<ArkCombobox.Content
						ref={(element: HTMLDivElement) => (list = element)}
						class={look.floating({ kind: 'menu', class: 'max-h-80 overflow-auto outline-none' })}
						onScroll={(event) => setScrolled(event.currentTarget.scrollTop)}
					>
						<ArkCombobox.Empty class='px-3 py-1.5 text-[13px] text-muted-foreground'>Nothing found</ArkCombobox.Empty>
						{/* the lines in view and a few more, the room of the rest kept: a list of hundreds costs as one of twenty */}
						<div style={{ height: `${shown().from * SEARCH_ROW}px` }} />
						<For each={shown().items}>
							{(option) => (
								<ArkCombobox.Item item={option} class={look.option({ class: 'h-[30px] py-0' })}>
									<ArkCombobox.ItemText class='min-w-0 flex-1 truncate'>
										<Highlight text={option.label} query={typed()} />
									</ArkCombobox.ItemText>
									<Show when={option.detail}>
										<span class='flex-none ps-2 text-[11px] text-faint-foreground'>{option.detail}</span>
									</Show>
								</ArkCombobox.Item>
							)}
						</For>
						<div style={{ height: `${(found().length - shown().from - shown().items.length) * SEARCH_ROW}px` }} />
					</ArkCombobox.Content>
				</ArkCombobox.Positioner>
			</Portal>
		</ArkCombobox.Root>
	)
}

// ---- A number to type

/**
 * What a `NumberField` is given: the number, what to tell when it changes, its limits and its look
 *
 * @beta
 */
export interface NumberFieldProps {
	/** The number in it: none (`undefined`) leaves it empty, with `placeholder` */
	value: number | undefined
	/** Told the number when it is typed, stepped or dragged */
	onValue: (value: number) => void
	/** What it is kept within: none, when left out */
	min?: number
	/** What it is kept within at most: none, when left out */
	max?: number
	/** How far a step of it goes (its buttons, the arrows, a drag): 1 when left out */
	step?: number
	/** Whether it cannot be changed: dimmed */
	disabled?: boolean
	/** Whether it shows its number and can be selected, but not changed */
	readOnly?: boolean
	/** Its name, for a form, and for a screen reader when nothing next to it says it */
	name?: string
	/** Its name for a screen reader, when nothing next to it says it */
	'aria-label'?: string
	/** Told when it is left empty: without, an empty field goes back to its number */
	onEmpty?: () => void
	/** What it says while it has no number */
	placeholder?: string
	/** How big it is: `md` when left out */
	size?: 'sm' | 'md'
	/** Its two small buttons that step it. Yes when left out */
	steppers?: boolean
	/**
	 * Once it has told a number, shows what the value is then: for a value that may be refused, or made to fit (a
	 * level above the highest), where what was typed would otherwise stay
	 */
	settle?: boolean
	/** For the whole of it, where it sits: its width, its place in a row */
	class?: string
	/**
	 * Pressed and dragged up or down, the number goes up or down a step every few pixels (Shift ten times faster, Alt
	 * ten times finer), as in Unity; a press that does not move is a click into it, to type. Yes when left out
	 */
	drag?: boolean
	/** The rest of Ark's number input, which it is (`formatOptions`, `allowMouseWheel`...): Ark's own, not the kit's to promise */
	ark?: Partial<Omit<ArkNumber.RootProps, 'value' | 'children' | 'class'>>
}

/**
 * What a number field sends up the page as it is dragged (`NumberField`'s `drag`): `detail` `'start'` as the drag
 * begins, `'end'` once it is let go of. What keeps a history makes one step of what it is told between the two (the map
 * editor does)
 *
 * @beta
 */
export const NUMBER_DRAG_EVENT = 'vg-number-drag'

/**
 * A sum typed into a number field (`=10*3`, `= (64 - 8) / 2`): numbers, `+ - * /`, brackets and a sign, worked out
 * as arithmetic is (`*` and `/` before `+` and `-`), with no `eval`. A leading `=` is let be. Nothing for what is not
 * such a sum, or does not come to a number (a division by 0)
 *
 * @beta
 */
export function evaluateNumber(text: string): number | undefined {
	const tokens = text.replace(/^\s*=/, '').match(/\d+\.?\d*(?:e[+-]?\d+)?|\.\d+(?:e[+-]?\d+)?|[-+*/()]|\S/gi) ?? []
	let at = 0
	const peek = () => tokens[at]
	// a sum of terms, a term of factors, a factor a number, a signed factor or a sum in brackets
	const sum = (): number => {
		let value = term()
		while (peek() === '+' || peek() === '-') value = tokens[at++] === '+' ? value + term() : value - term()
		return value
	}
	const term = (): number => {
		let value = factor()
		while (peek() === '*' || peek() === '/') value = tokens[at++] === '*' ? value * factor() : value / factor()
		return value
	}
	const factor = (): number => {
		const token = tokens[at++]
		if (token === '-') return -factor()
		if (token === '+') return factor()
		if (token === '(') {
			const value = sum()
			if (tokens[at++] !== ')') return NaN
			return value
		}
		return token !== undefined && /^[\d.]/.test(token) ? Number(token) : NaN
	}
	if (!tokens.length) return undefined
	const value = sum()
	return at === tokens.length && Number.isFinite(value) ? value : undefined
}

/** Pixels the pointer goes up or down for a step of a number field dragged */
const DRAG_PIXELS = 3
/** Pixels it goes before a press on a number field is a drag, not a click into it */
const DRAG_START = 3

/**
 * A number to type, kept within `min` and `max`, told once it is one: as it is stepped (the arrows, the wheel, its
 * two buttons), and when what was typed is done (Enter, or leaving it). `=` typed into it starts a sum (`=10*3`),
 * worked out as it is done (`evaluateNumber`; Escape lets it go). Its parts: `NumberField.Root`,
 * `NumberField.Input`, `NumberField.IncrementTrigger`, `NumberField.DecrementTrigger`, `NumberField.Scrubber`
 */
function NumberFieldBox(props: NumberFieldProps) {
	const [own, root] = splitProps(props, [
		'value',
		'onValue',
		'onEmpty',
		'placeholder',
		'size',
		'steppers',
		'settle',
		'class',
		'drag',
		'ark',
		'aria-label'
	])
	const written = (value: number | undefined) => (value === undefined ? '' : String(value))
	// what is in the field while it is typed in: the value from outside, until it is typed over
	const [text, setText] = createSignal(written(own.value))
	// the last value said, or given: the same one is not said twice (Enter, then leaving the field)
	let told = own.value
	createEffect(
		on(
			() => own.value,
			(value) => {
				told = value
				if ((text() === '' ? undefined : Number(text())) !== value) setText(written(value))
			},
			{ defer: true }
		)
	)
	let typing = false
	/** A sum being typed (`=10*3`), in a field of its own over the number's: none while a number is */
	const [sum, setSum] = createSignal<string>()
	let numberInput: HTMLInputElement | undefined
	/** `=` typed: a sum begins, with the number in it unless all of it was selected to be typed over */
	const beginSum = (event: InputEvent & { currentTarget: HTMLInputElement }): boolean => {
		if (event.data !== '=' || props.disabled || props.readOnly) return false
		event.preventDefault()
		const field = event.currentTarget
		const all = field.selectionStart === 0 && field.selectionEnd === field.value.length
		setSum(`=${all ? '' : field.value}`)
		return true
	}
	/** The sum done (Enter, or the field left): its number told, as a number typed is; one that is no sum is let go */
	const endSum = (refocus: boolean) => {
		const typed = sum()
		if (typed === undefined) return
		setSum(undefined)
		const value = evaluateNumber(typed)
		if (value !== undefined) {
			const kept = Math.min(props.max ?? Infinity, Math.max(props.min ?? -Infinity, Number(value.toFixed(6))))
			setText(written(kept))
			tell(written(kept), kept)
		}
		if (refocus) numberInput?.focus()
	}
	/** After it told: what the value is now, once whoever was told has caught up */
	const settled = () => {
		if (!own.settle) return
		// what is in the field as it told: typed over before the moment is up, it is what was typed that stays
		const was = text()
		setTimeout(() => {
			if (text() !== was) return
			told = own.value
			setText(written(own.value))
		}, 0)
	}
	const tell = (typed: string, value: number) => {
		if (typed.trim() === '') {
			// left empty: said, where that means something; else back to what it was
			if (!own.onEmpty) return setText(written(own.value))
			if (told === undefined) return
			told = undefined
			own.onEmpty()
			return settled()
		}
		if (!Number.isFinite(value)) return
		const kept = Math.min(props.max ?? Infinity, Math.max(props.min ?? -Infinity, value))
		if (kept === told) return
		told = kept
		own.onValue(kept)
		settled()
	}
	/**
	 * Pressed and dragged up or down: a step every few pixels from the number it had, told as it goes. The field is let
	 * go of after, not left to be typed in
	 */
	const press = (event: PointerEvent & { currentTarget: HTMLInputElement }) => {
		if (own.drag === false || event.button !== 0 || props.disabled || props.readOnly || own.value === undefined) return
		const field = event.currentTarget
		// typing in it already: a press places the caret, as in any field
		if (document.activeElement === field) return
		const from = { y: event.clientY, value: own.value }
		const step = typeof props.step === 'number' && props.step > 0 ? props.step : 1
		const decimals = (String(step).split('.')[1] ?? '').length + 1
		let dragging = false
		const move = (moved: PointerEvent) => {
			const up = from.y - moved.clientY
			if (!dragging) {
				if (Math.abs(up) < DRAG_START) return
				dragging = true
				field.dispatchEvent(new CustomEvent(NUMBER_DRAG_EVENT, { detail: 'start', bubbles: true }))
				field.setPointerCapture(moved.pointerId)
				document.body.style.cursor = 'ns-resize'
			}
			moved.preventDefault()
			window.getSelection()?.removeAllRanges()
			const by = moved.shiftKey ? 10 : moved.altKey ? 0.1 : 1
			const value = Number((from.value + Math.round(up / DRAG_PIXELS) * step * by).toFixed(decimals))
			const kept = Math.min(props.max ?? Infinity, Math.max(props.min ?? -Infinity, value))
			setText(written(kept))
			tell(written(kept), kept)
		}
		const done = () => {
			field.removeEventListener('pointermove', move)
			field.removeEventListener('pointerup', done)
			field.removeEventListener('pointercancel', done)
			if (!dragging) return
			document.body.style.cursor = ''
			field.dispatchEvent(new CustomEvent(NUMBER_DRAG_EVENT, { detail: 'end', bubbles: true }))
			// a drag, not a click into it: nothing to type
			field.blur()
		}
		field.addEventListener('pointermove', move)
		field.addEventListener('pointerup', done)
		field.addEventListener('pointercancel', done)
	}
	return (
		<ArkNumber.Root
			// as it was typed: no separators of thousands, and as many decimals as a game's numbers have
			formatOptions={{ useGrouping: false, maximumFractionDigits: 6 }}
			{...own.ark}
			{...root}
			class={cn('relative flex min-w-0', own.class)}
			value={text()}
			onValueChange={(details) => {
				own.ark?.onValueChange?.(details)
				setText(details.value)
				// typed: told when it is done. Stepped: told at once
				if (typing) typing = false
				else tell(details.value, details.valueAsNumber)
			}}
			onFocusChange={(details) => {
				own.ark?.onFocusChange?.(details)
				if (!details.focused) tell(details.value, details.valueAsNumber)
			}}
		>
			<ArkNumber.Input
				ref={(element: HTMLInputElement) => (numberInput = element)}
				class={look.field({
					size: own.size,
					// a drag up or down changes it, a click types in it
					class: cn(own.steppers === false ? 'px-1' : 'pe-6', 'tabular-nums', {
						'cursor-ns-resize focus:cursor-text': own.drag !== false,
						invisible: sum() !== undefined
					})
				})}
				placeholder={own.placeholder}
				aria-label={own['aria-label']}
				onPointerDown={press}
				data-drags={own.drag === false ? undefined : ''}
				onBeforeInput={(event) => beginSum(event) || (typing = true)}
				onKeyDown={(event) => event.key === 'Enter' && tell(text(), Number(text()))}
			/>
			<Show when={sum() !== undefined}>
				{/* the sum typed over the number, the same field to look at: not a number until it is worked out */}
				<input
					ref={(element) => queueMicrotask(() => (element.focus(), element.setSelectionRange(element.value.length, element.value.length)))}
					class={look.field({ size: own.size, class: cn('absolute inset-0 px-1 tabular-nums') })}
					value={sum()}
					aria-label={own['aria-label'] ? `${own['aria-label']}: a sum` : 'A sum'}
					spellcheck={false}
					autocomplete='off'
					data-number-sum
					onInput={(event) => setSum(event.currentTarget.value)}
					onKeyDown={(event) => {
						// the sum's keys are its own: not the page's (Escape closing a panel, a letter a tool)
						event.stopPropagation()
						if (event.key === 'Enter') endSum(true)
						else if (event.key === 'Escape') {
							setSum(undefined)
							numberInput?.focus()
						}
					}}
					onBlur={() => endSum(false)}
				/>
			</Show>
			<Show when={own.steppers !== false}>
				<ArkNumber.Control class='absolute inset-y-px end-px flex w-5 flex-col'>
					<ArkNumber.IncrementTrigger class={look.stepper()}>▲</ArkNumber.IncrementTrigger>
					<ArkNumber.DecrementTrigger class={look.stepper()}>▼</ArkNumber.DecrementTrigger>
				</ArkNumber.Control>
			</Show>
		</ArkNumber.Root>
	)
}

/**
 * A number to type, step and drag, as `NumberFieldBox`, with Ark's parts (`NumberField.Root`, `NumberField.Input`...) for one put together otherwise
 *
 * @public
 */
export const NumberField = Object.assign(NumberFieldBox, {
	Root: ArkNumber.Root,
	Input: ArkNumber.Input,
	Control: ArkNumber.Control,
	IncrementTrigger: ArkNumber.IncrementTrigger,
	DecrementTrigger: ArkNumber.DecrementTrigger,
	Scrubber: ArkNumber.Scrubber
})

// ---- Tabs

/**
 * What a `Tabs` is given: the tabs, the one shown and what is under each
 *
 * @beta
 */
export interface TabsProps<T extends string> {
	/** Each tab: its id, what it says, its tooltip (what is under it) */
	tabs: readonly { id: T; label: JSX.Element; disabled?: boolean; tip?: string }[]
	/** The one shown, said from outside (with `onValue`); by itself, the first to begin with, when left out */
	value?: T
	/** Told the id of the tab picked */
	onValue?: (id: T) => void
	/** What is under a tab: made when it is shown, gone when another is */
	children: (id: T) => JSX.Element
	/** CSS classes added to the whole tabs element */
	class?: string
	/** Down the side, the arrows up and down going through them, or along the top (when left out) */
	orientation?: 'horizontal' | 'vertical'
	/** The rest of Ark's tabs, which it is (`activationMode`, `loopFocus`...): Ark's own, not the kit's to promise */
	ark?: Partial<Omit<ArkTabs.RootProps, 'value' | 'children' | 'class'>>
}

const tabsParts = { List: styled(ArkTabs.List, look.tabList) }

/**
 * Tabs: one of `tabs` shown at a time, the arrows going from one to the next. Its parts: `Tabs.Root`, `Tabs.List`, `Tabs.Trigger`,
 * `Tabs.Content`, `Tabs.Indicator`
 */
function TabsBox<T extends string>(props: TabsProps<T>) {
	const [own, root] = splitProps(props, ['tabs', 'value', 'onValue', 'children', 'class', 'ark'])
	const [picked, setPicked] = createSignal<string | undefined>(undefined)
	const current = () => own.value ?? picked() ?? own.tabs[0]?.id
	return (
		<ArkTabs.Root
			lazyMount
			unmountOnExit
			{...own.ark}
			{...root}
			class={cn('grid gap-2', own.class)}
			value={current()}
			onValueChange={(details) => {
				own.ark?.onValueChange?.(details)
				setPicked(details.value)
				own.onValue?.(details.value as T)
			}}
		>
			<tabsParts.List>
				<For each={own.tabs}>
					{(each) => (
						<ArkTabs.Trigger value={each.id} disabled={each.disabled} class={look.tab({ selected: current() === each.id })} data-tip={each.tip}>
							{each.label}
						</ArkTabs.Trigger>
					)}
				</For>
			</tabsParts.List>
			<For each={own.tabs}>{(each) => <ArkTabs.Content value={each.id}>{own.children(each.id)}</ArkTabs.Content>}</For>
		</ArkTabs.Root>
	)
}

/**
 * Tabs, one shown at a time, as `TabsBox`, with Ark's parts (`Tabs.Root`, `Tabs.Trigger`...) for one put together otherwise
 *
 * @public
 */
export const Tabs = Object.assign(TabsBox, {
	Root: ArkTabs.Root,
	Trigger: ArkTabs.Trigger,
	Content: ArkTabs.Content,
	Indicator: ArkTabs.Indicator,
	...tabsParts
})
