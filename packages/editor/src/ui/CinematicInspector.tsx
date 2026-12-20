import { formatTime } from '@v12-engine/client/common'
import type { CinematicInspection, CinematicModelHost } from '#editor/editor/cinematicModel'
import { createMemo, createSignal, For, Index, type JSX, onCleanup, Show } from 'solid-js'
import type { Vec2 } from '@v12-engine/engine'
import { addStep, fieldOf, freeRefName, itemAt, keysOfRail, setMarker, setRef, setSelected } from '#editor/editor/cinematic'
import type { CinematicDef, LaneItem, PortraitRef, RefDef } from '@v12-engine/client'
import { isKey } from '@v12-engine/client/common'
import { SpeakerFace } from './PortraitPreview'
import type { LaneDef, LaneField } from '@v12-engine/client'
import type { EaseRegistry } from '@v12-engine/client'
import type { Ease } from '@v12-engine/client'
import type { FxDef, FxFile } from '@v12-engine/client'
import { FX_FILE, laidFile, PRESET_FX, readFxEntry } from '@v12-engine/client/common'
import { iconButton, labelButton, note, row, rowName } from './shared'
import { AssetNameField } from './AssetNameField'
import { Icon } from './icons'
import { CinematicFxFields } from './CinematicFxFields'
import { CinematicPinField } from './CinematicPinField'
import { GroupedFields } from './fieldGroups'
import { CinematicItemId, CinematicWholeField } from './CinematicItemCode'
import { lookAtFx } from '#editor/editor/cinematicFx'
import {
	Button,
	Collapsible,
	ColorField,
	Label,
	NumberField,
	Popover,
	type SearchOption,
	SearchSelect,
	Select,
	TextField,
	Toggle
} from '@v12-engine/client/kit'
import { cn } from '@v12-engine/client/kit'
import { OwnPiece } from '@v12-engine/client/kit'

/*
 * The Inspector of a cinematic (cinematic plan E3): what is selected in the Cinematic panel, field by field, in the
 * Inspector panel in the place of the map's selection (`editor.inspect`). An item's fields are its lane's
 * (`LaneEditor.fields`), drawn by their kind: a number, words, on or off, one of a few, a colour, a point of the map
 * (typed, or picked with a click), a unit by its name, a region or a view of the map, an ease as its curve, a camera's
 * shot as numbers or taken from the editor's view. With several selected of one kind of lane, the fields they share
 * are shown, `mixed` where they differ, and a value set is set on all of them, one step of the history. A marker
 * selected alone is its name, time, colour and whether it starts a section; nothing selected, the cinematic itself:
 * its name, and its refs (what it talks of by name: a unit of the map, a param, the unit a question of the game's
 * state answers, a region, a view, code), each made and changed here.
 *
 * Every change is an edit of `editor/cinematic.ts` the panel makes a step of the history, as the timeline's are.
 */

/** What every item selected has for a field: its value, or this where they differ */
const MIXED = Symbol('mixed')

/** The value every one of the items has for a field, or `MIXED` */
function shared(items: readonly LaneItem[], key: string): unknown {
	const first = fieldOf(items[0], key)
	const text = JSON.stringify(first)
	return items.every((item) => JSON.stringify(fieldOf(item, key)) === text) ? first : MIXED
}

const DEGREES = 180 / Math.PI

/** A curve as a line in a box of `size`, for the ease picker: how far along the move is (up) as the time goes (across) */
export function easePath(ease: Ease, size = 40, pad = 6): string {
	const inner = size - pad * 2
	const points: string[] = []
	for (let i = 0; i <= 32; i++) {
		const t = i / 32
		const v = ease(t)
		points.push(`${(pad + t * inner).toFixed(1)},${(size - pad - v * inner).toFixed(1)}`)
	}
	return `M${points.join(' L')}`
}

/** An ease drawn as its curve */
function Curve(props: { ease: Ease; size?: number; class?: string }) {
	const size = () => props.size ?? 40
	return (
		<svg viewBox={`0 0 ${size()} ${size()}`} width={size()} height={size()} class={cn('shrink-0 overflow-visible', props.class)} aria-hidden='true'>
			<rect x='0.5' y='0.5' width={size() - 1} height={size() - 1} rx='3' class='fill-black/20 stroke-white/10' />
			<path d={easePath(props.ease, size())} class='fill-none stroke-accent' stroke-width='1.6' data-ease-curve />
		</svg>
	)
}

/**
 * An ease picked by its curve (cinematic plan E3): the one named, drawn, and a popover of every one registered (the
 * client's own and the game's, `GameView.cinematics.eases`) as curves to click. Straight (`linear`) when none is named
 *
 * @internal
 */
export function EaseField(props: { value: string | undefined; mixed?: boolean; eases: EaseRegistry; onValue: (ease: string | undefined) => void }) {
	const [open, setOpen] = createSignal(false)
	const name = () => (props.mixed ? 'mixed' : (props.value ?? 'linear'))
	return (
		<Popover
			open={open()}
			onOpen={setOpen}
			placement='left-start'
			trigger={
				<Button
					variant='bare'
					class={cn(labelButton, 'h-auto flex-1 py-1')}
					data-ease-field={name()}
					tip='How the move is eased: click to pick another'
				>
					<Curve ease={props.eases.of(props.mixed ? 'linear' : props.value)} size={28} />
					<span class='truncate'>{name()}</span>
				</Button>
			}
		>
			<div class='grid max-h-[340px] w-[300px] grid-cols-4 gap-1 overflow-auto p-1' data-ease-picker>
				<For each={props.eases.names()}>
					{(each) => (
						<Button
							variant='bare'
							class={cn(
								labelButton,
								'h-auto flex-col items-center gap-0.5 px-1 py-1 text-[11px]',
								each === (props.value ?? 'linear') && !props.mixed && 'ring-1 ring-accent'
							)}
							data-ease={each}
							tip={each}
							onClick={() => {
								props.onValue(each === 'linear' ? undefined : each)
								setOpen(false)
							}}
						>
							<Curve ease={props.eases.of(each)} size={40} />
							<span class='w-full truncate text-center'>{each}</span>
						</Button>
					)}
				</For>
			</div>
		</Popover>
	)
}

/** The kinds a ref may be, with what each says */
const REF_KINDS: { value: string; label: string; hint: string }[] = [
	{ value: 'name', label: 'A unit of the map', hint: 'Placed on the map and named there' },
	{ value: 'param', label: 'A param', hint: 'What the cinematic is handed as it is played' },
	{ value: 'query', label: 'A question', hint: 'The unit that answers it as the clip plays: of a type, whose, nearest something' },
	{ value: 'region', label: 'A region', hint: 'Its middle' },
	{ value: 'camera', label: 'A view', hint: 'A camera of the map, by its name' },
	{ value: 'code', label: 'Code', hint: 'A resolver of the game’s, by its name (the view’s cinematic entry’s resolve)' }
]

/** What kind a ref is */
const refKind = (ref: RefDef): string => Object.keys(ref)[0]

/** A ref made of a kind, with what it had of that kind kept where it was one */
function refOf(kind: string, was?: RefDef): RefDef {
	if (was && refKind(was) === kind) return was
	if (kind === 'query') return { query: {} }
	return { [kind]: '' } as RefDef
}

/** The names a cinematic finds units by, for a unit field: those on the map, its refs and params of units */
function unitOptions(editor: CinematicModelHost, def: CinematicDef | undefined): SearchOption[] {
	const out: SearchOption[] = []
	for (const name of Object.keys(def?.refs ?? {})) out.push({ value: name, label: name, detail: 'ref' })
	for (const [name, param] of Object.entries(def?.params ?? {})) if (param.kind === 'unit') out.push({ value: name, label: name, detail: 'param' })
	const seen = new Set(out.map((option) => option.value))
	for (const object of editor.map.objects)
		if (object.name && !seen.has(object.name)) {
			seen.add(object.name)
			out.push({ value: object.name, label: object.name, detail: object.type })
		}
	return out
}

/** The effects an item may play, for an effect field: the game's, then the ready-made ones it has not taken */
function fxOptions(editor: CinematicModelHost): SearchOption[] {
	editor.changes.of('files')
	const game = editor.view.fx?.defs ?? {}
	const words = (effect: FxDef) => [effect.about ?? '', ...(effect.tags ?? [])].join(' ')
	return [
		...Object.keys(game)
			.sort()
			.map((name) => ({ value: name, label: name, detail: 'Game', words: words(game[name]) })),
		...Object.entries(PRESET_FX)
			.filter(([name]) => !(name in game))
			.map(([name, effect]) => ({ value: name, label: name, detail: 'Ready-made', words: words(effect as FxDef) }))
	]
}

/**
 * A ready-made effect the game has not taken, taken into its `fx.json` under its own name (`{ extends }`): played in the
 * preview and in the game. A step of the history (of the change being made, when there is one)
 */
function takePreset(editor: CinematicModelHost, name: string): void {
	const laid = laidFile(editor.view, FX_FILE)
	const before: FxFile = laid?.file ?? {}
	const after: FxFile = { ...before, [name]: readFxEntry({ extends: name }, name) }
	const put = (file: FxFile) => {
		editor.takeFile(FX_FILE, file)
		void editor.files.write(FX_FILE.name, FX_FILE.text(file))
	}
	editor.history.step({ name: `Take the effect ${name}`, do: () => put(after), undo: () => put(before) })
	if (!laid?.read) editor.say(`${name} is played here: for the game to play it too, its view lays fx.json (layFiles)`)
}

/**
 * A ref made or changed from fields: its kind, then what that kind asks for
 *
 * @internal
 */
export function RefEditor(props: { editor: CinematicModelHost; def: CinematicDef; value: RefDef; onValue: (ref: RefDef) => void }) {
	const kind = () => refKind(props.value)
	const query = () => (props.value as { query: Record<string, unknown> }).query ?? {}
	const setQuery = (key: string, value: unknown) => {
		const next = { ...query() }
		if (value === undefined || value === '') delete next[key]
		else next[key] = value
		props.onValue({ query: next } as RefDef)
	}
	const names = (list: readonly { name?: string }[]) => list.flatMap((each) => (each.name ? [{ value: each.name, label: each.name }] : []))
	const refNames = () => Object.keys(props.def.refs ?? {}).map((name) => ({ value: name, label: name }))
	const text = (key: string) => (props.value as Record<string, string>)[key] ?? ''
	return (
		<div class='grid gap-1' data-ref-editor={kind()}>
			<div class={row}>
				<span class={rowName}>Is</span>
				<Select
					size='sm'
					class='flex-1'
					aria-label='What kind of ref'
					data-ref-kind
					value={kind()}
					options={REF_KINDS.map(({ value, label }) => ({ value, label }))}
					onValue={(next) => props.onValue(refOf(next, props.value))}
				/>
			</div>
			<Show when={kind() === 'name'}>
				<div class={row}>
					<span class={rowName}>Named</span>
					<SearchSelect
						size='sm'
						class='flex-1'
						aria-label='Named on the map'
						value={text('name')}
						options={props.editor.map.objects.flatMap((object) =>
							object.name ? [{ value: object.name, label: object.name, detail: object.type }] : []
						)}
						onValue={(name) => props.onValue({ name })}
						placeholder='A unit named on the map'
					/>
				</div>
			</Show>
			<Show when={kind() === 'param'}>
				<div class={row}>
					<span class={rowName}>Param</span>
					<Select
						size='sm'
						class='flex-1'
						aria-label='The param'
						value={text('param') || undefined}
						options={Object.keys(props.def.params ?? {}).map((name) => ({ value: name, label: name }))}
						placeholder='The cinematic has no params'
						onValue={(param) => props.onValue({ param })}
					/>
				</div>
			</Show>
			<Show when={kind() === 'region'}>
				<div class={row}>
					<span class={rowName}>Region</span>
					<Select
						searchable
						size='sm'
						class='flex-1'
						aria-label='The region'
						value={text('region') || undefined}
						options={names(props.editor.map.regions)}
						onValue={(region) => props.onValue({ region })}
					/>
				</div>
			</Show>
			<Show when={kind() === 'camera'}>
				<div class={row}>
					<span class={rowName}>View</span>
					<Select
						searchable
						size='sm'
						class='flex-1'
						aria-label='The view'
						value={text('camera') || undefined}
						options={names(props.editor.map.cameras)}
						onValue={(camera) => props.onValue({ camera })}
					/>
				</div>
			</Show>
			<Show when={kind() === 'code'}>
				<div class={row}>
					<span class={rowName}>Resolver</span>
					<TextField
						size='sm'
						class='flex-1'
						aria-label='The resolver'
						value={text('code')}
						placeholder='Its name in the view’s cinematic entry'
						onChange={(event) => props.onValue({ code: event.currentTarget.value.trim() })}
					/>
				</div>
			</Show>
			<Show when={kind() === 'query'}>
				<div class={row}>
					<span class={rowName}>Of type</span>
					<SearchSelect
						size='sm'
						class='flex-1'
						aria-label='Of type'
						value={(query().type as string | undefined) ?? ''}
						none='Any'
						options={props.editor.registry.units.all().map((unit) => ({ value: unit.id, label: unit.name ?? unit.id, detail: unit.id }))}
						onValue={(type) => setQuery('type', type || undefined)}
					/>
				</div>
				<div class={row}>
					<span class={rowName}>Whose</span>
					<Select
						searchable
						size='sm'
						class='flex-1'
						aria-label='Whose'
						data-query-owner
						none='Anyone’s'
						value={query().owner === undefined ? undefined : String(query().owner)}
						options={[
							{ value: 'me', label: 'The player’s' },
							{ value: 'enemy', label: 'An enemy’s' },
							...props.editor.map.players.map((player) => ({ value: String(player.id), label: player.name ?? `Player ${player.id}` }))
						]}
						onValue={(owner) => setQuery('owner', owner === '' ? undefined : owner === 'me' || owner === 'enemy' ? owner : Number(owner))}
					/>
				</div>
				<div class={row}>
					<span class={rowName}>Near</span>
					<Select
						searchable
						size='sm'
						class='flex-1'
						aria-label='Near'
						data-query-near
						none='Anywhere'
						value={typeof query().near === 'string' ? (query().near as string) : undefined}
						options={refNames()}
						onValue={(near) => setQuery('near', near || undefined)}
					/>
				</div>
				<Show when={query().near !== undefined}>
					<div class={row}>
						<span class={rowName}>Within</span>
						<NumberField
							size='sm'
							class='flex-1'
							aria-label='Within'
							value={typeof query().within === 'number' ? (query().within as number) : undefined}
							onValue={(within) => setQuery('within', within)}
							onEmpty={() => setQuery('within', undefined)}
						/>
					</div>
					<div class={row}>
						<span class={rowName}>Nearest</span>
						<Toggle on={!!query().nearest} label='The one nearest it' onValue={(on) => setQuery('nearest', on || undefined)} />
					</div>
				</Show>
				<div class={row}>
					<span class={rowName}>Named</span>
					<TextField
						size='sm'
						class='flex-1'
						aria-label='Named'
						value={(query().name as string | undefined) ?? ''}
						placeholder='A name the map or the rules gave it'
						onChange={(event) => setQuery('name', event.currentTarget.value.trim() || undefined)}
					/>
				</div>
			</Show>
		</div>
	)
}

/** A camera key's view: a shot by numbers (and from the editor's view), a view of the map by name, or a rail along a path */
function CameraValue(props: { inspection: CinematicInspection; value: unknown; set: (value: unknown, merge?: string) => void }) {
	const value = () => (props.value && typeof props.value === 'object' ? (props.value as Record<string, unknown>) : {})
	const mode = () => (typeof value().view === 'string' ? 'view' : typeof value().rail === 'string' ? 'rail' : 'shot')
	const { editor } = props.inspection
	const number = (key: string) => (typeof value()[key] === 'number' ? (value()[key] as number) : undefined)
	const setNumber = (key: string, n: number | undefined) => {
		const next = { ...value() }
		if (n === undefined) delete next[key]
		else next[key] = n
		props.set(next, `camera.${key}`)
	}
	const angle = (key: string, label: string, hint: string) => (
		<Label class='grid gap-0.5'>
			<span class='text-[11px] text-muted-foreground'>{label}</span>
			<NumberField
				size='sm'
				steppers={false}
				data-tip={hint}
				aria-label={label}
				data-shot={key}
				step={1}
				value={number(key) === undefined ? undefined : Math.round(number(key)! * DEGREES * 10) / 10}
				onValue={(degrees) => setNumber(key, degrees / DEGREES)}
			/>
		</Label>
	)
	const plain = (key: string, label: string, hint: string, step = 0.5, optional = false) => (
		<Label class='grid gap-0.5'>
			<span class='text-[11px] text-muted-foreground'>{label}</span>
			<NumberField
				size='sm'
				steppers={false}
				data-tip={hint}
				aria-label={label}
				data-shot={key}
				step={step}
				value={number(key) === undefined ? undefined : Math.round(number(key)! * 100) / 100}
				onValue={(n) => setNumber(key, n)}
				onEmpty={optional ? () => setNumber(key, undefined) : undefined}
			/>
		</Label>
	)
	return (
		<div class='grid gap-1.5' data-camera-value={mode()}>
			<div class={row}>
				<span class={rowName}>View</span>
				<Select
					searchable
					size='sm'
					class='flex-1'
					aria-label='What the key is'
					value={mode()}
					options={[
						{ value: 'shot', label: 'A shot' },
						{ value: 'view', label: 'A view of the map' },
						{ value: 'rail', label: 'A rail along a path' }
					]}
					onValue={(next) => {
						if (next === mode()) return
						const shot = props.inspection.viewShot()
						if (next === 'shot') props.set(shot)
						else if (next === 'view') props.set({ view: editor.map.cameras[0]?.name ?? '' })
						else props.set({ rail: editor.map.paths[0]?.name ?? '', distance: shot.distance, pitch: shot.pitch, yaw: 'along' })
					}}
				/>
			</div>
			<Show when={mode() === 'shot'}>
				<div class='grid grid-cols-4 gap-1'>
					{plain('x', 'X', 'Where it looks on the ground, across')}
					{plain('z', 'Z', 'Where it looks on the ground, along')}
					{plain('distance', 'Distance', 'How far the camera is from what it looks at')}
					{plain('height', 'Height', 'The point looked at above the ground', 0.5, true)}
					{angle('yaw', 'Yaw °', 'Which way it faces, round')}
					{angle('pitch', 'Pitch °', 'How steeply it looks down')}
					{angle('roll', 'Roll °', 'The horizon tilted')}
					{plain('fov', 'Lens °', 'How wide the lens sees (34 the game’s)', 1, true)}
				</div>
				<div class='flex gap-1'>
					<Button
						variant='bare'
						class={cn(labelButton, 'flex-1 justify-center')}
						data-set-from-view
						tip='This key where the editor’s view looks now: fly there, then press'
						onClick={() => props.set({ ...props.inspection.viewShot() })}
					>
						<Icon name='camera' size={14} /> Set from view
					</Button>
					<Button
						variant='bare'
						class={cn(labelButton, 'flex-1 justify-center')}
						data-look-through
						tip='The editor’s view as this key: fly from there and Set from view again'
						onClick={() => {
							const shot = value()
							if (typeof shot.x !== 'number') return
							editor.camera.setPose(shot as never)
						}}
					>
						<Icon name='shown' size={14} /> Look through
					</Button>
				</div>
			</Show>
			<Show when={mode() === 'view'}>
				<div class={row}>
					<span class={rowName}>Of the map</span>
					<Select
						searchable
						size='sm'
						class='flex-1'
						aria-label='The view'
						value={(value().view as string) || undefined}
						options={editor.map.cameras.map((camera) => ({ value: camera.name, label: camera.name }))}
						placeholder='The map has no views'
						onValue={(view) => props.set({ view })}
					/>
				</div>
			</Show>
			<Show when={mode() === 'rail'}>
				<div class={row}>
					<span class={rowName}>Path</span>
					<Select
						searchable
						size='sm'
						class='flex-1'
						aria-label='The path'
						value={(value().rail as string) || undefined}
						options={editor.map.paths.map((path) => ({ value: path.name, label: path.name }))}
						onValue={(rail) => props.set({ ...value(), rail })}
					/>
				</div>
				<div class={row}>
					<span class={rowName}>Smooth</span>
					<Toggle
						on={!!value().smooth}
						label='Round the path’s bends: turn over a curve, not at once at each point'
						data-rail-smooth
						onValue={(on) => {
							const next = { ...value() }
							if (on) next.smooth = true
							else delete next.smooth
							props.set(next, 'camera.smooth')
						}}
					/>
				</div>
				<Show when={!!value().smooth}>
					<div class={row}>
						<span class={rowName}>Turn within</span>
						<NumberField
							size='sm'
							class='flex-1'
							steppers={false}
							data-tip='How far before and after each point the turn starts and ends, in units (no more than half of either leg). Empty: as wide as the legs allow'
							aria-label='Turn within'
							data-rail-turn
							step={0.5}
							placeholder='As wide as it goes'
							value={typeof value().smooth === 'number' ? (value().smooth as number) : undefined}
							onValue={(n) => props.set({ ...value(), smooth: n > 0 ? n : true }, 'camera.smooth')}
							onEmpty={() => props.set({ ...value(), smooth: true }, 'camera.smooth')}
						/>
					</div>
				</Show>
				<div class='grid grid-cols-4 gap-1'>
					{plain('from', 'From', '0 the path’s start, 1 its end', 0.05, true)}
					{plain('to', 'To', '0 the path’s start, 1 its end', 0.05, true)}
					{plain('distance', 'Distance', 'How far the camera is from the path')}
					{angle('pitch', 'Pitch °', 'How steeply it looks down')}
				</div>
				<Button
					variant='bare'
					class={cn(labelButton, 'justify-center')}
					data-rail-keys
					tip='The rail as keys, one where each straight and each bend of the path starts and ends, to change one by one (a bend’s handles too): until the key after it, as the rail runs'
					disabled={props.inspection.selection().items.length !== 1 || !editor.map.paths.some((path) => path.name === value().rail)}
					onClick={() =>
						props.inspection.edit(
							'Keys of the rail',
							(def, selection) =>
								keysOfRail(def, selection.items[0], {
									path: (name) => editor.map.paths.find((path) => path.name === name)?.points,
									eases: props.inspection.eases()
								}) ?? { def, selection }
						)
					}
				>
					<Icon name='split' size={14} /> Make keys of it
				</Button>
			</Show>
		</div>
	)
}

/** CSS words for a colour kept as `[r, g, b]` */
const hexOf = (value: unknown): string => {
	if (typeof value === 'string') return value
	if (Array.isArray(value) && value.length === 3)
		return `#${value
			.map((n) =>
				Math.round(Math.min(1, Math.max(0, Number(n))) * 255)
					.toString(16)
					.padStart(2, '0')
			)
			.join('')}`
	return '#ffffff'
}
const rgbOf = (hex: string): [number, number, number] => {
	const digits = /^#?([0-9a-f]{6})$/i.exec(hex)?.[1] ?? 'ffffff'
	return [0, 2, 4].map((i) => Math.round((parseInt(digits.slice(i, i + 2), 16) / 255) * 1000) / 1000) as [number, number, number]
}

/** One field of the items selected, drawn by its kind */
function ItemField(props: { inspection: CinematicInspection; field: LaneField; items: readonly LaneItem[] }) {
	const { editor } = props.inspection
	const value = createMemo(() => shared(props.items, props.field.key))
	const mixed = () => value() === MIXED
	const label = () => props.field.label ?? props.field.key
	const set = (next: unknown, merge?: string) =>
		props.inspection.edit(
			`${label()} of the cinematic`,
			(def, selection) => setSelected(def, selection, props.field.key, next, { locked: props.inspection.locked() }),
			merge
		)
	const clear = () => (props.field.optional ? set(undefined) : undefined)
	const shown = () => (mixed() ? undefined : value())
	const text = (v: unknown) => (v === undefined ? '' : typeof v === 'string' ? v : JSON.stringify(v))
	const control = (): JSX.Element => {
		const { kind } = props.field
		switch (kind) {
			case 'steps':
				return <StepsField inspection={props.inspection} field={props.field} items={props.items} />
			case 'number':
			case 'seconds':
				return (
					<NumberField
						size='sm'
						class='flex-1'
						aria-label={label()}
						placeholder={mixed() ? 'mixed' : props.field.optional ? 'as it is' : undefined}
						step={props.field.step ?? (kind === 'seconds' ? 0.1 : 0.1)}
						min={props.field.min ?? (kind === 'seconds' ? 0 : undefined)}
						max={props.field.max}
						value={typeof shown() === 'number' ? (shown() as number) : undefined}
						onValue={(n) => set(n, `field.${props.field.key}`)}
						onEmpty={clear}
					/>
				)
			case 'toggle':
				return (
					<Toggle
						on={!!shown()}
						label={mixed() ? `${label()} (mixed)` : label()}
						onValue={(on) => set(on || (props.field.optional ? undefined : false))}
					/>
				)
			case 'choice':
				return (
					<Select
						size='sm'
						class='flex-1'
						aria-label={label()}
						placeholder={mixed() ? 'mixed' : undefined}
						none={props.field.optional ? 'None' : undefined}
						value={typeof shown() === 'string' ? (shown() as string) : undefined}
						options={(props.field.options ?? []).map((option) => ({ value: option, label: option }))}
						onValue={(next) => set(next === '' ? undefined : next)}
					/>
				)
			case 'ease':
				return (
					<EaseField
						value={typeof shown() === 'string' ? (shown() as string) : undefined}
						mixed={mixed()}
						eases={props.inspection.eases()}
						onValue={(ease) => set(ease)}
					/>
				)
			case 'color':
				return (
					<div class='flex flex-1 items-center gap-1'>
						<ColorField
							class='flex-1'
							value={hexOf(shown())}
							onCommit={(hex) => set(props.field.rgb ? rgbOf(hex) : hex)}
							onValue={(hex) => set(props.field.rgb ? rgbOf(hex) : hex, `field.${props.field.key}`)}
						/>
						<Show when={props.field.optional && shown() !== undefined}>
							<Button variant='bare' class={iconButton} aria-label={`No ${label()}`} tip='Take it away' onClick={clear}>
								<Icon name='close' size={13} />
							</Button>
						</Show>
					</div>
				)
			case 'unit':
			case 'speaker': {
				const options = () => {
					const list =
						kind === 'speaker'
							? Object.entries(editor.view.cinematics?.speakers ?? {}).map(([id, speaker]) => ({ value: id, label: speaker.name ?? id, detail: id }))
							: unitOptions(editor, props.inspection.def())
					const now = shown()
					return typeof now === 'string' && now && !list.some((option) => option.value === now)
						? [{ value: now, label: now, detail: kind === 'unit' ? 'not on the map' : 'not a speaker' }, ...list]
						: list
				}
				return (
					<SearchSelect
						size='sm'
						class='flex-1'
						aria-label={label()}
						value={typeof shown() === 'string' ? (shown() as string) : ''}
						none={props.field.optional ? 'None' : undefined}
						placeholder={mixed() ? 'mixed' : kind === 'unit' ? 'A unit by its name' : 'Who says it'}
						options={options()}
						onValue={(name) => set(name || (props.field.optional ? undefined : ''))}
					/>
				)
			}
			case 'fx': {
				const options = () => {
					const list = fxOptions(editor)
					const now = shown()
					return typeof now === 'string' && now && !list.some((option) => option.value === now)
						? [{ value: now, label: now, detail: 'Not in the game' }, ...list]
						: list
				}
				// the one pointed at in the list played once for a look, where the item plays (a point of its), else where the view looks
				let stopLook: (() => void) | undefined
				const look = (name: string | undefined) => {
					stopLook?.()
					stopLook = undefined
					if (!name) return
					const item = props.items[0] as unknown as Record<string, unknown> | undefined
					const at = Object.values(item ?? {}).find(
						(value): value is Vec2 =>
							!!value && typeof value === 'object' && typeof (value as Vec2).x === 'number' && typeof (value as Vec2).z === 'number'
					)
					stopLook = lookAtFx(editor, name, { at })
				}
				onCleanup(() => stopLook?.())
				const pick = (name: string) => {
					look(undefined)
					const next = name || (props.field.optional ? undefined : '')
					if (!next || next in (editor.view.fx?.defs ?? {}) || !(next in PRESET_FX)) return set(next)
					// a ready-made one: taken into the game with it, one step
					editor.history.begin(`${label()} of the cinematic`)
					try {
						takePreset(editor, next)
						set(next)
					} finally {
						editor.history.commit()
					}
				}
				return (
					<SearchSelect
						size='sm'
						class='flex-1'
						aria-label={label()}
						value={typeof shown() === 'string' ? (shown() as string) : ''}
						none={props.field.optional ? 'None' : undefined}
						placeholder={mixed() ? 'mixed' : 'An effect, or a name of the code’s'}
						free='Of the code'
						options={options()}
						onValue={pick}
						onHighlight={look}
					/>
				)
			}
			case 'sound':
			case 'music':
			case 'video':
				return (
					<AssetNameField
						editor={editor}
						kind={kind}
						label={label()}
						value={typeof shown() === 'string' ? (shown() as string) : undefined}
						optional={props.field.optional}
						mixed={mixed()}
						onValue={(name) => set(name ?? (props.field.optional ? undefined : ''))}
					/>
				)
			case 'region':
			case 'camera': {
				const list = kind === 'region' ? editor.map.regions : editor.map.cameras
				return (
					<Select
						searchable
						size='sm'
						class='flex-1'
						aria-label={label()}
						none={props.field.optional ? 'None' : undefined}
						value={typeof shown() === 'string' ? (shown() as string) : undefined}
						options={list.map((each) => ({ value: each.name, label: each.name }))}
						onValue={(name) => set(name || undefined)}
					/>
				)
			}
			case 'point': {
				const point = () => (shown() && typeof shown() === 'object' ? (shown() as Vec2) : undefined)
				return (
					<div class='flex flex-1 items-center gap-1' data-field-point={props.field.key}>
						<Show
							when={typeof shown() !== 'string'}
							fallback={<TextField size='sm' class='flex-1' value={shown() as string} onChange={(e) => set(e.currentTarget.value.trim())} />}
						>
							<NumberField
								size='sm'
								class='w-0 flex-1'
								steppers={false}
								aria-label={`${label()} x`}
								value={point()?.x}
								onValue={(x) => set({ x, z: point()?.z ?? 0 }, `field.${props.field.key}`)}
							/>
							<NumberField
								size='sm'
								class='w-0 flex-1'
								steppers={false}
								aria-label={`${label()} z`}
								value={point()?.z}
								onValue={(z) => set({ x: point()?.x ?? 0, z }, `field.${props.field.key}`)}
							/>
						</Show>
						<Button
							variant='bare'
							class={iconButton}
							aria-label={`${label()}: pick on the map`}
							tip='Pick it on the map with a click'
							onClick={() => props.inspection.pickPoint((at) => set({ x: Math.round(at.x * 100) / 100, z: Math.round(at.z * 100) / 100 }))}
						>
							<Icon name='locate' size={14} />
						</Button>
					</div>
				)
			}
			case 'ref': {
				const ref = () => (shown() && typeof shown() === 'object' ? (shown() as RefDef) : undefined)
				return (
					<div class='grid flex-1 gap-1'>
						<Show
							when={ref()}
							fallback={
								<div class='flex gap-1'>
									<SearchSelect
										size='sm'
										class='flex-1'
										aria-label={label()}
										value={typeof shown() === 'string' ? (shown() as string) : ''}
										placeholder={mixed() ? 'mixed' : 'A unit by its name'}
										options={unitOptions(editor, props.inspection.def())}
										onValue={(name) => set(name)}
									/>
									<Button
										variant='bare'
										class={iconButton}
										aria-label='Make it a ref here'
										tip='Find it another way: by a question of the game…'
										onClick={() => set({ query: {} })}
									>
										<Icon name='params' size={14} />
									</Button>
								</div>
							}
						>
							{(made) => <RefEditor editor={editor} def={props.inspection.def()!} value={made()} onValue={(next) => set(next)} />}
						</Show>
					</div>
				)
			}
			case 'camera':
				return null
			default:
				return (
					<TextField
						size='sm'
						class='flex-1'
						aria-label={label()}
						data-field-text={props.field.key}
						placeholder={mixed() ? 'mixed' : kind === 'data' || kind === 'points' ? 'JSON' : undefined}
						value={mixed() ? '' : text(shown())}
						onChange={(event) => {
							const typed = event.currentTarget.value
							if (kind === 'data' || kind === 'points') {
								try {
									set(typed.trim() ? JSON.parse(typed) : undefined)
								} catch {
									editor.say(`${label()} is JSON: ${typed}`)
								}
							} else set(typed || (props.field.optional ? undefined : ''))
						}}
					/>
				)
		}
	}
	return (
		<Show
			when={props.field.kind !== 'camera'}
			fallback={
				<Show when={!mixed()} fallback={<p class={note}>The views of the keys differ: select one to change it</p>}>
					<CameraValue inspection={props.inspection} value={shown()} set={(next, merge) => set(next, merge)} />
				</Show>
			}
		>
			<div class={cn(row, props.field.kind === 'ref' && 'items-start')} data-tip={props.field.hint} data-field={props.field.key}>
				<span class={rowName}>{label()}</span>
				{control()}
			</div>
			{/* an effect's knobs and the way to it, under it */}
			<Show when={props.field.kind === 'fx' && !mixed() && typeof shown() === 'string' && (shown() as string)}>
				{(name) => <CinematicFxFields inspection={props.inspection} field={props.field} items={props.items} name={name()} />}
			</Show>
		</Show>
	)
}

/**
 * A list of steps (a sequence's, a step's `together`): each by the fields of a step (`LaneField.fields`), the first's
 * order changed, one taken away; one more added (at the top of the list, what the item itself does becomes the first)
 */
function StepsField(props: { inspection: CinematicInspection; field: LaneField; items: readonly LaneItem[] }) {
	const list = createMemo(() => {
		const now = shared(props.items, props.field.key)
		return Array.isArray(now) ? (now as Record<string, unknown>[]) : []
	})
	const set = (next: unknown[] | undefined, words: string) =>
		props.inspection.edit(words, (def, selection) => setSelected(def, selection, props.field.key, next, { locked: props.inspection.locked() }))
	const move = (from: number, to: number) => {
		const next = [...list()]
		next.splice(to, 0, ...next.splice(from, 1))
		set(next, 'Move a step of the cinematic')
	}
	const add = () =>
		props.field.key === 'steps'
			? props.inspection.edit('Add a step to the cinematic', (def, selection) => addStep(def, selection, { locked: props.inspection.locked() }))
			: set([...list(), {}], 'Add a step to the cinematic')
	// one object a field, whatever the edit: what is being typed in is not made anew under the typing
	const made = new Map<string, LaneField>()
	const fieldsOfStep = (step: Record<string, unknown>, at: number) =>
		(props.field.fields?.() ?? [])
			.filter((field) => !field.when || field.when(step as unknown as LaneItem))
			.map((field) => {
				const key = `${props.field.key}.${at}.${field.key}`
				let one = made.get(key)
				if (!one) made.set(key, (one = { ...field, key }))
				return one
			})
	return (
		<div class='grid flex-1 gap-1' data-cinematic-steps={props.field.key}>
			{/* by place, not by step: an edit makes the step anew, and the row stays as it is */}
			<Index each={list()}>
				{(step, at) => (
					<Collapsible.Root class='rounded border border-white/10 p-1' defaultOpen data-cinematic-step={at}>
						<div class='flex items-center gap-1'>
							<Collapsible.Trigger class='flex-1 truncate text-left'>
								{at + 1}. {String(step().unit ?? '')}{' '}
								{String(step().order ?? step().clip ?? (step().kill ? 'killed' : step().spawn ? 'put down' : step().together ? 'together' : ''))}
							</Collapsible.Trigger>
							<Button variant='bare' class={iconButton} aria-label='Earlier' tip='Earlier' disabled={at === 0} onClick={() => move(at, at - 1)}>
								<Icon name='up' size={13} />
							</Button>
							<Button
								variant='bare'
								class={iconButton}
								aria-label='Later'
								tip='Later'
								disabled={at === list().length - 1}
								onClick={() => move(at, at + 1)}
							>
								<Icon name='down' size={13} />
							</Button>
							<Button
								variant='bare'
								class={iconButton}
								aria-label='Take the step away'
								tip='Take it away'
								onClick={() =>
									set(
										list().filter((_, i) => i !== at),
										'Take a step of the cinematic away'
									)
								}
							>
								<Icon name='close' size={13} />
							</Button>
						</div>
						<Collapsible.Content>
							<GroupedFields fields={fieldsOfStep(step(), at)} group={(field) => field.group}>
								{(field) => <ItemField inspection={props.inspection} field={field} items={props.items} />}
							</GroupedFields>
						</Collapsible.Content>
					</Collapsible.Root>
				)}
			</Index>
			<Button size='sm' data-cinematic-add-step onClick={add}>
				{list().length ? 'Add a step' : 'Make a sequence'}
			</Button>
		</div>
	)
}

/** The fields the items selected all have: their lane's, those that say they are for every one of them */
function fieldsOf(lane: LaneDef | undefined, items: readonly LaneItem[]): LaneField[] {
	return ((lane?.editor?.fields ?? []) as LaneField[]).filter((field) => items.every((item) => !field.when || field.when(item)))
}

/** The refs of the cinematic, each made and changed from fields, with one more to add */
/**
 * A line's face (DL1): the speaker's look's, or one of its own, a unit on the map by its name (or a ref of the
 * cinematic) or a unit type for someone not on it; and who says it, live and talking in its mood, as the game's
 * portrait box shows them while the line is said
 */
function DialogLineFace(props: { inspection: CinematicInspection; item: LaneItem }) {
	const { editor } = props.inspection
	const line = () => props.item as unknown as { speaker?: string; portrait?: PortraitRef; emotion?: string }
	const face = () => {
		const portrait = line().portrait
		return typeof portrait === 'object' ? portrait : undefined
	}
	const set = (portrait: PortraitRef | undefined) =>
		props.inspection.edit('The line’s face', (def, selection) =>
			setSelected(def, selection, 'portrait', portrait, { locked: props.inspection.locked() })
		)
	const types = () => editor.registry.units.all().map((unit) => ({ value: unit.id, label: unit.name ?? unit.id, detail: unit.id }))
	return (
		<div class='mt-2 grid gap-0.5' data-dialog-face>
			<p class='text-[13px] font-semibold'>Face</p>
			<div class={row}>
				<span class={rowName}>A unit</span>
				<SearchSelect
					size='sm'
					class='flex-1'
					aria-label='The face of a unit'
					value={typeof face()?.unit === 'string' ? (face()!.unit as string) : ''}
					none='The speaker’s'
					placeholder='The speaker’s'
					options={unitOptions(editor, props.inspection.def())}
					onValue={(unit) => set(unit ? { ...face(), unit, type: undefined } : face()?.type ? { ...face(), unit: undefined } : undefined)}
				/>
			</div>
			<div class={row}>
				<span class={rowName}>Or a type</span>
				<SearchSelect
					size='sm'
					class='flex-1'
					aria-label='The face of a unit type'
					value={face()?.unit === undefined ? (face()?.type ?? '') : ''}
					none='None'
					placeholder='Someone not on the map'
					options={types()}
					onValue={(type) =>
						set(type ? { ...face(), type, unit: undefined } : face()?.unit !== undefined ? { ...face(), type: undefined } : undefined)
					}
				/>
			</div>
			<SpeakerFace
				editor={editor}
				speaker={line().speaker}
				portrait={line().portrait}
				emotion={line().emotion}
				url={(path) => editor.assets.iconUrl(path)}
			/>
		</div>
	)
}

function Refs(props: { inspection: CinematicInspection; def: CinematicDef }) {
	const set = (name: string, ref: RefDef | undefined, rename?: string) =>
		props.inspection.edit(ref ? `The ref ${rename ?? name}` : `Take the ref ${name} away`, (def, selection) => ({
			def: setRef(def, name, ref, rename),
			selection
		}))
	return (
		<div class='grid gap-2' data-cinematic-refs>
			<For each={Object.entries(props.def.refs ?? {})}>
				{([name, ref]) => (
					<div class='grid gap-1 rounded border border-white/10 p-1.5' data-ref={name}>
						<div class='flex items-center gap-1'>
							<TextField
								size='sm'
								class='flex-1 font-medium'
								aria-label='The ref’s name'
								value={name}
								onChange={(event) => {
									const next = event.currentTarget.value.trim()
									if (next && next !== name) set(name, ref, next)
								}}
							/>
							<Button
								variant='bare'
								class={iconButton}
								aria-label={`Take the ref ${name} away`}
								tip='Take it away'
								onClick={() => set(name, undefined)}
							>
								<Icon name='delete' size={14} />
							</Button>
						</div>
						<RefEditor editor={props.inspection.editor} def={props.def} value={ref} onValue={(next) => set(name, next)} />
					</div>
				)}
			</For>
			<Button
				variant='bare'
				class={cn(labelButton, 'justify-center')}
				data-add-ref
				tip='Something the cinematic talks of by a name: a unit of the map, a param, the unit a question finds as it plays…'
				onClick={() => set(freeRefName(props.def), { name: '' })}
			>
				<Icon name='add' size={14} /> Add a ref
			</Button>
		</div>
	)
}

/** A marker selected alone: its name, its time, its colour, whether it starts a section */
function MarkerFields(props: { inspection: CinematicInspection; index: number }) {
	const marker = () => props.inspection.def()?.markers[props.index]
	const set = (fields: Record<string, unknown>, merge?: string) =>
		props.inspection.edit('The marker', (def) => setMarker(def, props.index, fields), merge)
	return (
		<Show when={marker()}>
			{(shown) => (
				<div class='grid gap-1' data-inspected-marker={shown().name}>
					<div class={row}>
						<span class={rowName}>Name</span>
						<TextField
							size='sm'
							class='flex-1'
							aria-label='The marker’s name'
							value={shown().name}
							onChange={(e) => set({ name: e.currentTarget.value })}
						/>
					</div>
					<div class={row}>
						<span class={rowName}>At</span>
						<NumberField size='sm' class='flex-1' aria-label='At' step={0.1} min={0} value={shown().at} onValue={(at) => set({ at }, 'marker.at')} />
					</div>
					<div class={row}>
						<span class={rowName}>Colour</span>
						<ColorField class='flex-1' value={shown().color ?? '#e8b04b'} onCommit={(color) => set({ color })} />
					</div>
					<div class={row}>
						<span class={rowName}>Section</span>
						<Toggle on={shown().kind === 'section'} label='Starts a section' onValue={(on) => set({ kind: on ? 'section' : undefined })} />
					</div>
				</div>
			)}
		</Show>
	)
}

/**
 * The Inspector of the Cinematic panel's selection: see the top of this file
 *
 * @internal
 */
export function CinematicInspector(props: { inspection: CinematicInspection }) {
	const inspection = props.inspection
	const items = createMemo(() => {
		const def = inspection.def()
		if (!def) return []
		return inspection
			.selection()
			.items.map((ref) => ({ ref, item: itemAt(def, ref), lane: def.lanes.find((lane) => lane.id === ref.lane) }))
			.filter((each): each is { ref: typeof each.ref; item: LaneItem; lane: NonNullable<typeof each.lane> } => !!each.item && !!each.lane)
	})
	const kinds = () => new Set(items().map((each) => each.lane.kind))
	const laneDef = () => (kinds().size === 1 ? inspection.lanes().get([...kinds()][0]) : undefined)
	const list = () => items().map((each) => each.item)
	const heading = () => {
		const all = items()
		if (!all.length) return ''
		const name = (each: (typeof all)[number]) => each.lane.name ?? inspection.lanes().get(each.lane.kind)?.name ?? each.lane.kind
		if (all.length === 1) return `${name(all[0])} ${isKey(all[0].item) ? 'key' : 'clip'} at ${formatTime(all[0].item.at)}`
		return kinds().size === 1 ? `${all.length} of ${name(all[0])}` : `${all.length} items of ${kinds().size} lanes`
	}
	const at = () => (items().length === 1 ? items()[0].item.at : undefined)
	const lasts = () => list().every((item) => !isKey(item))
	return (
		<div class='grid gap-1' data-cinematic-inspector>
			<Show when={inspection.def()} fallback={<p class={note}>No cinematic is open</p>}>
				{(def) => (
					<Show
						when={items().length}
						fallback={
							<Show
								when={inspection.selection().markers.length === 1}
								fallback={
									<>
										<p class='text-[15px] font-semibold' data-cinematic-heading>
											{def().name ?? def().id}
										</p>
										<div class={row}>
											<span class={rowName}>Name</span>
											<TextField
												size='sm'
												class='flex-1'
												aria-label='The cinematic’s name'
												value={def().name ?? ''}
												placeholder={def().id}
												onChange={(event) => {
													const name = event.currentTarget.value.trim()
													inspection.edit('The cinematic’s name', (now, selection) => {
														const next: CinematicDef = { ...now, name }
														if (!name) delete next.name
														return { def: next, selection }
													})
												}}
											/>
										</div>
										<p class='mt-2 text-[13px] font-semibold'>Refs</p>
										<p class={note}>What the cinematic talks of by name, found as it plays: a lane’s unit field takes their names</p>
										<Refs inspection={inspection} def={def()} />
									</>
								}
							>
								<p class='text-[15px] font-semibold'>Marker</p>
								<MarkerFields inspection={inspection} index={inspection.selection().markers[0]} />
							</Show>
						}
					>
						<p class='text-[15px] font-semibold' data-cinematic-heading>
							{heading()}
						</p>
						<Show when={at() !== undefined}>
							<div class={row} data-field='at'>
								<span class={rowName}>At</span>
								<NumberField
									size='sm'
									class='flex-1'
									aria-label='At'
									step={1 / 30}
									min={0}
									value={at()}
									onValue={(t) =>
										inspection.edit(
											'Move in the cinematic',
											(now, selection) => setSelected(now, selection, 'at', t, { locked: inspection.locked() }),
											'field.at'
										)
									}
								/>
							</div>
						</Show>
						<CinematicItemId inspection={inspection} refs={items().map((each) => each.ref)} item={items()[0].item} />
						<CinematicPinField
							inspection={inspection}
							items={items().map((each) => ({ lane: each.ref.lane, index: each.ref.index, item: each.item }))}
						/>
						<Show when={laneDef()} fallback={<p class={note}>Select items of one lane’s kind to change their fields together</p>}>
							{(lane) => (
								<>
									<Show when={lasts() && !lane().editor?.moment && !fieldsOf(lane(), list()).some((field) => field.key === 'for')}>
										<ItemField inspection={inspection} field={{ key: 'for', kind: 'seconds', label: 'For', optional: true }} items={list()} />
									</Show>
									<GroupedFields fields={fieldsOf(lane(), list())} group={(field) => field.group}>
										{(field) => <ItemField inspection={inspection} field={field} items={list()} />}
									</GroupedFields>
									{/* a line of the dialog lane: whose face says it, talking, as the portrait box shows it (DL1) */}
									<Show when={lane().kind === 'dialog' && list().length === 1 && !(list()[0] as { options?: unknown }).options}>
										<DialogLineFace inspection={inspection} item={list()[0]!} />
									</Show>
									{/* a clip that plays a file (the audio's, the video's): as long as the file */}
									<Show when={lane().editor?.media && lasts()}>
										<CinematicWholeField inspection={inspection} lane={lane()} items={list()} />
									</Show>
									{/* the lane's own part, under its fields (a game's: a preview of a wave) */}
									<Show when={lane().editor?.inspector} keyed>
										{(own) => (
											<div class='mt-2' data-lane-inspector={lane().kind}>
												<OwnPiece
													own={own}
													given={{
														get items() {
															return list()
														},
														set: (key: string, value: unknown) =>
															inspection.edit(`${lane().name} of the cinematic`, (def, selection) =>
																setSelected(def, selection, key, value, { locked: inspection.locked() })
															)
													}}
												/>
											</div>
										)}
									</Show>
								</>
							)}
						</Show>
					</Show>
				)}
			</Show>
		</div>
	)
}
