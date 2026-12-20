import { createSignal, For, onCleanup, onMount, Show } from 'solid-js'
import { clientSums } from '#editor/editor/sides'
import { patternDefs } from '@v12-engine/client/common'
import { type MapEnvironment } from '@v12-engine/engine'
import type { PanelClient } from '#editor/editor/panels'
import { cliffLookColor } from '#editor/editor/map/look'
import { chosen as chosenClass } from '#editor/ui/looks'
import { SliderRow, asPercent, ColourRow, Fold, asDegrees } from './rows'
import { follow, row, rowName, control, note, iconButton, removeButton, addButton, useTextures } from './shared'
import { assetDrop } from './assetDrop'
import { Icon } from './icons'
import { Button, cn, Label } from '@v12-engine/client/kit'
import { editGround } from './GroundEditor'
import { Checkbox, Select } from '@v12-engine/client/kit'
import { LookFoldRows, SkyAndMistSection } from './SkyAndMist'
import { LookRows } from './LookRows'
import { LookStore } from '#editor/editor/lookSettings'
import { WeatherSection } from './WeatherSection'
import { PresetSection } from './PresetSection'
import { CloudLayerSection } from './CloudLayerSection'
import { QualitySection } from './QualitySection'
import { PingsSection } from './PingsSection'
import { WaterfallsSection } from './WaterfallsSection'
import { AreaList } from './AreaList'
import type { MapCliff, MapEmitter, MapLamps, MapLight, MapTransition, WaterLook, WaterWaves } from '@v12-engine/client'
import { CLIFF_LOOKS_LAYER, UNPAINTED, WATER_EDGE, WATER_WAVES } from '@v12-engine/client/common'

/** The sounds that keep playing at places of the map: put down with their tool, changed here */
/**
 * How every light besides the sun goes on the map (`MapEnvironment.lamps`: brighter or dimmer, up earlier or later as
 * the sun goes down), the map's own lights to pick and look at, and the tool that puts them down
 */
function LightsSection(props: { client: PanelClient }) {
	const client = follow(props.client, 'map', 'selection', 'tool')
	const lamps = () => client().map.environment?.lamps ?? {}
	const lights = () => client().map.environment?.lights ?? []
	const set = (change: Partial<MapLamps>) =>
		props.client.edit((editor) => editor.look.setEnvironment({ lamps: { ...lamps(), ...change } }, 'Change how the lights go'))
	return (
		<>
			<SliderRow
				label='Brightness'
				value={lamps().brightness ?? 1}
				min={0}
				max={3}
				step={0.05}
				shown={asPercent}
				onChange={(brightness) => set({ brightness })}
			/>
			<SliderRow label='Come up at' value={lamps().from ?? 0.25} min={0} max={1} step={0.05} shown={asPercent} onChange={(from) => set({ from })} />
			<SliderRow label='Fully on at' value={lamps().full ?? 0.75} min={0} max={1} step={0.05} shown={asPercent} onChange={(full) => set({ full })} />
			<p class={note}>How dark it is (0% day, 100% night) when the lights that are on at night start to come up, and when they are fully on.</p>
			<div class='flex flex-wrap gap-1'>
				<Button
					variant='bare'
					class={cn(control, { [chosenClass]: client().tool.picked.kind === 'light' })}
					onClick={() => props.client.setTool({ kind: 'light' })}
					tip='Click the map to put a light down, drag one to move it'
				>
					Put lights down
				</Button>
				<Button
					variant='bare'
					class={control}
					onClick={() => props.client.screen.showHour(23)}
					tip='The map at night, to see its lights: Time of day sets the hour'
				>
					See it at night
				</Button>
			</div>
			<For each={lights()}>
				{(light) => (
					<div
						class={`flex items-center gap-1 p-1 ${client().selection.ids('lights').has(light.id) ? 'bg-panel-raised' : 'rounded-panel bg-panel-deep'}`}
					>
						<span
							class='size-3 flex-none rounded-full border border-border'
							style={{ background: `rgb(${(light.color ?? [1, 0.78, 0.5]).map((c) => Math.round(c * 255)).join(',')})` }}
						/>
						<Button
							variant='bare'
							class='min-w-0 flex-1 truncate text-left hover:text-accent'
							onClick={() => props.client.selection.showTarget({ light: light.id })}
						>
							{light.name ?? `Light ${light.id}`}
						</Button>
						<Button
							variant='bare'
							aria-label='Take it away'
							class={removeButton}
							tip='Take it away'
							onClick={() => props.client.edit((editor) => editor.look.removeLights([light.id]))}
						>
							<Icon name='close' size={14} />
						</Button>
					</div>
				)}
			</For>
			<p class={note}>
				Lights of models (a lamppost's lantern, a torch) are the game's: set up on a model, or in the game's view (`GameView.ground.scenery`).
			</p>
		</>
	)
}

/**
 * The Look panel's Detail: how much detail things are drawn with by their distance on this map
 * (`MapEnvironment.detail`), over the game's (`GameView.world.detail`): lighter levels from far, nothing past a distance,
 * shadows at a coarser level
 */
function DetailSection(props: { client: PanelClient }) {
	const client = follow(props.client, 'map')
	const environment = () => client().map.environment ?? {}
	const store = new LookStore(props.client, environment, { detail: props.client.detail.look })
	return (
		<>
			<LookRows store={store} defs={store.listIn('Detail')} />
			<Show when={environment().detail !== undefined}>
				<Button
					variant='bare'
					class={control}
					onClick={() => props.client.edit((editor) => editor.look.setEnvironment({ detail: undefined }, 'Detail as the game has it'))}
				>
					As the game has it
				</Button>
			</Show>
			<p class={note}>
				A tree a few pixels tall needs few of its triangles. A model's own levels are set up on it (Set up as a unit, the Model view), a doodad's in
				the Inspector; View › Detail levels shows what is drawn at which, and Metrics what it saves.
			</p>
		</>
	)
}

/**
 * The Look panel's Shadows: which things cast the sun's shadow on this map (`MapEnvironment.shadows`), over the game's
 * (`GameView.world.shadows`): small things far from the camera do not
 */
function ShadowsSection(props: { client: PanelClient }) {
	const client = follow(props.client, 'map')
	const environment = () => client().map.environment ?? {}
	const store = new LookStore(props.client, environment, { shadows: props.client.drawing.sceneShadows.look })
	return (
		<>
			<LookRows store={store} defs={store.listIn('Shadows')} />
			<Show when={environment().shadows !== undefined}>
				<Button
					variant='bare'
					class={control}
					onClick={() => props.client.edit((editor) => editor.look.setEnvironment({ shadows: undefined }, 'Shadows as the game has them'))}
				>
					As the game has them
				</Button>
			</Show>
			<p class={note}>
				A shadow a few pixels across is not seen, and each thing costs a draw in every part of the shadows it falls in. The game's code can also
				decide thing by thing (`GameView.world.shadows`, `casts`).
			</p>
		</>
	)
}

/**
 * The Look panel's See through: trees and scenery seen through where they hide units on this map
 * (`MapEnvironment.seeThrough`), over the game's (`GameView.world.seeThrough`). Seen in Play here: the editor's own view
 * draws everything whole, to place it
 */
function SeeThroughSection(props: { client: PanelClient }) {
	const client = follow(props.client, 'map')
	const environment = () => client().map.environment ?? {}
	const own = props.client.options.view.world?.seeThrough
	const store = new LookStore(props.client, environment, { seeThrough: typeof own === 'object' ? own : own === false ? { on: false } : undefined })
	return (
		<>
			<LookRows store={store} defs={store.listIn('See through')} />
			<Show when={environment().seeThrough !== undefined}>
				<Button
					variant='bare'
					class={control}
					onClick={() => props.client.edit((editor) => editor.look.setEnvironment({ seeThrough: undefined }, 'See through as the game has it'))}
				>
					As the game has it
				</Button>
			</Show>
			<p class={note}>
				Seen in Play here and in the game; the editor's view draws everything whole. The game's code can pick the units and decide thing by thing
				(`GameView.world.seeThrough`, `client.seeThrough`).
			</p>
		</>
	)
}

/**
 * The Look panel's Picture: how the picture is finished on this map (`MapEnvironment.picture`), over the game's
 * (`GameView.world.picture`): by day, and a look of its own at night, seen at once in the view
 */
function PictureSection(props: { client: PanelClient }) {
	const client = follow(props.client, 'map')
	const environment = () => client().map.environment ?? {}
	const own = props.client.options.view.world?.picture
	const context = { picture: typeof own === 'object' ? own : undefined }
	const store = new LookStore(props.client, environment, context)
	// the zone shown whole wherever the camera is, to set it from afar
	const [shown, setShown] = createSignal(props.client.screen.shownZone)
	const show = (id: number | undefined) => {
		props.client.screen.showZone(id)
		setShown(id)
	}
	onCleanup(() => props.client.screen.shownZone !== undefined && props.client.screen.showZone(undefined))
	// the game's own passes, each on or off in this view
	const passes = props.client.screen.passes
	const [drawn, setDrawn] = createSignal(passes.map((pass) => pass.enabled))
	const starting = (prefix: string) => store.list().filter((def) => def.id.startsWith(prefix))
	return (
		<>
			<LookRows store={store} defs={starting('picture.')} />
			<LookRows store={store} defs={store.list().filter((def) => def.id === 'pictureNight')} />
			<Show when={environment().picture?.night}>
				<p class={note}>At night, once the lights are fully on: what is not set here is as by day.</p>
				<LookRows store={store} defs={starting('pictureNight.')} />
			</Show>
			<div class='flex flex-wrap gap-1'>
				<Button variant='bare' class={control} onClick={() => props.client.screen.showHour(23)} tip='The map at night: Time of day sets the hour'>
					See it at night
				</Button>
				<Button variant='bare' class={control} onClick={() => props.client.screen.showHour(12)} tip='The map at noon'>
					By day
				</Button>
				<Button
					variant='bare'
					class={control}
					disabled={!environment().picture}
					onClick={() => props.client.edit((editor) => editor.look.setEnvironment({ picture: undefined }, "Put the picture back to the game's"))}
					tip="This map's picture taken away: the game's, or nothing done to it"
				>
					As the game's
				</Button>
			</div>
			<p class={note}>
				Tone, colours, bloom and the rest are drawn where the editor's graphics (and the players' quality) have the finished picture on; occlusion
				where they have it on too.
			</p>
			<p class={`${note} mt-2`}>
				Zones: parts of the map with a picture of their own, and their own mist and light if they say, blended in as the camera looks into them.
			</p>
			<AreaList
				client={props.client}
				for='picture'
				what='a look of its own'
				store={store}
				context={context}
				overRegion={(name) =>
					props.client.edit((editor) => editor.look.add('pictureZones', { shape: { region: name } }, `Give ${name} a picture of its own`))
				}
				actions={(id) => (
					<Button
						variant='bare'
						aria-label='See it here'
						class={cn(iconButton, { [chosenClass]: shown() === id })}
						tip='Its look, mist and light shown wherever the camera is, to set it from afar: again to see it as the camera looks'
						data-picture-zone-shown={shown() === id ? '' : undefined}
						onClick={() => show(shown() === id ? undefined : id)}
					>
						<Icon name='shown' size={14} />
					</Button>
				)}
			/>
			<Show when={passes.length}>
				<p class={`${note} mt-2`}>The game's own passes over the picture (`GameView.world.passes`): untick one to see the picture here without it.</p>
				<For each={passes}>
					{(pass, index) => (
						<Label class={row} data-picture-pass={pass.name}>
							<Checkbox
								checked={drawn()[index()]}
								onValue={(checked) => {
									props.client.screen.drawPass(pass, checked)
									setDrawn(passes.map((each) => each.enabled))
								}}
							/>
							<span class={`${rowName} flex-1`}>{pass.name}</span>
							<span class={note}>before {pass.before}</span>
						</Label>
					)}
				</For>
			</Show>
		</>
	)
}

function SoundsSection(props: { client: PanelClient }) {
	const client = follow(props.client, 'map', 'selection', 'tool')
	const [names, setNames] = createSignal<string[]>([])
	onMount(() => void props.client.assets.ready.then(() => setNames(props.client.assets.soundNames())))
	const emitters = () => client().doc.look.items('sounds')
	const tool = () => client().tool.picked
	const chosen = () => (tool().kind === 'sound' ? (tool() as { sound: string }).sound : (names()[0] ?? ''))
	const edit = (id: number, change: Partial<MapEmitter>) => props.client.edit((editor) => editor.look.set('sounds', id, change))
	return (
		<>
			<Label class={row} {...assetDrop(['sound'], (sound) => props.client.setTool({ kind: 'sound', sound }))}>
				<span class={`${rowName} flex-1`}>New ones play</span>
				<Select
					searchable
					size='sm'
					class='min-w-0 flex-1'
					value={chosen()}
					options={[...names().map((name) => ({ value: name, label: name }))]}
					onValue={(value) => props.client.setTool({ kind: 'sound', sound: value })}
				/>
			</Label>
			<Button
				variant='bare'
				class={cn(control, { [chosenClass]: tool().kind === 'sound' })}
				disabled={!names().length}
				onClick={() => props.client.setTool({ kind: 'sound', sound: chosen() })}
				tip='Click the map to put one down, drag one to move it'
			>
				Put sounds down
			</Button>
			<For each={emitters()}>
				{(emitter) => (
					<div class={`grid gap-1 p-1.5 ${client().tool.emitter === emitter.id ? 'bg-panel-raised' : 'rounded-panel bg-panel-deep'}`}>
						<div class='flex items-center gap-1' {...assetDrop(['sound'], (sound) => edit(emitter.id, { sound }))}>
							<Select
								searchable
								size='sm'
								class='min-w-0 flex-1'
								value={emitter.sound}
								options={[...(names().includes(emitter.sound) ? names() : [emitter.sound, ...names()]).map((name) => ({ value: name, label: name }))]}
								onValue={(value) => edit(emitter.id, { sound: value })}
							/>
							<Button
								variant='bare'
								class={iconButton}
								tip='Look at it'
								onClick={() => props.client.framing.focusOn(emitter)}
								aria-label='Look at it'
							>
								<Icon name='locate' size={14} />
							</Button>
							<Button
								variant='bare'
								aria-label='Take it away'
								class={removeButton}
								tip='Take it away'
								onClick={() => props.client.edit((editor) => editor.look.remove('sounds', [emitter.id]))}
							>
								<Icon name='close' size={14} />
							</Button>
						</div>
						<SliderRow label='Heard to' value={emitter.reach} min={1} max={40} step={0.5} onChange={(reach) => edit(emitter.id, { reach })} />
						<SliderRow
							label='Volume'
							value={emitter.volume}
							min={0}
							max={1}
							step={0.05}
							shown={asPercent}
							onChange={(volume) => edit(emitter.id, { volume })}
						/>
					</div>
				)}
			</For>
			<Label class={row}>
				<Checkbox checked={client().screen.hearing} onValue={(checked) => props.client.screen.hear(checked)} />
				<span class={rowName}>Hear them here, and the music</span>
			</Label>
			<p class={note}>A sound made to loop, heard loudest at its middle and not at all past its reach, from where the camera looks.</p>
		</>
	)
}

/** The music of the map: the tracks played one after the other, or the game's */
function MusicSection(props: { client: PanelClient }) {
	const client = follow(props.client, 'map')
	const [tracks, setTracks] = createSignal<string[]>([])
	onMount(() => {
		const own = props.client.assets.manifest.music
		if (!props.client.project.has()) {
			setTracks([...own])
			return
		}
		// the shared tracks are only known by what is in their folder
		void props.client.project.listAssets(props.client.assets.folder).then(
			({ own: mine, shared }) =>
				setTracks(
					[
						...new Set(
							[...mine, ...shared].filter((asset) => asset.kind === 'music').map((asset) => asset.path.slice('sounds/music/'.length, -'.mp3'.length))
						)
					].sort()
				),
			() => setTracks([...own])
		)
	})
	const music = () => client().map.environment?.music
	const set = (next: string[] | undefined) =>
		props.client.edit((editor) => editor.look.setEnvironment({ music: next?.length ? next : undefined }, 'Change the music'))
	return (
		<>
			<Show when={tracks().length} fallback={<p class={note}>There is no music in sounds/music to play</p>}>
				<For each={tracks()}>
					{(track) => (
						<Label class={row}>
							<Checkbox
								checked={music()?.includes(track) ?? false}
								onValue={(checked) => set(checked ? [...(music() ?? []), track] : (music() ?? []).filter((name) => name !== track))}
							/>
							<span class={rowName}>{track}</span>
						</Label>
					)}
				</For>
			</Show>
			<p class={note}>{music()?.length ? `Played in this order: ${music()!.join(', ')}` : "The game's music, as nothing is ticked"}</p>
		</>
	)
}

const clock = (hour: number) => `${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.round((hour % 1) * 60) % 60).padStart(2, '0')}`

/** The patterns a border's texture or the cliffs' can be made of in code, where there is no picture: the game's own first, then the client's */
const patternOptions = (client: PanelClient) => patternDefs(client.view.ground?.patterns).map(({ id, def }) => ({ value: id, label: def.name }))

/**
 * The faces of the map's cliffs (`MapCliff`), over the game's rock: a picture of its own or a pattern made in code in a
 * colour, and its Ground editor (Adjust…) for how large, seamless and adjusted it is. All of them, or the walls of the
 * cliffs topped by a tile (`MapCliff.tiles`): Under picks which
 */
function CliffsSection(props: { client: PanelClient }) {
	const client = follow(props.client, 'map')
	/** Whose walls are edited: every cliff's (''), or those topped by a tile, by its id */
	const [under, setUnder] = createSignal('')
	const all = () => client().map.environment?.cliff
	const cliff = () => (under() ? all()?.tiles?.[under()] : all())
	const known = useTextures(props)
	const tileName = (id: string) => client().tiles.find((tile) => tile.id === id)?.name ?? id
	const set = (change: Partial<MapCliff> | undefined) =>
		props.client.edit((editor) => editor.look.setCliff(change, under() || undefined, 'Change the cliffs'))
	return (
		<div class='grid gap-1' data-look-cliffs>
			<p class={note}>The faces of the map's cliffs, over the game's rock; the ground on a cliff's top hangs over its edge.</p>
			<Label class={row} data-tip='Every cliff, or the walls of the cliffs whose top is painted with a tile'>
				<span class={`${rowName} flex-1`}>Under</span>
				<Select
					searchable
					size='sm'
					class='min-w-0 flex-1'
					value={under()}
					options={[
						{ value: '', label: 'Every cliff' },
						...client().map.tileset.map((id) => ({ value: id, label: `${tileName(id)}${all()?.tiles?.[id] ? ' •' : ''}` }))
					]}
					onValue={setUnder}
				/>
			</Label>
			<Label
				class={row}
				data-tip='A picture in textures/, laid along the faces: or drop one of the Assets panel here'
				{...assetDrop(['texture'], (texture) => set({ texture }))}
			>
				<span class={`${rowName} flex-1`}>Texture</span>
				<Select
					searchable
					size='sm'
					class='min-w-0 flex-1'
					value={cliff()?.texture ?? ''}
					none='None: made in code'
					options={known().map((path) => ({ value: path, label: path }))}
					onValue={(value) => set({ texture: value || undefined })}
				/>
			</Label>
			<Show when={!cliff()?.texture}>
				<Label class={row}>
					<span class={`${rowName} flex-1`}>Made of</span>
					<Select
						searchable
						size='sm'
						class='min-w-0 flex-1'
						value={cliff()?.pattern ?? 'rock'}
						options={patternOptions(props.client)}
						onValue={(value) => set({ pattern: value === 'rock' ? undefined : value })}
					/>
				</Label>
				<ColourRow label='Colour' value={cliff()?.color ?? [0.5, 0.48, 0.45]} onChange={(color) => set({ color })} />
			</Show>
			<div class='flex gap-1'>
				<Button
					variant='bare'
					class={control}
					tip='How large, seamless and adjusted it is: the Ground editor'
					onClick={() => editGround({ kind: 'cliff', ...(under() && { tile: under() }) })}
				>
					Adjust…
				</Button>
				<Button
					variant='bare'
					class={control}
					disabled={!cliff()}
					tip={under() ? 'The walls of every cliff again' : "The game's rock again"}
					onClick={() => set(undefined)}
				>
					{under() ? 'As every cliff' : "As the game's"}
				</Button>
			</div>
			<Show when={!under()}>
				<CliffLooksRows client={props.client} />
			</Show>
		</div>
	)
}

/**
 * The looks of the walls of cliffs painted on the map (`MapCliff.looks`): each in its colour, its brush (Paint), its
 * shape and rocks (Adjust…), taken away; a new one made, picked to paint with and opened. The eraser takes the looks off
 * the walls painted, to the map's or their tile's
 */
function CliffLooksRows(props: { client: PanelClient }) {
	const client = follow(props.client, 'map', 'tool')
	const looks = () => client().map.environment?.cliff?.looks ?? []
	const painting = (id: number) => {
		const { picked: tool, brush } = client().tool
		return tool.kind === 'brush' && tool.brush === 'cells' && brush.cellLayer === CLIFF_LOOKS_LAYER && (brush.cellValue ?? 1) === id
	}
	const colorOf = (id: number) =>
		`rgb(${cliffLookColor(id)
			.map((each) => Math.round(each * 255))
			.join(' ')})`
	const add = () => {
		let id = 0
		props.client.edit((editor) => (id = editor.look.addCliffLook()), 'Add a look of the cliffs')
		if (!id) return props.client.say('A map has 255 looks of its cliffs at most')
		props.client.paintCliffLook(id)
		editGround({ kind: 'cliffLook', id })
	}
	return (
		<div class='mt-2 grid gap-1' data-cliff-looks>
			<p class={note}>Looks of their own, painted with a brush on the walls they are for: a face in strata, a canyon eroded.</p>
			<For each={looks()}>
				{(look) => (
					<div class={cn(row, 'gap-1', painting(look.id) && chosenClass)} data-cliff-look-row={look.id}>
						<span class='inline-block size-3 shrink-0 rounded-full' style={{ background: colorOf(look.id) }} />
						<span class={`${rowName} min-w-0 flex-1 truncate`}>{look.name}</span>
						<Button variant='bare' class={iconButton} tip='Paint it on the cliffs: the brush' onClick={() => props.client.paintCliffLook(look.id)}>
							<Icon name='brush.paint' size={14} />
						</Button>
						<Button variant='bare' class={control} tip='Its shape and rocks' onClick={() => editGround({ kind: 'cliffLook', id: look.id })}>
							Adjust…
						</Button>
						<Button
							variant='bare'
							class={removeButton}
							tip='Take it away, and off the walls it is painted on'
							onClick={() => props.client.edit((editor) => editor.look.removeCliffLook(look.id))}
						>
							<Icon name='close' size={14} />
						</Button>
					</div>
				)}
			</For>
			<div class='flex gap-1'>
				<Button variant='bare' class={addButton} onClick={add} data-add-cliff-look>
					<Icon name='add' size={14} />
					Add a look
				</Button>
				<Show when={looks().length}>
					<Button
						variant='bare'
						class={cn(control, 'inline-flex items-center gap-1', painting(0) && chosenClass)}
						tip='Takes the looks off the walls painted: the map’s or their tile’s again'
						onClick={() => props.client.paintCliffLook(0)}
					>
						<Icon name='brush.clear' size={14} />
						Erase
					</Button>
				</Show>
			</div>
		</div>
	)
}

/**
 * The borders of tiles drawn with a texture of their own (`MapTransition`): which two tiles, the picture (a texture
 * of the game's, the shared ones or the map's) or a pattern made in code, and how far it reaches
 */
function TransitionsSection(props: { client: PanelClient }) {
	const client = follow(props.client, 'map')
	const transitions = () => client().map.environment?.transitions ?? []
	const set = (next: MapTransition[], name = 'Change the borders of tiles') =>
		props.client.edit((editor) => editor.look.setEnvironment({ transitions: next.length ? next : undefined }, name))
	const change = (index: number, patch: Partial<MapTransition>) =>
		set(transitions().map((transition, i) => (i === index ? { ...transition, ...patch } : transition)))
	const tileName = (id: string) =>
		id === UNPAINTED ? 'Unpainted ground' : id === WATER_EDGE ? 'Water' : (props.client.registry.tiles.find((tile) => tile.id === id)?.name ?? id)
	const tiles = () => [UNPAINTED, ...client().map.tileset, WATER_EDGE]
	const known = useTextures(props)
	const add = () => {
		const [first, second] = client().map.tileset
		set([...transitions(), { between: [first ?? UNPAINTED, second ?? first ?? UNPAINTED] }], 'Add a border of tiles')
	}
	return (
		<>
			<p class={note}>Where two tiles meet, a texture of its own along the border in place of one fading into the other.</p>
			<For each={transitions()}>
				{(transition, index) => (
					<div class='grid gap-1 rounded-panel bg-panel-deep p-1.5'>
						<div class='flex items-center gap-1'>
							<For each={[0, 1] as const}>
								{(side) => (
									<Select
										searchable
										size='sm'
										class='min-w-0 flex-1'
										value={transition.between[side]}
										options={[...tiles().map((id) => ({ value: id, label: tileName(id) }))]}
										onValue={(value) => {
											const between = [...transition.between] as [string, string]
											between[side] = value
											change(index(), { between })
										}}
									/>
								)}
							</For>
							<Button
								variant='bare'
								aria-label='Take it away'
								class={removeButton}
								tip='Take it away'
								onClick={() =>
									set(
										transitions().filter((_, i) => i !== index()),
										'Take a border of tiles away'
									)
								}
							>
								<Icon name='close' size={14} />
							</Button>
						</div>
						<Label
							class={row}
							data-tip='A picture in textures/: where it is see-through, the tiles show. Or drop one of the Assets panel here'
							{...assetDrop(['texture'], (texture) => change(index(), { texture }))}
						>
							<span class={`${rowName} flex-1`}>Texture</span>
							<Select
								searchable
								size='sm'
								class='min-w-0 flex-1'
								value={transition.texture ?? ''}
								none='None: made in code'
								options={[...known().map((path) => ({ value: path, label: path }))]}
								onValue={(value) => change(index(), { texture: value || undefined })}
							/>
						</Label>
						<Show when={!transition.texture}>
							<Label class={row}>
								<span class={`${rowName} flex-1`}>Made of</span>
								<Select
									searchable
									size='sm'
									class='min-w-0 flex-1'
									value={transition.pattern ?? 'dirt'}
									options={patternOptions(props.client)}
									onValue={(value) => change(index(), { pattern: value === 'dirt' ? undefined : value })}
								/>
							</Label>
							<ColourRow label='Colour' value={transition.color ?? [0.5, 0.45, 0.32]} onChange={(color) => change(index(), { color })} />
						</Show>
						<SliderRow
							label='Reaches'
							value={transition.width ?? 0.6}
							min={0.1}
							max={1}
							step={0.05}
							shown={(width) => `${Math.round(width * 100)}%`}
							onChange={(width) => change(index(), { width: width === 0.6 ? undefined : width })}
						/>
						<Button
							variant='bare'
							class={`${control} justify-self-start`}
							tip='How large, turned, seamless and adjusted its picture is: the Ground editor'
							onClick={() => editGround({ kind: 'border', index: index() })}
							data-border-adjust
						>
							Adjust…
						</Button>
					</div>
				)}
			</For>
			<div class='flex gap-1'>
				<Button variant='bare' class={addButton} onClick={add}>
					<Icon name='add' size={14} />
					Add a border
				</Button>
				<Button variant='bare' class={control} tip='Import a texture: it is then one to pick here' onClick={() => props.client.openAssets()}>
					Textures…
				</Button>
			</div>
		</>
	)
}

/** What the map looks like beyond its ground: its water, light, sky and mist, weather, and the time of day it starts at */
export function LookPanel(props: { client: PanelClient }) {
	const client = follow(props.client, 'map')
	const environment = () => client().map.environment ?? {}
	const set = <K extends keyof MapEnvironment>(key: K, value: MapEnvironment[K], name: string) =>
		props.client.edit((editor) => editor.look.setEnvironment({ [key]: value }, name))
	const water = () => environment().water ?? {}
	const setWater = (change: Partial<WaterLook>) => set('water', { ...water(), ...change }, 'Change the water')
	const waves = () => ({ ...WATER_WAVES, ...water().waves })
	const setWaves = (change: Partial<WaterWaves>) => set('water', { ...water(), waves: { ...water().waves, ...change } }, 'Change the waves')
	const light = () => environment().light ?? {}
	const setLight = (change: Partial<MapLight>) => set('light', { ...light(), ...change }, 'Change the light')
	const day = () => client().map.day ?? {}
	const hasDay = () => !!props.client.registry.day
	const [preview, setPreview] = createSignal(12)
	const showAt = (hour: number) => {
		setPreview(hour)
		props.client.screen.showHour(hour)
	}
	/** A button that puts a part back as the game has it, when the map has its own */
	const reset = (key: keyof MapEnvironment, name: string) => (
		<Show when={environment()[key] !== undefined}>
			<Button variant='bare' class={control} onClick={() => set(key, undefined, name)}>
				As the game has it
			</Button>
		</Show>
	)
	return (
		<>
			<PresetSection client={props.client} />
			<Fold title='Borders of tiles' icon='look.borders'>
				<TransitionsSection client={props.client} />
			</Fold>
			<Fold title='Cliffs' icon='look.cliffs'>
				<CliffsSection client={props.client} />
			</Fold>
			<Fold title='Water' icon='look.water'>
				<ColourRow label='Shallows' value={water().shallow ?? [0.28, 0.55, 0.62]} onChange={(shallow) => setWater({ shallow })} />
				<ColourRow label='Deep water' value={water().deep ?? [0.1, 0.24, 0.42]} onChange={(deep) => setWater({ deep })} />
				<SliderRow
					label='Opacity'
					title='How much of what is under the water shows through: none at 100%'
					value={water().opacity ?? 0.78}
					min={0.2}
					max={1}
					step={0.02}
					shown={asPercent}
					onChange={(opacity) => setWater({ opacity })}
				/>
				<SliderRow
					label='Flow'
					title='How fast the ripples move'
					value={water().flow ?? 0.25}
					min={0}
					max={2}
					step={0.05}
					shown={(v) => v.toFixed(2)}
					onChange={(flow) => setWater({ flow })}
				/>
				<SliderRow
					label='Shore'
					title='How soft the edge of the water is at the shore'
					value={water().shore ?? 0.4}
					min={0.05}
					max={2}
					step={0.05}
					shown={(v) => v.toFixed(2)}
					onChange={(shore) => setWater({ shore })}
				/>
				<Label class={row} data-tip='Waves that roll in to the shore and break in foam, and ripples down the rivers (not drawn at low quality)'>
					<Checkbox checked={waves().on} onValue={(on) => setWaves({ on })} />
					<span class={rowName}>Waves</span>
				</Label>
				<Show when={waves().on}>
					<SliderRow
						label='Strength'
						title='How much the waves show: their crests and their foam'
						value={waves().strength}
						min={0}
						max={1}
						step={0.05}
						shown={asPercent}
						onChange={(strength) => setWaves({ strength })}
					/>
					<SliderRow
						label='Wave length'
						title='Cells from one crest to the next'
						value={waves().length}
						min={1}
						max={10}
						step={0.25}
						shown={(v) => v.toFixed(2)}
						onChange={(length) => setWaves({ length })}
					/>
					<SliderRow
						label='Speed'
						title='Cells a second the waves come in at, and a river runs at'
						value={waves().speed}
						min={0}
						max={5}
						step={0.1}
						shown={(v) => v.toFixed(1)}
						onChange={(speed) => setWaves({ speed })}
					/>
					<SliderRow
						label='Reach'
						title='How far out from the shore the waves are seen, in cells'
						value={waves().reach}
						min={2}
						max={24}
						step={1}
						shown={(v) => v.toFixed(0)}
						onChange={(reach) => setWaves({ reach })}
					/>
					<ColourRow label='Foam' value={[...waves().foam]} onChange={(foam) => setWaves({ foam })} />
				</Show>
				<WaterfallsSection client={props.client} />
				{reset('water', 'Water as the game has it')}
			</Fold>
			<Fold title='Light' icon='look.light'>
				<SliderRow
					label='Sun around'
					title='Where the sun is: degrees around from north'
					value={light().sunAround ?? clientSums().SUN_AROUND}
					min={0}
					max={360}
					step={1}
					shown={asDegrees}
					onChange={(sunAround) => setLight({ sunAround })}
				/>
				<SliderRow
					label='Sun up'
					title='How high the sun is: low makes long shadows'
					value={light().sunUp ?? clientSums().SUN_UP}
					min={10}
					max={90}
					step={1}
					shown={asDegrees}
					onChange={(sunUp) => setLight({ sunUp })}
				/>
				<SliderRow
					label='Sun'
					value={light().sun ?? 1.35}
					min={0}
					max={2.5}
					step={0.05}
					shown={(v) => v.toFixed(2)}
					onChange={(sun) => setLight({ sun })}
				/>
				<ColourRow label='Sunlight' value={light().sunColor ?? [1, 0.96, 0.88]} onChange={(sunColor) => setLight({ sunColor })} />
				<SliderRow
					label='All around'
					title='How bright the light from all around is'
					value={light().ambient ?? 0.6}
					min={0}
					max={2}
					step={0.05}
					shown={(v) => v.toFixed(2)}
					onChange={(ambient) => setLight({ ambient })}
				/>
				<ColourRow label='Its colour' value={light().ambientColor ?? [1, 1, 1]} onChange={(ambientColor) => setLight({ ambientColor })} />
				<ColourRow label='From below' value={light().ground ?? [0.35, 0.33, 0.3]} onChange={(ground) => setLight({ ground })} />
				<p class={note}>The map's light by day. What the game sets is over it.</p>
				<ColourRow label='Dawn and dusk' value={light().glow || [1, 0.62, 0.38]} onChange={(glow) => setLight({ glow })} />
				<p class={note}>What the low sun lays over the light as it comes up and goes down, for a game with a day.</p>
				<h3 class={`${rowName} mt-1 font-bold`}>At night</h3>
				<SliderRow
					label='Moon'
					title='How bright the moon is at night: low makes lamps and torches stand out'
					value={light().night?.sun ?? 0.55}
					min={0}
					max={2}
					step={0.05}
					shown={(v) => v.toFixed(2)}
					onChange={(sun) => setLight({ night: { ...light().night, sun } })}
				/>
				<ColourRow
					label='Moonlight'
					value={light().night?.sunColor ?? [0.62, 0.72, 1]}
					onChange={(sunColor) => setLight({ night: { ...light().night, sunColor } })}
				/>
				<SliderRow
					label='All around'
					title='How bright the light from all around is at night'
					value={light().night?.ambient ?? 0.42}
					min={0}
					max={2}
					step={0.05}
					shown={(v) => v.toFixed(2)}
					onChange={(ambient) => setLight({ night: { ...light().night, ambient } })}
				/>
				<ColourRow
					label='Its colour'
					value={light().night?.ambientColor ?? [0.55, 0.62, 0.85]}
					onChange={(ambientColor) => setLight({ night: { ...light().night, ambientColor } })}
				/>
				<Button variant='bare' class={control} onClick={() => props.client.screen.showHour(23)} tip='The map at night: Time of day sets the hour'>
					See it at night
				</Button>
				{reset('light', 'Light as the game has it')}
			</Fold>
			<Fold title='Sky and mist' icon='look.sky'>
				<SkyAndMistSection client={props.client} />
			</Fold>
			<Fold title='Cloud layer' icon='look.clouds'>
				<CloudLayerSection client={props.client} />
			</Fold>
			<Fold title='Wind' icon='look.wind'>
				<LookFoldRows client={props.client} fold='Wind' />
				<p class={note}>
					The grass sways with it, rain slants and snow drifts with it, and mist in places drifts with it where it says nothing of its own.
				</p>
			</Fold>
			<Fold title='Lights' icon='look.lights'>
				<LightsSection client={props.client} />
			</Fold>
			<Fold title='Glow' icon='look.glow'>
				<LookFoldRows client={props.client} fold='Glow' />
				<p class={note}>
					What the game's models are made to shine with (a lamp's glass, a rune, magic) glows past its edges: how much each does is the game's
					(`ModelDef.glow`, Set up as a unit).
				</p>
			</Fold>
			<Fold title='Shadows' icon='look.shadows'>
				<ShadowsSection client={props.client} />
			</Fold>
			<Fold title='See through' icon='look.seeThrough'>
				<SeeThroughSection client={props.client} />
			</Fold>
			<Fold title='Detail' icon='look.detail'>
				<DetailSection client={props.client} />
			</Fold>
			<Fold title='Picture' icon='look.picture'>
				<PictureSection client={props.client} />
			</Fold>
			<Fold title='Sounds' icon='look.sounds'>
				<SoundsSection client={props.client} />
			</Fold>
			<Fold title='Music' icon='look.music'>
				<MusicSection client={props.client} />
			</Fold>
			<Fold title='Weather' icon='look.weather'>
				<WeatherSection client={props.client} />
			</Fold>
			<Show when={hasDay()}>
				<Fold title='Time of day' icon='look.time'>
					<Label class={row}>
						<Checkbox
							checked={day().start !== undefined}
							onValue={(checked) =>
								props.client.edit((editor) =>
									editor.look.setDay({ ...day(), start: checked ? preview() : undefined }, 'Change the hour it starts at')
								)
							}
						/>
						<span class={rowName}>Starts at {day().start !== undefined ? clock(day().start!) : "the game's hour"}</span>
					</Label>
					<Label class={row} data-tip='The hour stays as it starts: always night, always noon'>
						<Checkbox
							checked={!!day().still}
							onValue={(checked) => props.client.edit((editor) => editor.look.setDay({ ...day(), still: checked }, 'Stop the clock'))}
						/>
						<span class={rowName}>The hour stays</span>
					</Label>
					<SliderRow
						label='Shown at'
						title='See the map at an hour. The hour it starts at, when that is ticked'
						value={preview()}
						min={0}
						max={24}
						step={0.25}
						shown={clock}
						onChange={(hour) => {
							showAt(hour)
							if (day().start !== undefined)
								props.client.edit((editor) => editor.look.setDay({ ...day(), start: hour }, 'Change the hour it starts at'))
						}}
					/>
				</Fold>
			</Show>
			<Fold title='Quality' icon='look.quality'>
				<QualitySection client={props.client} />
			</Fold>
			<Fold title='Pings' icon='look.pings'>
				<PingsSection client={props.client} />
			</Fold>
		</>
	)
}
