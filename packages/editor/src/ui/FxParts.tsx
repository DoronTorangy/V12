import { createMemo, createSignal, For, Match, Show, Switch } from 'solid-js'
import type { FxCurve, FxDef, FxPart, Gradient } from '@v12-engine/client'
import { isCurve, isCurveField, isGradient, isGradientField } from '#editor/editor/fxCurves'
import { FX_PART_KINDS, fxPartKind } from '#editor/editor/fxModel'
import { Button, cn, ColorField, Label, NumberField, type Reorder, reorderLine, Select, TextField, Toggle } from '@v12-engine/client/kit'
import { CurveEditor, GradientEditor } from './FxCurves'
import { isHex, shortHex } from './FxKnobs'
import { Icon } from './icons'
import { h3, iconButton, note, removeButton, row, rowName } from './shared'

/*
 * The Effects panel's parts and fields (design review D18): a part of an effect, what it is and when and every field
 * of it; the fields of the effect itself. What is written is the model's (`setPartField`, `writeEntry`)
 */

/** The fields of a part that say when and where it plays */
const TIMING = ['mark', 'at', 'for', 'point', 'offset', 'orbit', 'path']

/**
 * A part of an effect: what it is and when, and opened, every field of it
 *
 * @internal
 */
export function PartBox(props: {
	part: FxPart
	index: number
	open: boolean
	editable: boolean
	onOpen: () => void
	/** A field set: `merge` for one of a run of steps written as one (a key moved by the arrows) */
	onSet: (path: readonly string[], value: unknown, merge?: boolean) => void
	onUnset: (path: readonly string[]) => void
	onRemove: () => void
	/** A copy of it put after it; it moved to another place among the parts (`to`, its index then) */
	onDuplicate?: () => void
	onMove?: (to: number) => void
	/** How many parts there are: what it can be moved down to */
	count?: number
	/** The parts' order dragged by their grips (`createReorder`) */
	reorder?: Reorder
	/** The marks of a clip a part can wait for (`PartTiming.mark`): offered in a list */
	markNames?: readonly string[]
}) {
	const kind = () => fxPartKind(props.part)
	const body = () => (props.part as unknown as Record<string, unknown>)[kind()]
	const movable = () => props.editable && !!props.onMove && (props.count ?? 1) > 1
	return (
		<div
			class={cn('mt-1 rounded-md border border-border', reorderLine(props.reorder?.lineAt(props.index)))}
			data-fx-part={props.index}
			{...(props.editable && props.reorder ? props.reorder.target(props.index) : {})}
		>
			<div class='flex items-center gap-1 px-1.5 py-1'>
				<Show when={movable() && props.reorder}>
					<span
						class='-mr-0.5 flex cursor-grab items-center text-muted-foreground hover:text-foreground'
						data-tip='Drag to another place among the parts'
						data-fx-part-grip={props.index}
						{...props.reorder!.handle(props.index)}
					>
						<Icon name='grip' size={14} />
					</span>
				</Show>
				<Button variant='bare' class='flex min-w-0 flex-1 items-baseline gap-2 text-left' onClick={props.onOpen}>
					<Icon name='submenu' size={14} class={props.open ? 'rotate-90' : ''} />
					<span class='font-semibold'>{FX_PART_KINDS[kind()]?.label ?? kind()}</span>
					<span class='truncate text-[11px] text-faint-foreground'>
						{props.part.mark
							? `${props.part.at ? `${props.part.at} s after ` : 'at '}the ${props.part.mark} mark`
							: props.part.at
								? `at ${props.part.at} s`
								: 'at the start'}
						{props.part.for === undefined ? '' : typeof props.part.for === 'function' ? ', for as long as a knob says' : `, for ${props.part.for} s`}
						{props.part.point ? `, at ${props.part.point}` : ''}
					</span>
				</Button>
				<Show when={movable()}>
					<Button
						variant='bare'
						class={iconButton}
						aria-label='Up'
						tip='Up: before the one above it'
						disabled={props.index === 0}
						onClick={() => props.onMove!(props.index - 1)}
						data-fx-part-up
					>
						<Icon name='up' size={14} />
					</Button>
					<Button
						variant='bare'
						class={iconButton}
						aria-label='Down'
						tip='Down: after the one below it'
						disabled={props.index >= (props.count ?? 1) - 1}
						onClick={() => props.onMove!(props.index + 1)}
						data-fx-part-down
					>
						<Icon name='down' size={14} />
					</Button>
				</Show>
				<Show when={props.editable && props.onDuplicate}>
					<Button
						variant='bare'
						class={iconButton}
						aria-label='Duplicate'
						tip='Duplicate: a copy after it'
						onClick={() => props.onDuplicate!()}
						data-fx-part-duplicate
					>
						<Icon name='duplicate' size={14} />
					</Button>
				</Show>
				<Show when={props.editable}>
					<Button variant='bare' class={removeButton} onClick={props.onRemove} tip='Take this part away'>
						<Icon name='delete' size={14} />
					</Button>
				</Show>
			</div>
			<Show when={props.open}>
				<div class='grid gap-[3px] border-t border-border px-2 pt-1.5 pb-2'>
					<For each={TIMING}>
						{(field) => (
							<Show
								when={field === 'mark' && props.editable}
								fallback={
									<Field
										name={field}
										value={(props.part as unknown as Record<string, unknown>)[field]}
										editable={props.editable}
										onSet={(value) => (value === undefined ? props.onUnset([field]) : props.onSet([field], value))}
									/>
								}
							>
								<Label
									class={row}
									data-fx-field='mark'
									data-tip='Starts when the clip it is played with reaches this mark (at seconds after it): a spark with the blow'
								>
									<span class={`${rowName} truncate`}>mark</span>
									<Select
										size='sm'
										class='min-w-0 flex-1'
										wide={false}
										value={props.part.mark}
										none='The start of the effect'
										onValue={(value) => (value ? props.onSet(['mark'], value) : props.onUnset(['mark']))}
										options={[...new Set([...(props.markNames ?? []), ...(props.part.mark ? [props.part.mark] : [])])].map((name) => ({
											value: name,
											label: name
										}))}
									/>
								</Label>
							</Show>
						)}
					</For>
					<Show
						when={typeof body() === 'object' && body() !== null && !Array.isArray(body())}
						fallback={<Field name={kind()} value={body()} editable={props.editable} onSet={(value) => props.onSet([kind()], value ?? '')} />}
					>
						<div class={h3}>{FX_PART_KINDS[kind()]?.label ?? kind()}</div>
						<For each={Object.keys(body() as object)}>
							{(field) => (
								<Field
									name={field}
									part={kind()}
									value={(body() as Record<string, unknown>)[field]}
									editable={props.editable}
									onSet={(value, merge) => (value === undefined ? props.onUnset([kind(), field]) : props.onSet([kind(), field], value, merge))}
								/>
							)}
						</For>
						<Show when={props.editable}>
							<AddField onAdd={(field, value) => props.onSet([kind(), field], value)} />
						</Show>
					</Show>
				</div>
			</Show>
		</div>
	)
}

/**
 * A field of a part, by what its value is: a number, a colour, a switch, a word, a curve or a colour over a life (of a
 * field that may be one: `part` is the kind of part), or anything else as JSON. What is code is said to be
 */
function Field(props: { name: string; part?: string; value: unknown; editable: boolean; onSet: (value: unknown, merge?: boolean) => void }) {
	/** Whether it may go over a life, as a curve or a gradient */
	const overLife = () =>
		props.part ? (isCurveField(props.part, props.name) ? 'curve' : isGradientField(props.part, props.name) ? 'gradient' : undefined) : undefined
	/** What kind of field it is: the same while its value changes, so the field is not made again (its focus kept) */
	const kind = createMemo(() => {
		const value = props.value
		if (typeof value === 'function') return 'code'
		if (!props.editable) return 'shown'
		if (Array.isArray(value) && overLife() === 'curve' && isCurve(value)) return 'curve'
		// (a colour of numbers, `[1, 0.5, 0.1]`, is one colour: a gradient too)
		if (Array.isArray(value) && overLife() === 'gradient' && isGradient(value)) return 'gradient'
		if (typeof value === 'number') return 'number'
		if (typeof value === 'boolean') return 'switch'
		if (isHex(value)) return 'colour'
		return typeof value === 'string' || value === undefined ? 'word' : 'json'
	})
	const text = () => (props.value === undefined ? '' : typeof props.value === 'string' ? props.value : JSON.stringify(props.value))
	/** One number or colour made a curve or gradient over the life, the same all of it to start with */
	const overItsLife = () => (
		<Show when={overLife()}>
			<Button
				variant='bare'
				class={iconButton}
				aria-label={`${props.name} over a life`}
				tip='Over a life: keys of it from born to gone'
				onClick={() => props.onSet([props.value, props.value])}
				data-fx-over-life={props.name}
			>
				<Icon name='params' size={14} />
			</Button>
		</Show>
	)
	return (
		<Switch>
			<Match when={kind() === 'curve' || kind() === 'gradient'}>
				<div class='grid min-w-0' data-fx-field={props.name}>
					<span class='mb-0.5 text-muted-foreground'>{props.name}</span>
					<Show when={kind() === 'curve'} fallback={<GradientEditor name={props.name} value={props.value as Gradient} onSet={props.onSet} />}>
						<CurveEditor name={props.name} value={props.value as FxCurve} onSet={props.onSet} />
					</Show>
				</div>
			</Match>
			<Match when>
				<Label class={row} data-fx-field={props.name}>
					<span class={`${rowName} truncate`}>{props.name}</span>
					<Switch>
						<Match when={kind() === 'code'}>
							<span class='text-[12px] text-faint-foreground italic'>in code</span>
						</Match>
						<Match when={kind() === 'shown'}>
							<span class='truncate font-mono text-[11px] text-muted-foreground'>
								{props.value === undefined ? '–' : JSON.stringify(props.value)}
							</span>
						</Match>
						<Match when={kind() === 'number'}>
							<NumberField
								size='sm'
								class='w-[110px]'
								value={props.value as number}
								onValue={(next) => props.onSet(next)}
								onEmpty={() => props.onSet(undefined)}
							/>
							{overItsLife()}
						</Match>
						<Match when={kind() === 'switch'}>
							<Toggle on={props.value as boolean} onValue={(next) => props.onSet(next)} label={props.name} />
						</Match>
						<Match when={kind() === 'colour'}>
							<ColorField value={shortHex(props.value as string)} onCommit={(next) => props.onSet(next)} />
							{overItsLife()}
						</Match>
						<Match when={kind() === 'word' || kind() === 'json'}>
							<TextField
								size='sm'
								class='min-w-0 flex-1 font-mono'
								value={text()}
								placeholder='–'
								onChange={(event) => {
									const typed = event.currentTarget.value.trim()
									if (!typed) return props.onSet(undefined)
									if (kind() === 'word') return props.onSet(typed)
									try {
										props.onSet(JSON.parse(typed))
									} catch {
										// not JSON: the words as they were typed
										props.onSet(typed)
									}
								}}
							/>
						</Match>
					</Switch>
				</Label>
			</Match>
		</Switch>
	)
}

/** A field of its own added to a part: its name and its value, as JSON where it reads as JSON */
function AddField(props: { onAdd: (field: string, value: unknown) => void }) {
	const [field, setField] = createSignal('')
	const [value, setValue] = createSignal('')
	return (
		<form
			class={`${row} mt-1`}
			onSubmit={(event) => {
				event.preventDefault()
				const name = field().trim()
				if (!/^[a-z]\w*$/i.test(name)) return
				let parsed: unknown = value().trim()
				try {
					parsed = JSON.parse(value())
				} catch {
					// a word, as it is
				}
				props.onAdd(name, parsed)
				setField('')
				setValue('')
			}}
		>
			<TextField size='sm' class='w-[96px]' placeholder='field' value={field()} onValue={setField} data-fx-new-field />
			<TextField size='sm' class='min-w-0 flex-1 font-mono' placeholder='value' value={value()} onValue={setValue} data-fx-new-value />
			<Button variant='bare' class={iconButton} type='submit' tip='Add the field'>
				<Icon name='add' size={14} />
			</Button>
		</form>
	)
}

/**
 * The fields of the effect itself: whether it loops, how long, how it stops, how important, how far, about it
 *
 * @beta
 */
export function FxFields(props: { def: FxDef; editable: boolean; onSet: (field: string, value: unknown) => void }) {
	const number = (field: 'length' | 'fade' | 'priority' | 'range' | 'seed', label: string, about: string) => (
		<Label class={row} data-tip={about} data-fx-effect-field={field}>
			<span class={`${rowName} flex-1`}>{label}</span>
			<NumberField
				size='sm'
				class='w-[110px]'
				value={props.def[field]}
				placeholder='as it says'
				disabled={!props.editable}
				onValue={(value) => props.onSet(field, value)}
				onEmpty={() => props.onSet(field, undefined)}
			/>
		</Label>
	)
	return (
		<div class='grid gap-[3px]'>
			<Label class={row} data-fx-effect-field='loop'>
				<span class={`${rowName} flex-1`}>Over and over</span>
				<Toggle on={!!props.def.loop} disabled={!props.editable} onValue={(on) => props.onSet('loop', on || undefined)} label='Loop' />
			</Label>
			<div
				class={row}
				data-fx-effect-field='offset'
				data-tip='Where it plays from where it is played, in cells, up is y: over the top of a torch it is played on'
			>
				<span class={`${rowName} flex-1`}>Offset</span>
				{(['x', 'y', 'z'] as const).map((axis, i) => (
					<NumberField
						size='sm'
						class='w-[72px]'
						step={0.05}
						aria-label={`Offset ${axis}`}
						disabled={!props.editable}
						value={(Array.isArray(props.def.offset) ? props.def.offset[i] : undefined) ?? 0}
						onValue={(value) => {
							const now = (Array.isArray(props.def.offset) ? [...props.def.offset] : [0, 0, 0]) as [number, number, number]
							now[i] = value
							props.onSet('offset', now.every((n) => n === 0) ? undefined : now)
						}}
					/>
				))}
			</div>
			{number('length', 'Seconds long', 'As long as its parts when left out')}
			<Label class={row} data-fx-effect-field='stop'>
				<span class={`${rowName} flex-1`}>Stopped</span>
				<Select
					size='sm'
					class='w-[130px]'
					wide={false}
					disabled={!props.editable}
					value={props.def.stop ?? 'finish'}
					onValue={(value) => props.onSet('stop', value)}
					options={[
						{ value: 'finish', label: 'Lets it end' },
						{ value: 'fade', label: 'Fades out' },
						{ value: 'at-once', label: 'At once' }
					]}
				/>
			</Label>
			{number('fade', 'Fades over', 'Seconds, when stopped with a fade')}
			{number('priority', 'Priority', 'Higher stay when there are too many')}
			{number('range', 'Played within', 'Cells from what the camera looks at')}
			{number('seed', 'Seed', 'The same every time it plays, its particles too: a preview, a replay. Each play its own when empty')}
			<Label class={row} data-fx-effect-field='about'>
				<span class={rowName}>About</span>
				<TextField
					size='sm'
					class='min-w-0 flex-1'
					disabled={!props.editable}
					value={props.def.about ?? ''}
					onChange={(event) => props.onSet('about', event.currentTarget.value.trim() || undefined)}
				/>
			</Label>
			<Label class={row} data-fx-effect-field='tags'>
				<span class={rowName}>Words</span>
				<TextField
					size='sm'
					class='min-w-0 flex-1'
					disabled={!props.editable}
					placeholder='fire, magic'
					value={(props.def.tags ?? []).join(', ')}
					onChange={(event) => {
						const tags = event.currentTarget.value
							.split(',')
							.map((tag) => tag.trim())
							.filter(Boolean)
						props.onSet('tags', tags.length ? tags : undefined)
					}}
				/>
			</Label>
			<Show when={!props.editable}>
				<p class={note}>Take it into the game, or duplicate it, to change these.</p>
			</Show>
		</div>
	)
}
