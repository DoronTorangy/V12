import { createMemo, createResource, createSignal, For, Index, type JSX, Show } from 'solid-js'
import { type AreaShape, type MapObject, type MapDoodad, type MapPath, type MapPoint, type MapRegion, type MapThing } from '@v12-engine/engine'
import type { EditorClient } from '#editor/editor/EditorClient'
import { type EditorSelected, type InspectorSection, type InspectorSectionDef, selectedCount } from '#editor/editor/inspector'
import { type MapKindDef, thingLabel } from '#editor/editor/kinds'
import {
	type Arrangement,
	type ByCollection,
	byCollectionEntries,
	type CollectionId,
	idIn,
	kindPlural,
	type Named,
	type ObjectProperty,
	type PrefabInstance
} from '#editor/editor/MapEditor'
import { type Reference, referenceLabel } from '#editor/editor/references'
import { prefabBehind } from '#editor/editor/map/prefabs'
import { NumberRow, common, DataFields, MIXED, ToggleRow, NameField, GameFields, IdField } from './rows'
import { MapOrders } from './MapOrders'
import {
	row,
	rowName,
	sliderFigure,
	sliderName,
	input,
	follow,
	degrees,
	h3,
	title,
	subject,
	note,
	rowSelect,
	hex,
	unhex,
	control,
	chips,
	chip,
	chosen,
	iconButton,
	labelButton
} from './shared'
import { FieldGroup, GroupedFields } from './fieldGroups'
import { assetDrop } from './assetDrop'
import { Icon } from './icons'
import { makeModelLevels } from './ModelDetail'
import type { ModelAnatomy } from '@v12-engine/client/common'
import { LightEditor } from './MarkerPanels'
import { MapFxEditor } from './MapEffectPanels'
import { DecalEditor } from './DecalFields'
import { LightFields } from './LightFields'
import { levelDraws, levelWhen } from './detailLevels'
import { Button, cn, Label, TextField } from '@v12-engine/client/kit'
import { Checkbox, ColorField, NumberField, Select, Slider } from '@v12-engine/client/kit'
import { hasOwn, OwnPiece } from '@v12-engine/client/kit'
import type { MapDecal, MapFx, MapLightSource } from '@v12-engine/client'

/** Three numbers of one thing under one label: where it is, how it is turned, how big it is each way */
function TripleRow(props: {
	label: string
	hints: [string, string, string]
	values: readonly [number, number, number] | readonly number[]
	steps: [number, number, number]
	onChange: (index: number, value: number) => void
}) {
	return (
		<div class={row}>
			<span class={rowName}>{props.label}</span>
			<For each={[0, 1, 2]}>
				{(i) => (
					<NumberField
						size='sm'
						class='w-0 flex-1'
						steppers={false}
						data-tip={props.hints[i]}
						step={props.steps[i]}
						value={Math.round(props.values[i] * 100) / 100}
						onValue={(value) => value !== props.values[i] && props.onChange(i, value)}
					/>
				)}
			</For>
		</div>
	)
}

/** Of the doodads selected: one in every way it can be placed, turned, stretched and tinted; several by how many */
export function DoodadFields(props: { client: EditorClient }) {
	const client = follow(props.client, 'selection', 'map', 'files')
	const selected = () => [...client().selection.ids('doodads')].flatMap((id) => client().doc.markers.doodad(id) ?? [])
	const one = () => (selected().length === 1 ? selected()[0] : undefined)
	const set = (change: Partial<Omit<MapDoodad, 'id'>>) => {
		const doodad = one()
		if (doodad) props.client.edit((editor) => editor.markers.setDoodad(doodad.id, change))
	}
	const deg = (radians = 0) => Math.round(((radians * 180) / Math.PI) * 10) / 10
	const rad = (degrees: number) => (degrees * Math.PI) / 180
	return (
		<Show
			when={one()}
			fallback={
				<>
					<h3 class={subject}>{selected().length} doodads</h3>
					<p class={note}>Drag them, or their handles, with the rest of the selection. Pick one alone for all it can be</p>
				</>
			}
		>
			{(doodad) => (
				<div class='grid gap-0.5'>
					<h3 class={`${subject} flex items-baseline gap-2`}>
						<span class='min-w-0 flex-1 truncate'>{doodad().name ?? doodad().model.slice(doodad().model.lastIndexOf('/') + 1)}</span>
						<Button
							variant='bare'
							class={cn(iconButton, 'self-center')}
							tip='Its model, not this one copy of it: what it is made of, its levels of detail, its file'
							aria-label='Its model'
							data-inspect-model
							onClick={() => props.client.inspectModelOf({ doodad: doodad().id })}
						>
							<Icon name='model' size={15} />
						</Button>
					</h3>
					{/* a model of the Assets panel dropped here is this one's, turned and sized as it is */}
					<div data-doodad-model {...assetDrop(['model'], (model) => set({ model }))}>
						<p class={`${note} mb-1`}>{doodad().model}: scenery, not known to the rules but for what it blocks</p>
						<div class='mb-1 flex flex-wrap gap-1'>
							<Button
								variant='bare'
								class={control}
								tip='Another model in its place, turned and sized as it is: this one, or every doodad of the model. Or drop a model of the Assets panel here'
								data-replace-model
								onClick={() => props.client.askReplace({ model: doodad().model }, 'selection')}
							>
								Replace the model…
							</Button>
						</div>
					</div>
					<IdField id={doodad().id} />
					<Show when={doodad().name}>{(name) => <UsedBy client={props.client} reference={{ name: name() }} />}</Show>
					<Label class={row} data-tip='What code knows it by: client.doodads.named(…). Empty for none'>
						<span class={`${rowName} flex-1`}>Name</span>
						<TextField
							variant='bare'
							class={rowSelect}
							value={doodad().name ?? ''}
							placeholder='none'
							onChange={(e) => {
								const field = e.currentTarget
								const wanted = field.value.trim()
								if (!props.client.said(props.client.setName({ doodad: doodad().id }, wanted || undefined)).ok) field.value = doodad().name ?? ''
							}}
						/>
					</Label>
					<TripleRow
						label='Where'
						hints={['x', 'How high above the ground under it', 'z']}
						values={[doodad().x, doodad().y ?? 0, doodad().z]}
						steps={[0.25, 0.1, 0.25]}
						onChange={(i, value) => set(i === 0 ? { x: value } : i === 1 ? { y: value || undefined } : { z: value })}
					/>
					<TripleRow
						label='Turned °'
						hints={['Which way it faces', 'How far it leans forward', 'How far it leans to the side']}
						values={[deg(doodad().yaw), deg(doodad().pitch), deg(doodad().roll)]}
						steps={[5, 5, 5]}
						onChange={(i, value) =>
							set(i === 0 ? { yaw: rad(value) } : i === 1 ? { pitch: value ? rad(value) : undefined } : { roll: value ? rad(value) : undefined })
						}
					/>
					<TripleRow
						label='Size'
						hints={['Across', 'Up', 'Deep']}
						values={doodad().scale}
						steps={[0.1, 0.1, 0.1]}
						onChange={(i, value) => {
							const scale = [...doodad().scale] as [number, number, number]
							scale[i] = value
							set({ scale })
						}}
					/>
					<Label class={row}>
						<span class={`${rowName} flex-1`}>Tint</span>
						<ColorField value={hex(doodad().tint ?? [1, 1, 1])} onCommit={(value) => set({ tint: unhex(value) })} />
						<Show when={doodad().tint}>
							<Button variant='bare' class={control} onClick={() => set({ tint: undefined })}>
								None
							</Button>
						</Show>
					</Label>
					<Label class={row} data-tip='What it is to the rules: what it keeps off the cells under it, or a bridge or a gate'>
						<span class={`${rowName} flex-1`}>It is</span>
						<Select
							size='sm'
							class='min-w-0 flex-1'
							value={doodad().bridge ? 'bridge' : doodad().gate ? 'gate' : (doodad().blocks ?? '')}
							none='Only to look at'
							options={[
								{ value: 'build', label: 'In the way of building' },
								{ value: 'walk', label: 'In the way of walking and building' },
								{ value: 'bridge', label: 'A bridge, walked on over water' },
								{ value: 'gate', label: 'A gate the rules open and shut' }
							]}
							onValue={(value) => {
								const kind = value
								// as far as it reaches, the first time
								const radius = doodad().radius ?? Math.round(props.client.doodads.reach(doodad()) * 100) / 100
								set({
									blocks: kind === 'build' || kind === 'walk' ? kind : undefined,
									bridge: kind === 'bridge' || undefined,
									gate: kind === 'gate' || undefined,
									open: undefined,
									...(kind && { radius })
								})
							}}
						/>
					</Label>
					<Show when={doodad().blocks || doodad().bridge || doodad().gate}>
						<NumberRow
							label='Within'
							hint='How far around its middle, in cells'
							value={doodad().radius ?? 0}
							step={0.25}
							onChange={(radius) => radius !== undefined && set({ radius })}
						/>
					</Show>
					<Show when={doodad().gate}>
						<Label class={row} data-tip='Open when the game starts: shut otherwise'>
							<Checkbox checked={!!doodad().open} onValue={(checked) => set({ open: checked || undefined })} />
							<span class={rowName}>Open at the start</span>
						</Label>
						<p class={note}>
							{doodad().name
								? `The rules open it with setGate(world, '${doodad().name}', true)`
								: 'Give it a name: the rules open and shut it by its name'}
						</p>
					</Show>
					<Show when={doodad().bridge}>
						<p class={note}>Walked on at its height over the water ("Where", up): nothing is built on it</p>
					</Show>
					<Show when={props.client.doodads.clipsOf(doodad().model).length}>
						<Label class={row} data-tip='A clip of its model it plays over and over: it is drawn on its own while it does'>
							<span class={`${rowName} flex-1`}>Animation</span>
							<Select
								searchable
								size='sm'
								class='min-w-0 flex-1'
								value={doodad().animation ?? ''}
								none={
									client().view.ground?.scenery?.[doodad().model]?.animation
										? `As its model: ${client().view.ground?.scenery![doodad().model]!.animation}`
										: 'None'
								}
								options={(props.client.doodads.clipsOf(doodad().model) as string[]).map((clip) => ({ value: clip, label: clip }))}
								onValue={(value) => set({ animation: value || undefined })}
							/>
						</Label>
					</Show>
					<Label
						class={row}
						data-tip="Merged with the scenery near it, drawn in one go: off keeps it a copy of its model's mesh, for a game's code that reaches for it"
					>
						<Checkbox checked={doodad().batch !== false} onValue={(checked) => set({ batch: checked ? undefined : false })} />
						<span class={rowName}>Merged with what is near</span>
					</Label>
					<DoodadDetail client={props.client} doodad={doodad()} set={set} />
					<Show when={client().view.ground?.scenery?.[doodad().model]?.lights?.length}>
						<h4 class={cn(h3, 'mt-3 mb-1 text-[14px]')}>Its light</h4>
						<p class={cn(note, 'mt-0 mb-1')}>As its model gives it (the game's scenery), unless this one is set otherwise</p>
						<LightFields
							value={{ ...client().view.ground?.scenery![doodad().model]!.lights![0], ...doodad().light }}
							hours
							onChange={(change) => set({ light: { ...doodad().light, ...(change as NonNullable<MapDoodad['light']>) } })}
						/>
						<Show when={doodad().light}>
							<Button variant='bare' class={cn(labelButton, 'mt-1')} onClick={() => set({ light: undefined })}>
								As its model gives it
							</Button>
						</Show>
					</Show>
				</div>
			)}
		</Show>
	)
}

/**
 * A doodad's level of detail (`MapDoodad.detail`): the level it is drawn at now, and pinned to one, or by its distance
 * as its model's levels say
 */
function DoodadDetail(props: { client: EditorClient; doodad: MapDoodad; set: (change: Partial<MapDoodad>) => void }) {
	const client = follow(props.client, 'assets', 'map')
	const levels = () => {
		client()
		return props.client.detail.levelsOf(props.doodad.model)
	}
	const now = () => {
		client()
		return props.client.detail.levelOf({ doodad: props.doodad.id })
	}
	return (
		<Show when={levels().length > 1 || props.doodad.detail}>
			<Label class={row} data-tip='Which of its levels of detail it is drawn at: by its distance, as its model’s levels say, or always at one'>
				<span class={`${rowName} flex-1`}>Detail</span>
				<Select
					size='sm'
					class='min-w-0 flex-1'
					value={props.doodad.detail?.level === undefined ? '' : String(props.doodad.detail.level)}
					none={`By its distance${now() === undefined ? '' : ` (now ${levelDraws(levels()[now()!]?.level, now()!).toLowerCase()})`}`}
					options={levels().map((info) => ({
						value: String(info.index),
						label: `Always ${levelDraws(info.level, info.index).toLowerCase()}${info.available || info.index === 0 ? '' : ' (no file yet)'}`
					}))}
					onValue={(value) => {
						const { level: _, ...rest } = props.doodad.detail ?? {}
						const detail = value === '' ? rest : { ...rest, level: Number(value) }
						props.set({ detail: Object.keys(detail).length ? detail : undefined })
					}}
				/>
			</Label>
			<p class={cn(note, 'mt-0')}>
				{levels()
					.map((info) => `${levelDraws(info.level, info.index)} ${levelWhen(info.level, info.index)}`)
					.join(' · ')}
			</p>
			<Show when={props.doodad.detail}>
				<Button variant='bare' class={cn(labelButton, 'mt-1')} onClick={() => props.set({ detail: undefined })}>
					As its model
				</Button>
			</Show>
		</Show>
	)
}

/** The rest of arranging (FC3): each an action of the editor's, as Edit › Arrange has them */
export const ARRANGE_MORE: { id: string; label: string; hint: string; run: (client: EditorClient) => void }[] = [
	{
		id: 'face-toward',
		label: 'Face toward…',
		hint: 'Click a point of the map: all face it (Shift: away from it)',
		run: (client) => client.askFaceToward()
	},
	{
		id: 'face-along',
		label: 'Face along a path',
		hint: 'Each faces the way the selected (or clicked) path goes nearest it',
		run: (client) => client.faceAlong()
	},
	{
		id: 'spread-line',
		label: 'Spread on a line',
		hint: 'Evenly along the line between the two farthest apart',
		run: (client) => client.spreadAlong('line')
	},
	{
		id: 'spread-circle',
		label: 'Spread on a circle',
		hint: 'Evenly round a circle through where they stand on average',
		run: (client) => client.spreadAlong('circle')
	},
	{ id: 'snap-ground', label: 'Snap to ground', hint: 'Doodads lifted off the ground come back down', run: (client) => client.snapToGround() },
	{ id: 'mirror', label: 'Mirror', hint: 'Copies where the map’s symmetry mirrors them (Map › Symmetry)', run: (client) => client.mirrorSelection() },
	{
		id: 'randomise',
		label: 'Randomise',
		hint: 'A turn any way round and a size within the Place panel’s random size, each its own',
		run: (client) => client.randomiseSelection()
	}
]

export const ARRANGEMENTS: { how: Arrangement; label: string; hint: string }[] = [
	{ how: 'alignX', label: '— x', hint: 'In a line along x, where they stand on average' },
	{ how: 'alignZ', label: '| z', hint: 'In a line along z, where they stand on average' },
	{ how: 'spreadX', label: '↔ x', hint: 'Spread evenly along x, between the first and the last' },
	{ how: 'spreadZ', label: '↕ z', hint: 'Spread evenly along z, between the first and the last' }
]

/**
 * The instance of a prefab that is selected, whole: which prefab and version, whether it is behind the prefab, its
 * parts; brought up to the prefab (its changes kept), made anew from it, written back as the prefab, let go of
 */
/** Where a thing is named, as a line: how many uses, and a click selects them on the map (FB4) */
export function UsedBy(props: { client: EditorClient; reference: Reference }) {
	const client = follow(props.client, 'map')
	const uses = createMemo(() => (client(), props.client.find(props.reference)))
	const what = () => [...new Set(uses().map((use) => use.what))].slice(0, 4).join(', ')
	return (
		<p class={note} data-used-by={uses().length}>
			<Button
				variant='bare'
				class='hover:text-accent'
				tip={`Where ${referenceLabel(props.reference, props.client.registry)} is named: a click selects every use on the map`}
				onClick={() => props.client.showReferences(props.reference)}
			>
				Used by {uses().length}
			</Button>
			{uses().length ? `: ${what()}` : ''}
		</p>
	)
}

export function PrefabInstanceSection(props: { client: EditorClient; instance: PrefabInstance }) {
	const client = follow(props.client, 'map', 'files', 'selection')
	const file = () => client().prefabFiles.get(props.instance.prefab)
	const behind = () => prefabBehind(props.instance, file())
	// what it is made of: a variant's source, the prefabs inside it
	const madeOf = () => {
		const of = file()
		if (!of) return ''
		const inside = of.prefabs?.length ?? 0
		return [of.variant && `a variant of ${of.variant.of}`, inside && `${inside} ${inside === 1 ? 'prefab' : 'prefabs'} inside`]
			.filter(Boolean)
			.join(', ')
	}
	const count = () => client().doc.prefabs.instanceCount(props.instance)
	return (
		<div class='mt-2' data-prefab-instance={props.instance.id}>
			<div class={subject}>
				{props.instance.prefab}
				<span class={cn(note, 'ml-1')}>
					version {props.instance.version}
					{file()
						? behind()
							? file()!.version > props.instance.version
								? `, the prefab is at ${file()!.version}`
								: ', a prefab it is made of changed'
							: ''
						: ', no file'}
					{' · '}
					{count().present === count().placed ? `${count().placed} parts` : `${count().present} of ${count().placed} parts`}
				</span>
				<Show when={madeOf()}>
					<span class={cn(note, 'block')} data-prefab-made-of>
						{madeOf()}
					</span>
				</Show>
			</div>
			<div class='mt-1 flex flex-wrap gap-1'>
				<Button
					variant='bare'
					class={control}
					tip='Placed anew from another prefab where it stands: what was changed of it is dropped'
					data-replace-prefab
					onClick={() => props.client.askReplace({ prefab: props.instance.prefab }, 'selection')}
				>
					Replace with…
				</Button>
				<Show when={behind()}>
					<Button
						variant='bare'
						class={control}
						tip='Brought to the prefab as it is now: what was changed of this instance since it was placed stays'
						onClick={() => props.client.said(props.client.clipboard.updatePrefabInstance(props.instance.id))}
					>
						Update
					</Button>
				</Show>
				<Button
					variant='bare'
					class={control}
					tip='Made anew from the prefab where it stands: what was changed of it is dropped'
					disabled={!file()}
					onClick={() => props.client.said(props.client.clipboard.revertPrefabInstance(props.instance.id))}
				>
					Revert
				</Button>
				<Button
					variant='bare'
					class={control}
					tip='Written back as the prefab, a version on: every other instance of it is behind then, and can be updated'
					onClick={async () => props.client.said(await props.client.clipboard.applyPrefabInstance(props.instance.id))}
				>
					Apply to prefab
				</Button>
				<Button
					variant='bare'
					class={control}
					tip='Forgotten as an instance: its parts stay as plain things'
					onClick={() => props.client.said(props.client.clipboard.unpackPrefabInstance(props.instance.id))}
				>
					Unpack
				</Button>
				<Button variant='bare' class={labelButton} onClick={() => props.client.clipboard.selectPrefabInstances(props.instance.prefab)}>
					Select every {props.instance.prefab}
				</Button>
				<Button
					variant='bare'
					class={labelButton}
					tip='The prefab opened on a stage of its own, to change it for every instance'
					disabled={!file()}
					onClick={() => props.client.said(props.client.clipboard.editPrefab(props.instance.prefab))}
				>
					Edit the prefab
				</Button>
			</div>
		</div>
	)
}

/**
 * On a prefab's stage: how the prefab varies as it is placed. Each selected part's chance to be placed at all (a
 * tower that is there two times in three), and whether placements turn at random or by quarters
 */
export function PrefabStageSection(props: { client: EditorClient; editing: NonNullable<EditorClient['prefabEditing']>; selected: EditorSelected }) {
	const client = follow(props.client, 'tool', 'map')
	// whatever part is selected, of every kind, has a chance
	const parts = () =>
		byCollectionEntries(props.selected as ByCollection<{ id: number }[]>).flatMap(([kind, list]) => list.map(({ id }) => ({ kind, id })))
	const chance = () => {
		const values = parts().map(({ kind, id }) => client().prefabEditing?.chance[kind]?.[id] ?? 1)
		return values.length ? (values.every((v) => v === values[0]) ? values[0] : MIXED) : undefined
	}
	return (
		<div class='mt-2' data-prefab-stage>
			<div class={subject}>
				The prefab {props.editing.name}
				<span class={cn(note, 'ml-1')}>on its own stage: Save writes it back</span>
			</div>
			<Show when={parts().length}>
				<NumberRow
					label='Chance to be placed'
					hint='0 to 1: the part is left out of an instance by chance, as if deleted there. 1 always'
					value={chance()}
					min={0}
					max={1}
					step={0.05}
					onChange={(value) => parts().forEach(({ kind, id }) => props.client.setPrefabChance(kind, id, value ?? 1))}
				/>
			</Show>
			<Label class='mt-1 grid gap-1 text-[13px]'>
				Placements turn
				<Select
					value={client().prefabEditing?.turn ?? 'none'}
					options={[
						{ value: 'none', label: 'As the placing turn says' },
						{ value: 'quarters', label: 'By quarters' },
						{ value: 'random', label: 'At random' }
					]}
					onValue={(value: string) => props.client.setPrefabTurn(value === 'none' ? undefined : (value as 'random' | 'quarters'))}
				/>
			</Label>
		</div>
	)
}

/** What is selected, saved as a prefab of the game's under a name, to put down again on any of its maps */
export function SavePrefab(props: { client: EditorClient }) {
	const [name, setName] = createSignal('')
	const [ground, setGround] = createSignal(false)
	return (
		<div class='mt-2 flex flex-wrap gap-1' data-tip="Saved with the game: put it down again from the Prefabs, on this map or any other of the game's">
			<TextField
				variant='bare'
				class={`${input} min-w-0 flex-1`}
				placeholder='a prefab called'
				value={name()}
				onInput={(e) => setName(e.currentTarget.value.trim().replace(/[^a-z0-9_-]+/gi, '-'))}
			/>
			<Button
				variant='bare'
				class={control}
				disabled={!name()}
				onClick={async () => props.client.said(await props.client.clipboard.savePrefab(name(), { ground: ground() }))}
			>
				Save as a prefab
			</Button>
			<Checkbox
				class='basis-full'
				checked={ground()}
				onValue={setGround}
				data-tip='The heights, water, paint and layers of the ground around the things come with the prefab, eased into the ground where it is placed (a hill with its fort, a pond with its mill). Placed turned by quarters; a sized placement leaves the ground'
			>
				With the ground under it
			</Checkbox>
		</div>
	)
}

/** What the selected objects are drawn from when the game starts, and what they drop when they die */
export function ObjectChances(props: { client: EditorClient; objects: MapObject[] }) {
	const client = follow(props.client, 'map')
	const ids = () => props.objects.map((object) => object.id)
	const one = <K extends 'random' | 'drops'>(key: K) => common(props.objects, (object) => object[key] ?? '')
	const set = (change: Partial<Pick<MapObject, 'random' | 'drops'>>) => props.client.edit((editor) => editor.objects.setChances(ids(), change))
	return (
		<div class='mt-2 grid gap-0.5'>
			<Show when={client().map.randomGroups?.length}>
				<Label class={row} data-tip='One of the group is put here when the game starts, in place of what is shown'>
					<span class={`${rowName} flex-1`}>Drawn from</span>
					<Select
						searchable
						size='sm'
						class='min-w-0 flex-1'
						value={one('random') === MIXED ? '' : (one('random') as string)}
						none='Nothing: it is what it is'
						options={[...(client().map.randomGroups ?? []).map((group) => ({ value: group.name, label: group.name }))]}
						onValue={(value) => set({ random: value || undefined })}
					/>
				</Label>
			</Show>
			<Show when={client().map.itemTables?.length}>
				<Label class={row} data-tip='What it drops when it dies'>
					<span class={`${rowName} flex-1`}>Drops</span>
					<Select
						searchable
						size='sm'
						class='min-w-0 flex-1'
						value={one('drops') === MIXED ? '' : (one('drops') as string)}
						none='Nothing'
						options={[...(client().map.itemTables ?? []).map((table) => ({ value: table.name, label: table.name }))]}
						onValue={(value) => set({ drops: value || undefined })}
					/>
				</Label>
			</Show>
		</div>
	)
}

/** As a share of all of it, in the map; as a percentage, in the inspector */
const percent = (share: unknown) => (typeof share === 'number' ? Math.round(share * 100) : share)

/**
 * What the selected objects start as, beyond where they stand: the properties that mean something for every one of
 * them. Hurt, at a level, with items, a mine with less in it
 */
export function StartsAs(props: { client: EditorClient; objects: MapObject[] }) {
	const { registry } = props.client
	const keys = () => {
		const lists = props.objects.map((object) => props.client.doc.objects.properties(object.type))
		return lists[0].filter((key) => lists.every((list) => list.includes(key)))
	}
	const has = (key: ObjectProperty) => keys().includes(key)
	const of = (key: ObjectProperty) => common(props.objects, (object) => object[key])
	const def = () => registry.unit(props.objects[0].type)
	const sameType = () => props.objects.every((object) => object.type === props.objects[0].type)
	const set = props.client.setProperties.bind(props.client)
	/** The items there are in the game, to hand out */
	const items = () => registry.module?.items ?? []
	const carried = () => {
		const list = of('items')
		return list === MIXED ? MIXED : ((list as string[] | undefined) ?? [])
	}
	const learned = () => (props.objects[0].abilities ?? {}) as Record<string, number>
	/** Set on any of them: the dot that takes every one back to nothing set, as its type (EQ6) */
	const reset = (key: ObjectProperty) =>
		props.objects.some((object) => object[key] !== undefined) ? () => props.client.said(props.client.resetSelectionField(key)) : undefined

	return (
		<Show when={keys().length}>
			<h3 class={h3}>Starts as</h3>
			<FieldGroup>
				<Show when={has('health')}>
					<NumberRow
						label='Health %'
						hint='The health it starts with, out of what it can have'
						value={percent(of('health'))}
						placeholder='100'
						min={1}
						max={100}
						onChange={(value) => set({ health: value === undefined ? undefined : value / 100 })}
						reset={reset('health')}
					/>
				</Show>
				<Show when={has('mana')}>
					<NumberRow
						label='Mana %'
						hint='The mana it starts with, out of what it can have. What its type starts with when empty'
						value={percent(of('mana'))}
						placeholder='as its type'
						min={0}
						max={100}
						onChange={(value) => set({ mana: value === undefined ? undefined : value / 100 })}
						reset={reset('mana')}
					/>
				</Show>
				<Show when={has('level')}>
					<NumberRow
						label='Level'
						value={of('level')}
						placeholder='1'
						min={1}
						max={def().hero?.maxLevel ?? registry.settings.heroes.maxHeroLevel}
						onChange={(level) => set({ level })}
						reset={reset('level')}
					/>
				</Show>
			</FieldGroup>
			{/* what one kind of hero learns: with several kinds selected there is no one list */}
			<Show when={has('abilities') && sameType()}>
				<For each={def().hero?.learns ?? []}>
					{(id) => (
						<NumberRow
							label={registry.abilities.has(id) ? registry.ability(id).name : id}
							hint='Points put into it already. As far as its level allows when the game starts'
							value={common(props.objects, (object) => object.abilities?.[id])}
							placeholder='0'
							min={0}
							max={(registry.abilities.has(id) && registry.ability(id).maxLevel) || 3}
							onChange={(level) => set({ abilities: { ...learned(), [id]: level ?? 0 } })}
						/>
					)}
				</For>
			</Show>
			<Show when={has('items')}>
				<div class={row}>
					<span class={rowName}>Carries</span>
					<Show when={carried() !== MIXED} fallback={<span class='text-muted-foreground'>mixed</span>}>
						<Select
							searchable
							size='sm'
							class='min-w-0 flex-1'
							value={undefined}
							placeholder='Add an item…'
							disabled={(carried() as string[]).length >= (def().inventory ?? 0)}
							options={[...items().map((item) => ({ value: item.id, label: item.name }))]}
							onValue={(value) => {
								if (value) set({ items: [...(carried() as string[]), value] })
							}}
						/>
					</Show>
				</div>
				<Show when={carried() !== MIXED && (carried() as string[]).length}>
					<div class={chips}>
						<Index each={carried() as string[]}>
							{(item, index) => (
								<Button
									variant='bare'
									class={chip}
									tip='Take away'
									onClick={() => set({ items: (carried() as string[]).filter((_, i) => i !== index) })}
								>
									{registry.items.has(item()) ? registry.item(item()).name : item()} ×
								</Button>
							)}
						</Index>
					</div>
				</Show>
			</Show>
			<Show when={has('amount')}>
				<NumberRow
					label='Amount'
					hint='How much there is of it'
					value={of('amount')}
					placeholder={sameType() ? String(def().resource?.amount ?? '') : 'as its type'}
					min={0}
					onChange={(amount) => set({ amount })}
					reset={reset('amount')}
				/>
			</Show>
			<Show when={has('underConstruction')}>
				<ToggleRow
					label='Still to be built'
					hint='It starts as a site that workers have to finish'
					value={of('underConstruction') ?? false}
					onChange={(underConstruction) => set({ underConstruction })}
					reset={reset('underConstruction')}
				/>
			</Show>
			<Show when={has('lifetime')}>
				<NumberRow
					label='Lasts, seconds'
					hint='It is gone after so long. Empty for what is there to stay'
					value={of('lifetime')}
					placeholder='for good'
					min={0}
					onChange={(lifetime) => set({ lifetime })}
					reset={reset('lifetime')}
				/>
				{/* the usual ones at a click; another typed in the field above */}
				<div class={chips} data-lifetime-presets>
					<For each={LIFETIMES}>
						{(preset) => (
							<Button
								variant='bare'
								class={cn(chip, of('lifetime') === preset.seconds && chosen)}
								aria-pressed={of('lifetime') === preset.seconds}
								tip={preset.seconds === undefined ? 'There to stay' : `Gone after ${preset.seconds} seconds`}
								onClick={() => set({ lifetime: preset.seconds })}
							>
								{preset.label}
							</Button>
						)}
					</For>
				</div>
			</Show>
			<Show when={has('orders')}>
				<MapOrders client={props.client} objects={props.objects} set={(orders) => set({ orders })} />
			</Show>
		</Show>
	)
}

/** How long a thing lasts at a click (`MapObject.lifetime`): for good, or so many seconds; another is typed */
const LIFETIMES: readonly { label: string; seconds: number | undefined }[] = [
	{ label: 'For good', seconds: undefined },
	{ label: '10 s', seconds: 10 },
	{ label: '30 s', seconds: 30 },
	{ label: '60 s', seconds: 60 }
]

const NO_THING: MapThing = { id: 0, x: 0, z: 0 }

/**
 * Things of one kind of the game's own that are selected (`MapKindDef`): one alone by its name and where it is; all of
 * them by the way they face and the kind's own fields, which are set on every one. Each change is a step of the history
 */
export function ThingFields(props: {
	client: EditorClient
	kind: MapKindDef
	things: MapThing[]
	rename: (target: Named, field: HTMLInputElement, before: string | undefined) => void
}) {
	// (as one is deleted, what is drawn of it is asked once more before it goes: nothing, then)
	const first = (): MapThing => props.things[0] ?? NO_THING
	const ids = () => props.things.map((thing) => thing.id)
	const facing = () => common(props.things, (thing) => thing.facing ?? 0)
	/** What a field is set to on all of them: what is its default again is not kept */
	const setField = (id: string, value: unknown) => {
		const field = props.kind.fields?.find((each) => each.id === id)
		const kept = value === undefined || JSON.stringify(value) === JSON.stringify(field?.default) ? undefined : value
		props.client.edit((editor) => editor.things.setThingData(props.kind.id, ids(), id, kept, `Set the ${(field?.name ?? id).toLowerCase()}`))
	}
	return (
		<section data-things={props.kind.id}>
			<h3 class={subject}>
				{props.things.length === 1 ? thingLabel(props.kind, first()) : `${props.things.length} ${kindPlural(props.kind).toLowerCase()}`}
			</h3>
			<Show when={props.things.length === 1}>
				<NameField name={first().name} onChange={(field) => props.rename({ thing: first().id, kind: props.kind.id }, field, first().name)} />
				<IdField id={first().id} />
				<div class={row}>
					<span class={rowName}>Position</span>
					<For each={['x', 'z'] as const}>
						{(axis) => (
							<NumberField
								size='sm'
								class='w-[70px]'
								steppers={false}
								settle
								step={0.5}
								value={first()[axis]}
								aria-label={axis}
								onValue={(value) => props.client.edit((editor) => editor.things.setThing(props.kind.id, first().id, { [axis]: value }))}
							/>
						)}
					</For>
				</div>
			</Show>
			<Label class={row}>
				<span class={sliderName}>Facing</span>
				<span class={sliderFigure}>{facing() === MIXED ? 'mixed' : `${degrees(first().facing ?? 0)}°`}</span>
				<Slider
					show={false}
					class='min-w-0 flex-1'
					min={0}
					max={345}
					step={15}
					mixed={facing() === MIXED}
					value={degrees(first().facing ?? 0)}
					onCommit={(value) =>
						props.client.edit(
							(editor) => {
								for (const id of ids()) editor.things.setThing(props.kind.id, id, { facing: (value * Math.PI) / 180 })
							},
							`Turn ${props.things.length === 1 ? thingLabel(props.kind, first()) : `${props.things.length} ${kindPlural(props.kind).toLowerCase()}`}`
						)
					}
				/>
			</Label>
			<DataFields
				client={props.client}
				fields={(props.kind.fields ?? []).map((field) => ({ ...field, for: 'map' as const }))}
				data={first().data}
				onChange={setField}
			/>
		</section>
	)
}

/** Whether a section of the game's own is shown for what is selected: as it says, or whenever something is */
const sectionShows = (section: InspectorSectionDef, selected: EditorSelected, client: EditorClient): boolean =>
	section.when ? section.when(selected, client) : selectedCount(selected) > 0

/**
 * A section of the Inspector of a game's own (`InspectorSectionDef`), drawn the way it says: an element of its own, a
 * component, or the lines and the buttons it declares under its heading
 */
export function GameSection(props: { client: EditorClient; section: InspectorSectionDef; selected: EditorSelected }) {
	const client = follow(props.client, 'registries', 'selection', 'map')
	// what a component reads as it draws follows what is selected
	const given = {
		client: props.client,
		get selected() {
			return props.selected
		}
	}
	const heading = () => (typeof props.section.title === 'function' ? props.section.title(props.selected, props.client) : props.section.title)
	return (
		<section class='mt-2' data-inspector-section={props.section.id} data-field-section={heading() ?? props.section.id}>
			<Show when={!hasOwn(props.section)} fallback={<OwnPiece own={props.section} given={given} />}>
				<Show when={heading()}>
					<h3 class={`${title} mb-2`}>{heading()}</h3>
				</Show>
				<GroupedFields fields={props.section.rows?.(props.selected, props.client) ?? []} group={(line) => line.group}>
					{(line) => (
						<div class={row} data-tip={line.hint}>
							<span class={rowName}>{line.label}</span>
							<span class='min-w-0 flex-1 truncate'>{line.value}</span>
						</div>
					)}
				</GroupedFields>
				<Show when={props.section.actions?.length}>
					<div class='mt-1 flex flex-wrap gap-[3px]'>
						<For each={props.section.actions}>
							{(id) => (
								<Button
									variant='bare'
									class={control}
									tip={client().keys.def(id)?.hint}
									data-tip-key={client().keys.key(id) || undefined}
									onClick={() => void props.client.keys.press(id)}
								>
									{client().keys.def(id)?.label ?? id}
								</Button>
							)}
						</For>
					</div>
				</Show>
			</Show>
		</section>
	)
}

/**
 * A part of the Inspector that is the editor's own (`INSPECTOR_SECTIONS`), with the sections of the game's that go before
 * it; a section of the game's of its id in its place; nothing of its own where the game left it out
 */
export function OwnSection(props: { id: InspectorSection; client: EditorClient; selected: EditorSelected; children: JSX.Element }) {
	const client = follow(props.client, 'registries')
	const inspector = () => client().inspector
	return (
		<>
			<For
				each={inspector()
					.before(props.id)
					.filter((section) => sectionShows(section, props.selected, props.client))}
			>
				{(section) => <GameSection client={props.client} section={section} selected={props.selected} />}
			</For>
			<Show
				when={inspector().inPlaceOf(props.id)}
				keyed
				fallback={
					<Show when={inspector().shows(props.id)}>
						{/* a part the search of the fields hides where none of its rows has the words (its heading with them) */}
						<div data-field-section={props.id}>{props.children}</div>
					</Show>
				}
			>
				{(section) => (
					<Show when={sectionShows(section, props.selected, props.client)}>
						<GameSection client={props.client} section={section} selected={props.selected} />
					</Show>
				)}
			</Show>
		</>
	)
}

const count = (n: number) => n.toLocaleString('en-US')

/**
 * The model a unit type is drawn with, under its name: its triangles always (with its meshes, bones and the lighter
 * levels made of it), read from its file as the Assets panel says them; looked into in the Model view (the Assets
 * window's Look into it); and its lighter levels made where it has none
 */
export function UnitModel(props: { client: EditorClient; type: string; look?: string }) {
	const client = follow(props.client, 'files', 'assets', 'data')
	const src = () => client().modelOfType(props.type, props.look)?.src
	const [facts] = createResource(src, (path): Promise<ModelAnatomy['totals'] | { error: string }> =>
		props.client.modelAnatomy(path).then(
			(anatomy) => anatomy.totals,
			(error: unknown) => ({ error: error instanceof Error ? error.message : String(error) })
		)
	)
	const levels = () => {
		client()
		return src() ? (props.client.assets.levelsOf(src()!)?.length ?? 0) : 0
	}
	const canLevel = () => {
		client()
		return !!src() && props.client.project.has() && props.client.modelFileOf(src()!) !== 'map'
	}
	const [working, setWorking] = createSignal(false)
	const make = async () => {
		setWorking(true)
		try {
			await makeModelLevels(props.client, src()!)
		} finally {
			setWorking(false)
		}
	}
	/** What there is in it, in a line, as the Assets panel says it; read again as its levels are made */
	const line = () => {
		const totals = facts()
		if (!totals) return 'Reading its model…'
		if ('error' in totals) return `Its model could not be read: ${totals.error}`
		const made = levels()
		return `${count(totals.triangles)} triangles · ${totals.meshes} meshes · ${totals.bones ? `${totals.bones} bones` : 'no skeleton'} · ${
			made ? `${made} lighter level${made === 1 ? '' : 's'}` : 'no lighter levels'
		}`
	}
	return (
		<Show when={src()}>
			{(model) => (
				<div class='mb-2 grid gap-1' data-unit-model={model()}>
					<p class={`${note} mt-0`} data-tip={model()} data-unit-triangles>
						{line()}
					</p>
					<div class='flex flex-wrap gap-1'>
						<Button
							variant='bare'
							class={labelButton}
							tip='In the Inspector: drawn to turn and look into, part by part, with what it is made of, its levels of detail and what it costs'
							data-inspect-model
							onClick={() => props.client.inspectModelOf({ type: props.type, look: props.look })}
						>
							<Icon name='model' size={14} />
							Look into it
						</Button>
						<Show when={canLevel() && !levels()}>
							<Button
								variant='bare'
								class={labelButton}
								tip='Make its lighter levels, 40% and 15% of its triangles, drawn from far (npm run lod, through the dev server)'
								data-unit-make-levels
								disabled={working()}
								onClick={() => void make()}
							>
								<Icon name='look.detail' size={14} />
								Make levels
							</Button>
						</Show>
					</div>
				</div>
			)}
		</Show>
	)
}

/**
 * A region, a point or a path alone in the selection, edited here as an object is: its name, where it is, how big, as
 * its own tool has them (S27). Each change is a step of the history
 */
export function MarkerFields(props: {
	client: EditorClient
	marker: Named
	rename: (target: Named, field: HTMLInputElement, before: string | undefined) => void
}) {
	const client = follow(props.client, 'map', 'selection')
	const edit = (action: (editor: EditorClient['doc']) => void) => props.client.edit(action)
	// the marker as the map has it now, where it is of the kind
	const thing = <T,>(kind: CollectionId): T | undefined =>
		idIn(props.marker, kind) === undefined ? undefined : (client().doc.collections.item(client().map, props.marker) as T | undefined)
	const region = () => thing<MapRegion>('regions')
	const point = () => thing<MapPoint>('points')
	const path = () => thing<MapPath>('paths')
	const light = () => thing<MapLightSource>('lights')
	const effect = () => thing<MapFx>('fx')
	const decal = () => thing<MapDecal>('decals')
	return (
		<div data-marker-fields>
			<Show when={light()}>{(shown) => <LightEditor client={props.client} light={structuredClone(shown())} />}</Show>
			<Show when={effect()}>{(shown) => <MapFxEditor client={props.client} effect={structuredClone(shown())} />}</Show>
			<Show when={decal()}>{(shown) => <DecalEditor client={props.client} decal={structuredClone(shown())} />}</Show>
			<Show when={region()}>
				{(shown) => (
					<>
						<NameField name={shown().name} onChange={(field) => props.rename({ region: shown().id }, field, shown().name)} />
						<IdField id={shown().id} />
						<UsedBy client={props.client} reference={{ region: shown().name }} />
						<FieldGroup>
							<For
								each={
									(shown().shape.kind === 'rect'
										? ['x', 'z', 'width', 'depth']
										: shown().shape.kind === 'polygon'
											? ['x', 'z']
											: ['x', 'z', 'radius']) as string[]
								}
							>
								{(key) => (
									<NumberRow
										label={key === 'x' || key === 'z' ? key : key[0].toUpperCase() + key.slice(1)}
										value={(shown().shape as unknown as Record<string, number>)[key]}
										min={key === 'x' || key === 'z' ? 0 : 1}
										onChange={(value) =>
											value !== undefined &&
											edit((editor) => editor.markers.setRegionShape(shown().id, { ...shown().shape, [key]: value } as AreaShape))
										}
									/>
								)}
							</For>
						</FieldGroup>
						<GameFields client={props.client} objects={[]} camps={[]} regions={[shown()]} />
					</>
				)}
			</Show>
			<Show when={point()}>
				{(shown) => (
					<>
						<NameField name={shown().name} onChange={(field) => props.rename({ point: shown().id }, field, shown().name)} />
						<IdField id={shown().id} />
						<UsedBy client={props.client} reference={{ point: shown().name }} />
						<FieldGroup>
							<NumberRow
								label='x'
								value={shown().x}
								min={0}
								step={0.5}
								onChange={(x) => x !== undefined && edit((editor) => editor.markers.setPoint(shown().id, { x }))}
							/>
							<NumberRow
								label='z'
								value={shown().z}
								min={0}
								step={0.5}
								onChange={(z) => z !== undefined && edit((editor) => editor.markers.setPoint(shown().id, { z }))}
							/>
						</FieldGroup>
						<Label class={row}>
							<span class={sliderName}>Facing</span>
							<span class={sliderFigure}>{degrees(shown().facing ?? 0)}°</span>
							<Slider
								show={false}
								class='min-w-0 flex-1'
								min={0}
								max={345}
								step={15}
								value={degrees(shown().facing ?? 0)}
								onCommit={(value) => edit((editor) => editor.markers.setPoint(shown().id, { facing: (value * Math.PI) / 180 }))}
							/>
						</Label>
					</>
				)}
			</Show>
			<Show when={path()}>
				{(shown) => (
					<>
						<NameField name={shown().name} onChange={(field) => props.rename({ path: shown().id }, field, shown().name)} />
						<IdField id={shown().id} />
						<UsedBy client={props.client} reference={{ path: shown().name }} />
						<NumberRow
							label='Width'
							value={shown().width}
							min={0}
							step={0.5}
							onChange={(width) => edit((editor) => editor.markers.setPath(shown().id, { width }))}
						/>
					</>
				)}
			</Show>
		</div>
	)
}
