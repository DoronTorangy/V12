import { createMemo, createSignal, onMount, Show } from 'solid-js'
import type { EditorClient } from '#editor/editor/EditorClient'
import type { PanelClient } from '#editor/editor/panels'
import { WHEN_IDLE, type WhenIdle } from '#editor/editor/parts/idle'
import {
	ANGLE_STEPS,
	CAMERA_SPEEDS,
	UI_SCALES,
	DRAFT_EVERY,
	type DraftEvery,
	FRAME_BUDGETS,
	type EditorGraphics,
	GRID_STEPS,
	graphicsPreset,
	HISTORY_STEPS,
	presetGraphics,
	SCALE_STEPS
} from '#editor/editor/prefs'
import type { QualityPreset } from '@v12-engine/client'
import { FRAME_CAPS, frameCapLabel } from '@v12-engine/client/common'
import { PRESET_LABELS } from '@v12-engine/client/common'
import { ANTIALIAS, ANTIALIAS_LABELS, antialiasOf } from '@v12-engine/client/common'
import { type ProjectMap } from '#editor/editor/project'
import type { StoredMap } from '@v12-engine/client'
import { deleteMap, listMaps, loadMap } from '@v12-engine/client/common'
import { Button, Dialog, Label, TextField } from '@v12-engine/client/kit'
import { Checkbox, NumberField, Select, Slider } from '@v12-engine/client/kit'
import { SearchField, useOverlays } from '@v12-engine/client/kit'
import { filterBy } from '@v12-engine/client/kit'
import { Lingering, overLeaving } from './Lingering'
import { control, input, note, title, follow, removeButton } from './shared'
import { Icon } from './icons'
import { Key } from '@solid-primitives/keyed'
import { GenerateMap } from './GenerateMap'
import { StorageDialog } from './StorageDialog'
import { LIST_PICTURE } from '#editor/editor/parts/files'
import { MapThumb } from './MapThumb'
import { referenceLabel } from '#editor/editor/references'
import { VIEW_CAPTURE_SCALES } from '#editor/editor/clientValues'
import type { ViewPicture } from '#editor/editor/parts/viewPicture'

/*
 * The editor's dialogs, opened from its menus (`client.shellState.dialog`): the maps there are to open, the editor's own settings,
 * and the name a layout is kept under.
 */

/** The maps of the game: its files in the project, while developing, and those kept in this browser */
function OpenMap(props: { client: PanelClient; close: () => void; open?: boolean }) {
	const overlays = useOverlays()
	const storage = props.client.runtime.storage
	const [stored, setMaps] = createSignal<StoredMap[]>(listMaps(storage))
	const [words, setWords] = createSignal('')
	/** The maps of this browser and of the project that have the words typed in their names */
	const maps = () => filterBy(stored(), words(), (map) => `${map.name} ${map.file ?? ''}`)
	const filesFound = () => (projectMaps() ? filterBy(projectMaps()!, words(), (map) => map.name) : undefined)
	/** The map files of the game in the project. Undefined until the dev server has answered */
	const [projectMaps, setProjectMaps] = createSignal<ProjectMap[]>()
	onMount(() => {
		if (!props.client.project.has()) return
		props.client.project.listMaps(props.client.game).then(setProjectMaps, (error) => {
			setProjectMaps([])
			props.client.say(error instanceof Error ? error.message : String(error))
		})
	})
	const openFile = async (name: string) => {
		props.close()
		try {
			const map = await props.client.project.loadMap(props.client.game, name)
			if (await props.client.mayDiscard()) props.client.open(map, undefined, name)
		} catch (error) {
			props.client.say(error instanceof Error ? error.message : String(error))
		}
	}
	return (
		<Dialog
			open={props.open ?? true}
			ark={{ onRequestDismiss: overLeaving }}
			title='Open a map'
			class='w-[440px]'
			onClose={props.close}
			footer={<Button onClick={props.close}>Cancel</Button>}
		>
			<SearchField
				value={words()}
				onValue={setWords}
				placeholder='Find a map'
				aria-label='Find a map'
				class='mb-2'
				data-open-map-search
				data-autofocus
			/>
			<div class='grid max-h-[60vh] gap-[3px] overflow-y-auto text-[13px]' data-open-map>
				<Show when={props.client.project.has()}>
					<h3 class={title}>In the project</h3>
					<Show
						when={filesFound()?.length}
						fallback={
							<p class={note}>
								{projectMaps()?.length
									? 'No map file has those words'
									: projectMaps()
										? 'No map files for this game yet: Save makes one'
										: 'Looking…'}
							</p>
						}
					>
						<Key each={filesFound()} by={(map) => map.name}>
							{(map) => (
								<Button
									variant='bare'
									class={`${control} flex items-center gap-2 text-left`}
									tip={`${props.client.project.folder(props.client.game)}/maps/${map().name}.vgmap.json`}
									onClick={() => void openFile(map().name)}
								>
									<MapThumb
										kept={`file:${map().name}:${map().modified}`}
										make={async () => {
											const { name, modified } = map()
											const loaded = await props.client.project.loadMap(props.client.game, name)
											return props.client.pictureOf(loaded, LIST_PICTURE, {}, `file:${name}:${modified}`)
										}}
									/>
									<span>
										{map().name} <small class='text-muted-foreground'>{new Date(map().modified).toLocaleDateString()}</small>
									</span>
								</Button>
							)}
						</Key>
					</Show>
					<h3 class={`${title} mt-2`}>In this browser</h3>
				</Show>
				<Show when={maps().length} fallback={<p class={note}>{stored().length ? 'No map has those words' : 'No maps saved in this browser yet'}</p>}>
					<Key each={maps()} by={(map) => map.id}>
						{(map) => (
							<div class='flex gap-[3px]'>
								<Button
									variant='bare'
									class={`${control} flex flex-1 items-center gap-2 text-left`}
									onClick={async () => {
										props.close()
										const loaded = await loadMap(map().id, storage)
										if (!loaded) props.client.say('That map could not be read')
										else if (await props.client.mayDiscard()) props.client.open(loaded, map().id)
									}}
								>
									<MapThumb
										picture={map().preview}
										kept={`browser:${map().id}:${map().saved}`}
										make={async () => {
											const { id, saved } = map()
											const loaded = await loadMap(id, storage)
											return loaded ? props.client.pictureOf(loaded, LIST_PICTURE, {}, `browser:${id}:${saved}`) : undefined
										}}
									/>
									<span>
										{map().name}{' '}
										<small class='text-muted-foreground'>
											{map().width}×{map().depth}
											{map().file ? ` · copy of ${map().file}` : ''}
										</small>
									</span>
								</Button>
								<Button
									variant='bare'
									class={removeButton}
									aria-label='Delete'
									tip='Delete from this browser'
									onClick={async () => {
										const sure = await overlays.confirm({ title: `Delete ${map().name} from this browser?`, yes: 'Delete', danger: true })
										if (sure) void deleteMap(map().id, storage).then(() => setMaps(listMaps(storage)))
									}}
								>
									<Icon name='close' size={14} />
								</Button>
							</div>
						)}
					</Key>
				</Show>
			</div>
		</Dialog>
	)
}

/** What the one who uses the editor sets it to, for every map and game (`EditorPrefs`) */
function Settings(props: { client: PanelClient; close: () => void; open?: boolean }) {
	const client = follow(props.client, 'prefs')
	return (
		<Dialog
			open={props.open ?? true}
			ark={{ onRequestDismiss: overLeaving }}
			title="The editor's settings"
			class='w-[440px]'
			onClose={props.close}
			footer={<Button onClick={props.close}>Done</Button>}
		>
			<div class='grid gap-3 text-[14px]' data-editor-settings>
				<Label class='flex items-center gap-2'>
					<span class='flex-1'>
						Theme
						<span class={`${note} block`}>
							How the editor looks: its own dark one, a light one, a classic one of wood and gold, black and orange, or the game's own
						</span>
					</span>
					<Select
						size='sm'
						class='w-32'
						wide={false}
						aria-label='Theme'
						data-editor-theme-select
						// a game's theme by its id; one the editor does not have shows as Dark, which it is in
						value={client().themes.some((theme) => theme.id === client().prefs.theme) ? client().prefs.theme : client().themeLook().base}
						onValue={(theme) => props.client.setPrefs({ theme })}
						options={[
							{ value: 'dark', label: 'Dark' },
							{ value: 'light', label: 'Light' },
							{ value: 'classic', label: 'Classic' },
							{ value: 'orange', label: 'Orange' },
							// the game's own, after the editor's
							...client().themes.map((theme) => ({ value: theme.id, label: theme.label }))
						]}
					/>
				</Label>
				<Label class='flex items-center gap-2'>
					<span class='flex-1'>
						Size of the interface
						<span class={`${note} block`}>The bars, rails, panels and tools, smaller or bigger; the scene as it is</span>
					</span>
					<Select
						size='sm'
						class='w-28'
						wide={false}
						aria-label='Size of the interface'
						data-editor-ui-scale
						value={String(client().prefs.uiScale)}
						options={UI_SCALES.map((scale) => ({ value: String(scale), label: scale === 1 ? 'As it is' : `${Math.round(scale * 100)}%` }))}
						onValue={(value) => props.client.setPrefs({ uiScale: Number(value) })}
					/>
				</Label>
				<Label class='flex items-center gap-2'>
					<Checkbox checked={client().prefs.inspectorOnSelect} onValue={(checked) => props.client.setPrefs({ inspectorOnSelect: checked })} />
					<span class='flex-1'>
						Open the Inspector when something is selected
						<span class={`${note} block`}>Closed, it opens from its icon on the right</span>
					</span>
				</Label>
				<Label class='flex items-center gap-2'>
					<span class='flex-1'>
						Steps of history kept
						<span class={`${note} block`}>How far back undo goes: the oldest steps go first</span>
					</span>
					<NumberField
						size='sm'
						class='w-24'
						min={HISTORY_STEPS.min}
						max={HISTORY_STEPS.max}
						step={50}
						value={client().prefs.historySteps}
						onValue={(steps) => props.client.setPrefs({ historySteps: steps })}
					/>
				</Label>
				<Label class='flex items-center gap-2'>
					<span class='flex-1'>
						Keep a draft
						<span class={`${note} block`}>
							Of the map's changes not saved, in this browser while it has them (not halfway through a drag): offered again if the page goes before
							they are saved
						</span>
					</span>
					<Select
						size='sm'
						class='w-32'
						wide={false}
						aria-label='Keep a draft'
						data-editor-draft-every
						value={String(client().prefs.draftEvery)}
						options={DRAFT_EVERY.map((every) => ({
							value: String(every),
							label: every === 0 ? 'Never' : every < 60 ? `Every ${every} s` : every === 60 ? 'Every minute' : `Every ${every / 60} min`
						}))}
						onValue={(value) => props.client.setPrefs({ draftEvery: Number(value) as DraftEvery })}
					/>
				</Label>
				<p class={`${title} mt-1`}>Editing</p>
				<Label class='flex items-center gap-2'>
					<span class='flex-1'>
						Camera speed
						<span class={`${note} block`}>How fast the view goes by the arrows, W A S D and its edges, and turns by Q and E</span>
					</span>
					<Select
						size='sm'
						class='w-28'
						wide={false}
						aria-label='Camera speed'
						data-editor-camera-speed
						value={String(client().prefs.cameraSpeed)}
						options={CAMERA_SPEEDS.map((speed) => ({ value: String(speed), label: speed === 1 ? 'As it is' : `${speed}×` }))}
						onValue={(value) => props.client.setPrefs({ cameraSpeed: Number(value) })}
					/>
				</Label>
				<Label class='flex items-center gap-2'>
					<span class='flex-1'>
						Grid
						<span class={`${note} block`}>What places snap to while the handles snap, in cells; what is put down too</span>
					</span>
					<Select
						size='sm'
						class='w-28'
						wide={false}
						aria-label='Grid'
						data-editor-grid
						value={String(client().prefs.grid)}
						options={GRID_STEPS.map((step) => ({ value: String(step), label: step === 1 ? 'A cell' : `${step} of a cell` }))}
						onValue={(value) => props.client.setPrefs({ grid: Number(value) as (typeof GRID_STEPS)[number] })}
					/>
				</Label>
				<Label class='flex items-center gap-2'>
					<span class='flex-1'>
						Angle step
						<span class={`${note} block`}>What turns snap to, in degrees</span>
					</span>
					<Select
						size='sm'
						class='w-28'
						wide={false}
						aria-label='Angle step'
						value={String(client().prefs.angleStep)}
						options={ANGLE_STEPS.map((step) => ({ value: String(step), label: `${step}°` }))}
						onValue={(value) => props.client.setPrefs({ angleStep: Number(value) as (typeof ANGLE_STEPS)[number] })}
					/>
				</Label>
				<Label class='flex items-center gap-2'>
					<span class='flex-1'>
						Size step
						<span class={`${note} block`}>What sizes snap to, as a part of the size</span>
					</span>
					<Select
						size='sm'
						class='w-28'
						wide={false}
						aria-label='Size step'
						value={String(client().prefs.scaleStep)}
						options={SCALE_STEPS.map((step) => ({ value: String(step), label: `${Math.round(step * 100)}%` }))}
						onValue={(value) => props.client.setPrefs({ scaleStep: Number(value) as (typeof SCALE_STEPS)[number] })}
					/>
				</Label>
				<Label class='flex items-center gap-2'>
					<Checkbox
						checked={client().prefs.snapByDefault}
						onValue={(checked) => (
							props.client.setPrefs({ snapByDefault: checked }),
							(props.client.tool.gizmo.snap = checked),
							props.client.changes.mark('tool')
						)}
					/>
					<span class='flex-1'>
						Snap from the start
						<span class={`${note} block`}>
							The handles and what is put down snap as the editor opens; Ctrl held while putting down does the other
						</span>
					</span>
				</Label>
				<Graphics client={props.client} />
			</div>
		</Dialog>
	)
}

/** What drawing the editor's view costs (`EditorPrefs.graphics`): a game's presets, or each knob, and what draws */
function Graphics(props: { client: PanelClient }) {
	const client = follow(props.client, 'prefs')
	const graphics = () => client().prefs.graphics
	const set = (change: Partial<EditorGraphics>) => props.client.setPrefs({ graphics: { ...graphics(), ...change } })
	const row = 'flex items-center gap-2'
	return (
		<section class='grid gap-3 border-t border-border pt-3' data-editor-graphics>
			<h3 class={title}>Graphics</h3>
			<Label class={row}>
				<span class='flex-1'>
					Quality
					<span class={`${note} block`}>Sets everything below at once, as a game's presets do</span>
				</span>
				<Select
					size='sm'
					wide={false}
					class='w-28'
					value={graphicsPreset(graphics())}
					options={(['low', 'medium', 'high', 'custom'] as const).map((value) => ({
						value,
						label: PRESET_LABELS[value],
						disabled: value === 'custom'
					}))}
					onValue={(preset) => preset !== 'custom' && set(presetGraphics(preset as QualityPreset))}
				/>
			</Label>
			<Label class={row}>
				<span class='flex-1'>Shadows</span>
				<Select
					size='sm'
					wide={false}
					class='w-28'
					value={graphics().shadows}
					options={[
						{ value: 'off', label: 'None' },
						{ value: 'low', label: 'Low' },
						{ value: 'medium', label: 'Medium' },
						{ value: 'high', label: 'High' }
					]}
					onValue={(shadows) => set({ shadows: shadows as EditorGraphics['shadows'] })}
				/>
			</Label>
			<Label class={row}>
				<span class='flex-1'>
					Lights
					<span class={`${note} block`}>Lamps, torches and what glows at night: the nearest few, or all of them</span>
				</span>
				<Select
					size='sm'
					wide={false}
					class='w-28'
					value={graphics().lights}
					options={[
						{ value: 'off', label: 'None' },
						{ value: 'low', label: 'Nearest' },
						{ value: 'high', label: 'All' }
					]}
					onValue={(lights) => set({ lights: lights as EditorGraphics['lights'] })}
				/>
			</Label>
			<Label class={row}>
				<span class='flex-1'>
					Glow
					<span class={`${note} block`}>What shines, a lamp’s glass, a rune, magic, glowing past its edges</span>
				</span>
				<Select
					size='sm'
					wide={false}
					class='w-28'
					value={graphics().glow}
					options={[
						{ value: 'off', label: 'None' },
						{ value: 'low', label: 'Soft' },
						{ value: 'high', label: 'Sharp' }
					]}
					onValue={(glow) => set({ glow: glow as EditorGraphics['glow'] })}
				/>
			</Label>
			<Label class={row}>
				<span class='flex-1'>
					Finished picture
					<span class={`${note} block`}>Tone, colours and bloom over the picture, as the game and the map say</span>
				</span>
				<Select
					size='sm'
					wide={false}
					class='w-28'
					value={graphics().picture}
					options={[
						{ value: 'off', label: 'Off' },
						{ value: 'on', label: 'On' }
					]}
					onValue={(picture) => set({ picture: picture as EditorGraphics['picture'] })}
				/>
			</Label>
			<Label class={row}>
				<span class='flex-1'>
					Ambient occlusion
					<span class={`${note} block`}>Creases and the feet of what stands darker, where the game or the map asks for it</span>
				</span>
				<Select
					size='sm'
					wide={false}
					class='w-28'
					value={graphics().occlusion}
					options={[
						{ value: 'off', label: 'None' },
						{ value: 'low', label: 'Soft' },
						{ value: 'high', label: 'Sharp' }
					]}
					onValue={(occlusion) => set({ occlusion: occlusion as EditorGraphics['occlusion'] })}
				/>
			</Label>
			<Label class={row}>
				<span class='flex-1'>
					Render resolution {Math.round(graphics().renderScale * 100)}%
					<span class={`${note} block`}>Lower draws fewer pixels: faster, softer. The panels stay sharp</span>
				</span>
				<Slider
					show={false}
					class='w-28'
					min={0.25}
					max={1}
					step={0.05}
					value={graphics().renderScale}
					onCommit={(renderScale) => set({ renderScale })}
				/>
			</Label>
			<Label class={row}>
				<span class='flex-1'>
					Smooth edges
					<span class={`${note} block`}>
						FXAA: a cheap pass. TAA: the last frames blended, smooths shading too. MSAA: the GPU's four samples of each pixel, the dearest by far,
						from when the editor opens again
					</span>
				</span>
				<Select
					size='sm'
					class='w-28'
					wide={false}
					aria-label='Smooth edges'
					value={graphics().antialias}
					onValue={(antialias) => set({ antialias: antialiasOf(antialias) })}
					options={ANTIALIAS.map((value) => ({ value, label: ANTIALIAS_LABELS[value] }))}
				/>
			</Label>
			<Label class={row}>
				<span class='flex-1'>
					Frames a second at most
					<span class={`${note} block`}>
						Fewer spare the battery, the fans and a GPU that runs hot. A game played here has its own, in its settings
					</span>
				</span>
				<Select
					size='sm'
					class='w-28'
					wide={false}
					aria-label='Frames a second at most'
					value={String(client().prefs.maxFps)}
					// a cap set in code that the list does not have is shown with it
					options={[...new Set<number>([...FRAME_CAPS, client().prefs.maxFps])]
						.sort((a, b) => a - b)
						.map((fps) => ({ value: String(fps), label: frameCapLabel(fps) }))}
					onValue={(fps) => props.client.setPrefs({ maxFps: Number(fps) })}
				/>
			</Label>
			<Label class={row}>
				<span class='flex-1'>
					Frame budget
					<span class={`${note} block`}>
						What a frame may spend on the work done in pieces: the switches of level, the scenery merged, the units' skeletons. Less keeps every frame
						short, more gets it done sooner. A game played here has its own
					</span>
				</span>
				<Select
					size='sm'
					class='w-28'
					wide={false}
					aria-label='Frame budget'
					value={String(client().prefs.frameBudget)}
					// a budget set in code that the list does not have is shown with it
					options={[...new Set<number>([...FRAME_BUDGETS, client().prefs.frameBudget])]
						.sort((a, b) => a - b)
						.map((ms) => ({ value: String(ms), label: ms > 0 ? `${ms} ms` : 'No limit' }))}
					onValue={(ms) => props.client.setPrefs({ frameBudget: Number(ms) })}
				/>
			</Label>
			<Label class={row} data-tip='Left alone a few seconds: no key, no pointer, nothing changing. A hand on it draws as always again'>
				<span class='flex-1'>
					When left alone
					<span class={`${note} block`}>
						As always: the water, the grass and the units go on. Slower, or stopped, spares the GPU while the editor waits
					</span>
				</span>
				<Select
					size='sm'
					class='w-36'
					wide={false}
					searchable={false}
					aria-label='When left alone'
					value={client().prefs.whenIdle}
					options={WHEN_IDLE.map(({ value, label }) => ({ value, label }))}
					onValue={(whenIdle) => props.client.setPrefs({ whenIdle: whenIdle as WhenIdle })}
				/>
			</Label>
		</section>
	)
}

/** The name a layout is kept under */
/** A prefab renamed (and tagged, for the search), or copied under another name */
function PrefabName(props: { client: PanelClient; close: () => void; open?: boolean }) {
	const asked = props.client.shellState.prefabNaming ?? { purpose: 'rename' as const, name: '' }
	const file = props.client.prefabFiles.get(asked.name)
	const [name, setName] = createSignal(asked.purpose === 'rename' ? asked.name : `${asked.name}-${asked.purpose === 'variant' ? 'variant' : 'copy'}`)
	const [tags, setTags] = createSignal(file?.tags?.join(', ') ?? '')
	const clean = (value: string) => value.trim().replace(/[^a-z0-9_-]+/gi, '-')
	const taken = () => name() !== asked.name && props.client.prefabFiles.has(name())
	const keep = () => {
		const to = clean(name())
		if (!to || taken()) return
		const words = tags()
			.split(/[,\s]+/)
			.map((tag) => tag.trim())
			.filter(Boolean)
		if (asked.purpose === 'rename') void props.client.clipboard.renamePrefab(asked.name, to, words).then((renamed) => props.client.said(renamed))
		else if (asked.purpose === 'variant') void props.client.clipboard.makeVariant(asked.name, to).then((made) => props.client.said(made))
		else void props.client.clipboard.duplicatePrefab(asked.name, to).then((copied) => props.client.said(copied))
		props.close()
	}
	return (
		<Dialog
			open={props.open ?? true}
			ark={{ onRequestDismiss: overLeaving }}
			title={
				asked.purpose === 'rename'
					? `Rename the prefab ${asked.name}`
					: asked.purpose === 'variant'
						? `A variant of the prefab ${asked.name}`
						: `Copy the prefab ${asked.name}`
			}
			class='w-[380px]'
			onClose={props.close}
			footer={
				<>
					<Button onClick={props.close}>Cancel</Button>
					<Button variant='primary' disabled={!clean(name()) || taken()} onClick={keep}>
						{asked.purpose === 'rename' ? 'Rename' : asked.purpose === 'variant' ? 'Make it' : 'Copy'}
					</Button>
				</>
			}
		>
			<Label class='grid gap-1 text-[14px]'>
				Its name: letters, numbers and dashes
				<TextField
					variant='bare'
					class={`${input} w-full`}
					data-autofocus
					data-prefab-name
					value={name()}
					onInput={(e) => setName(e.currentTarget.value)}
					onKeyDown={(e) => e.key === 'Enter' && keep()}
				/>
			</Label>
			<Show when={taken()}>
				<p class={note}>There is a prefab {name()} already</p>
			</Show>
			<Show when={asked.purpose === 'rename'}>
				<Label class='mt-2 grid gap-1 text-[14px]'>
					Words it is found by, apart
					<TextField
						variant='bare'
						class={`${input} w-full`}
						data-prefab-tags
						value={tags()}
						placeholder='gate, wall, outpost'
						onInput={(e) => setTags(e.currentTarget.value)}
					/>
				</Label>
			</Show>
		</Dialog>
	)
}

function LayoutName(props: { client: PanelClient; close: () => void; open?: boolean }) {
	const [name, setName] = createSignal('')
	const keep = () => {
		if (!name().trim()) return
		props.client.dock?.layouts.save(name())
		props.close()
	}
	return (
		<Dialog
			open={props.open ?? true}
			ark={{ onRequestDismiss: overLeaving }}
			title='Keep this layout'
			class='w-[380px]'
			onClose={props.close}
			footer={
				<>
					<Button onClick={props.close}>Cancel</Button>
					<Button variant='primary' disabled={!name().trim()} onClick={keep}>
						Keep
					</Button>
				</>
			}
		>
			<Label class='grid gap-1 text-[14px]'>
				Its name, in the Window menu
				<TextField
					variant='bare'
					class={`${input} w-full`}
					data-autofocus
					data-layout-name
					value={name()}
					placeholder='My layout'
					onInput={(e) => setName(e.currentTarget.value)}
					onKeyDown={(e) => e.key === 'Enter' && keep()}
				/>
			</Label>
			<p class={note}>The panels as they are now: which are open, where, how big. One of the same name is kept over</p>
		</Dialog>
	)
}

/**
 * The name to keep the map as a template under (File › Save as a template): letters, numbers and dashes, one of the same
 * name kept over (said first)
 */
function TemplateName(props: { client: PanelClient; close: () => void; open?: boolean }) {
	const [name, setName] = createSignal(
		props.client.map.name
			.trim()
			.replace(/[^a-z0-9_-]+/gi, '-')
			.replace(/^-+|-+$/g, '')
			.toLowerCase()
	)
	const clean = () =>
		name()
			.trim()
			.replace(/[^a-z0-9_-]+/gi, '-')
			.replace(/^-+/, '')
	const taken = () => props.client.templates.names().includes(clean())
	const keep = () => {
		if (!clean()) return
		void props.client.templates.save(clean()).catch((error: Error) => props.client.say(`The template could not be kept: ${error.message}`))
		props.close()
	}
	return (
		<Dialog
			open={props.open ?? true}
			ark={{ onRequestDismiss: overLeaving }}
			title='Save as a template'
			class='w-[380px]'
			onClose={props.close}
			footer={
				<>
					<Button onClick={props.close}>Cancel</Button>
					<Button variant='primary' disabled={!clean()} onClick={keep} data-template-save>
						{taken() ? 'Keep over it' : 'Keep'}
					</Button>
				</>
			}
		>
			<Label class='grid gap-1 text-[14px]'>
				Its name, in File › New: letters, numbers and dashes
				<TextField
					variant='bare'
					class={`${input} w-full`}
					data-autofocus
					data-template-name
					value={name()}
					placeholder='four-players'
					onInput={(e) => setName(e.currentTarget.value)}
					onKeyDown={(e) => e.key === 'Enter' && keep()}
				/>
			</Label>
			<Show when={taken()}>
				<p class={note}>There is a template {clean()} already: it is kept over</p>
			</Show>
			<p class={note}>
				The map's size, ground, cliffs and water, players, look, markers and settings, without what stands on it or is painted on it: kept in the
				game's templates/ folder
			</p>
		</Dialog>
	)
}

/**
 * A picture of the view (View › A picture of the view): at 1×, 2× or 4× the view's pixels, a PNG or a JPEG, kept among
 * the map's files by a name; once taken, shown, and made the map's preview by a button
 */
function ViewPictureDialog(props: { client: PanelClient; close: () => void; open?: boolean }) {
	const [scale, setScale] = createSignal('1')
	const [type, setType] = createSignal<'image/png' | 'image/jpeg'>('image/png')
	const [name, setName] = createSignal('view')
	const [taken, setTaken] = createSignal<ViewPicture>()
	const [busy, setBusy] = createSignal(false)
	const clean = () =>
		name()
			.trim()
			.replace(/[^a-z0-9_-]+/gi, '-')
			.replace(/^-+/, '')
	const take = () => {
		if (!clean() || busy()) return
		setBusy(true)
		props.client.viewPicture
			.save(clean(), { scale: Number(scale()), type: type() })
			.then(setTaken, (error: Error) => props.client.say(`No picture: ${error.message}`))
			.finally(() => setBusy(false))
	}
	return (
		<Dialog
			open={props.open ?? true}
			ark={{ onRequestDismiss: overLeaving }}
			title='A picture of the view'
			class='w-[420px]'
			onClose={props.close}
			footer={
				<>
					<Button onClick={props.close}>Close</Button>
					<Button variant='primary' disabled={!clean() || busy()} onClick={take} data-view-picture-take>
						{taken() ? 'Take another' : 'Take it'}
					</Button>
				</>
			}
		>
			<div class='grid gap-2 text-[14px]'>
				<Label class='flex items-center gap-2'>
					<span class='flex-1'>How big</span>
					<Select
						size='sm'
						class='w-44'
						wide={false}
						aria-label='How big'
						data-view-picture-scale
						value={scale()}
						onValue={setScale}
						options={VIEW_CAPTURE_SCALES.map((each) => {
							const size = props.client.viewPicture.sizeAt(each)
							return { value: String(each), label: `${each}× · ${size.width} × ${size.height}` }
						})}
					/>
				</Label>
				<Label class='flex items-center gap-2'>
					<span class='flex-1'>As</span>
					<Select
						size='sm'
						class='w-44'
						wide={false}
						aria-label='As'
						value={type()}
						onValue={(value) => setType(value as 'image/png' | 'image/jpeg')}
						options={[
							{ value: 'image/png', label: 'PNG, as it is' },
							{ value: 'image/jpeg', label: 'JPEG, smaller' }
						]}
					/>
				</Label>
				<Label class='grid gap-1'>
					Its name in the map's files (images/): letters, numbers and dashes
					<TextField
						variant='bare'
						class={`${input} w-full`}
						data-view-picture-name
						value={name()}
						onInput={(e) => setName(e.currentTarget.value)}
						onKeyDown={(e) => e.key === 'Enter' && take()}
					/>
				</Label>
				<Show when={taken()}>
					{(picture) => (
						<div class='grid gap-1.5' data-view-picture-taken={picture().path}>
							<img class='w-full rounded border border-border' src={picture().data} alt='' />
							<p class={note}>
								{picture().width} × {picture().height}, in the map's files as {picture().path}: kept with the map when it is saved (Ctrl+S)
							</p>
							<Button
								class='justify-self-start'
								data-view-picture-preview
								onClick={() => void props.client.viewPicture.usePreview(picture()).catch((error: Error) => props.client.say(error.message))}
							>
								Use as the map's preview
							</Button>
						</div>
					)}
				</Show>
				<p class={note}>
					What the camera looks at now, without the overlays, the selection or the flags at the starts. The preview is what lists of maps and a
					campaign's loading screen show
				</p>
			</div>
		</Dialog>
	)
}

/** The dialog of the editor that is open, if one is */
export function EditorDialogs(props: { client: PanelClient }) {
	const close = () => {
		props.client.shellState.close()
		props.client.changes.mark('dialog')
	}
	return (
		<>
			<Lingering when={props.client.shellState.dialog === 'open'}>
				{(open) => <OpenMap client={props.client} close={close} open={open()} />}
			</Lingering>
			<Lingering when={props.client.shellState.dialog === 'settings'}>
				{(open) => <Settings client={props.client} close={close} open={open()} />}
			</Lingering>
			<Lingering when={props.client.shellState.dialog === 'layout'}>
				{(open) => <LayoutName client={props.client} close={close} open={open()} />}
			</Lingering>
			<Lingering when={props.client.shellState.dialog === 'storage'}>{(open) => <StorageDialog close={close} open={open()} />}</Lingering>
			<Lingering when={props.client.shellState.dialog === 'generate'}>
				{(open) => <GenerateMap client={props.client} close={close} open={open()} />}
			</Lingering>
			<Lingering when={props.client.shellState.dialog === 'view-picture'}>
				{(open) => <ViewPictureDialog client={props.client} close={close} open={open()} />}
			</Lingering>
			<Lingering when={props.client.shellState.dialog === 'template-name'}>
				{(open) => <TemplateName client={props.client} close={close} open={open()} />}
			</Lingering>
			<Lingering when={props.client.shellState.dialog === 'prefab-name'}>
				{(open) => <PrefabName client={props.client} close={close} open={open()} />}
			</Lingering>
			<Lingering when={props.client.shellState.dialog === 'replace'}>
				{(open) => <Replace client={props.client} close={close} open={open()} />}
			</Lingering>
		</>
	)
}

/**
 * Replace with (FB4): a type, a doodad's model or a prefab replaced with another, on the selection or everywhere on
 * the map. What would be replaced is counted on the buttons; what is refused (a footprint that no longer fits) is said
 */
function Replace(props: { client: PanelClient; close: () => void; open?: boolean }) {
	const asked = props.client.shellState.replacing
	const ref = asked?.ref as Parameters<EditorClient['replaceWith']>[0] | undefined
	const [to, setTo] = createSignal('')
	const label = () => (ref ? referenceLabel(ref, props.client.registry) : '')
	const options = createMemo(() => {
		if (!ref) return []
		if ('type' in ref)
			return props.client.registry.units
				.all()
				.filter((def) => def.id !== ref.type)
				.map((def) => ({ value: def.id, label: `${def.name} (${def.id})` }))
		if ('model' in ref) {
			const models = new Set<string>([
				...(props.client.view.ground?.doodads ?? []),
				...props.client.assetIndex.all
					.filter((asset) => asset.kind === 'model' && asset.path.startsWith('models/'))
					.map((asset) => asset.path.slice('models/'.length)),
				...props.client.map.doodads.map((doodad) => doodad.model)
			])
			models.delete(ref.model)
			return [...models].sort().map((model) => ({ value: model, label: model }))
		}
		return [...props.client.prefabFiles.keys()]
			.filter((name) => name !== ref.prefab)
			.sort()
			.map((name) => ({ value: name, label: name }))
	})
	const count = (where: 'selection' | 'everywhere') => (ref ? props.client.replaceable(ref, where).length : 0)
	const go = (where: 'selection' | 'everywhere') => {
		if (!ref || !to()) return
		props.client.replaceWith(ref, to(), where)
		props.close()
	}
	return (
		<Dialog
			open={props.open ?? true}
			ark={{ onRequestDismiss: overLeaving }}
			title={`Replace ${label()}`}
			class='w-[420px]'
			onClose={props.close}
			footer={
				<>
					<Button onClick={props.close}>Cancel</Button>
					<Button disabled={!to() || !count('selection')} onClick={() => go('selection')} data-replace-selection>
						On the selection ({count('selection')})
					</Button>
					<Button variant='primary' disabled={!to() || !count('everywhere')} onClick={() => go('everywhere')} data-replace-everywhere>
						Everywhere ({count('everywhere')})
					</Button>
				</>
			}
		>
			<div class='grid gap-2 text-[14px]' data-replace-dialog>
				<Select aria-label='With' value={to()} placeholder='With…' options={options()} onValue={setTo} />
				<p class={note}>
					{ref && 'type' in ref
						? 'Each keeps its place, owner, facing, name and fields; one whose new footprint does not fit where it stands is left as it is'
						: ref && 'model' in ref
							? 'Each stays where it is, turned and sized as it was'
							: 'Each instance is placed anew from the other prefab where it stands; what was changed of it is dropped'}
					. One step to undo.
				</p>
			</div>
		</Dialog>
	)
}
