import { createSignal, For, Show } from 'solid-js'
import {
	MAP_CREEPS,
	MAP_NEUTRAL,
	mapFields,
	playerFields,
	RANDOM_RACE,
	scenarioOfMap,
	type MapForce,
	type MapPlayer,
	PLAYER_COLORS
} from '@v12-engine/engine'
import type { PanelClient } from '#editor/editor/panels'
import type { MapEditor } from '#editor/editor/MapEditor'
import { chosen as chosenClass } from '#editor/ui/looks'
import { ChancesSection } from './Chances'
import { ComputerSetup } from './ComputerSetup'
import { MeasuresSection } from './Measures'
import { SizePanel } from './SizePanel'
import { createFold, Fold, ChoiceRow, ColourRow, NumberRow, DataFields, ResetDot, TextRow } from './rows'
import {
	follow,
	css,
	input,
	control,
	note,
	title,
	row,
	rowName,
	brushLabel,
	foldBar,
	foldPart,
	addButton,
	iconButton,
	squareButton,
	removeButton
} from './shared'
import { Icon } from './icons'
import { Button, cn, Label, TextArea, TextField } from '@v12-engine/client/kit'
import { Key } from '@solid-primitives/keyed'
import { Checkbox, NumberField, Select } from '@v12-engine/client/kit'
import { Collapsible } from '@v12-engine/client/kit'
import { createReorder, reorderLine } from '@v12-engine/client/kit'
import { SearchField } from '@v12-engine/client/kit'
import { filterBy } from '@v12-engine/client/kit'

export function MapPanel(props: { client: PanelClient }) {
	const client = follow(props.client, 'map', 'tool')
	const nextColor = (color: readonly number[]) => {
		const index = PLAYER_COLORS.findIndex((c) => c.join() === color.join())
		return PLAYER_COLORS[(index + 1) % PLAYER_COLORS.length]
	}
	/** The game decides who the players are: only where they start is the map's */
	const fixed = () => !!client().doc.fixedPlayers
	const playersNote = () => props.client.registry.module?.editor?.playersNote
	/** The player whose setup is open */
	const [setUp, setSetUp] = createSignal<number>()
	const [words, setWords] = createSignal('')
	/** The players the words typed find: by name or seat number */
	const players = () => filterBy(client().map.players, words(), (player) => `${player.name} ${player.id}`)
	/** The seats a player can be moved among (`MapEditor.movePlayer`): not the neutral and creeps, by number */
	const seats = () =>
		client()
			.map.players.filter((player) => player.id !== MAP_NEUTRAL && player.id !== MAP_CREEPS)
			.sort((a, b) => a.id - b.id)
	const seatOf = (player: MapPlayer) => seats().findIndex((seat) => seat.id === player.id)
	// dragged by the grip to another seat, all of theirs with them
	const reorder = createReorder({
		onReorder: (from, to) => props.client.edit((editor) => editor.players.movePlayer(from, to)),
		enabled: () => !fixed()
	})
	const fold = createFold('Players', true)
	return (
		<aside class='relative h-full overflow-y-auto bg-panel text-[13px] text-foreground'>
			<Collapsible.Root
				lazyMount
				unmountOnExit
				data-fold='Players'
				class={foldPart}
				ref={fold.ref}
				open={fold.open()}
				onOpenChange={fold.onOpenChange}
			>
				<Collapsible.Trigger class={foldBar}>
					<span>Players</span>
					<span class='font-mono text-[12px] text-faint-foreground tabular-nums'>{client().map.players.length}</span>
				</Collapsible.Trigger>
				<Collapsible.Content>
					<div class='grid grid-cols-[minmax(0,1fr)] gap-[5px] px-3 pt-0.5 pb-3'>
						{/* (a map of a few players is read at a glance: the field comes with many) */}
						<Show when={client().map.players.length > 4}>
							<SearchField size='sm' value={words()} onValue={setWords} placeholder='Find a player' aria-label='Find a player' data-players-search />
						</Show>
						<Key each={players()} by={(player) => player.id}>
							{(player) => (
								<div
									class={cn('flex items-center gap-1', reorderLine(reorder.lineAt(seatOf(player()))))}
									data-player-row={player().id}
									{...(seatOf(player()) >= 0 ? reorder.target(seatOf(player())) : {})}
								>
									<Show when={!fixed() && seatOf(player()) >= 0}>
										<span
											class='-mr-0.5 flex cursor-grab items-center text-muted-foreground hover:text-foreground'
											data-tip='Drag to another seat: all of theirs goes with them'
											data-player-grip={player().id}
											{...reorder.handle(seatOf(player()))}
										>
											<Icon name='grip' size={14} />
										</span>
									</Show>
									<Button
										variant='bare'
										class='size-6 flex-none rounded-panel border border-border-strong disabled:opacity-100'
										style={{ background: css(player().color) }}
										tip={fixed() ? undefined : 'Another color'}
										disabled={fixed()}
										onClick={() => props.client.edit((editor) => editor.players.updatePlayer(player().id, { color: nextColor(player().color) }))}
									/>
									<Show when={!fixed()} fallback={<span class='min-w-0 flex-1 px-1'>{player().name}</span>}>
										<TextField
											variant='bare'
											class={`${input} min-w-0 flex-1`}
											value={player().name}
											aria-label='Name'
											data-tip='Their name, as the lobby and the game show it'
											onChange={(e) => props.client.edit((editor) => editor.players.updatePlayer(player().id, { name: e.currentTarget.value }))}
										/>
									</Show>
									<Show when={!fixed()}>
										<Label class='flex items-center gap-[3px] text-muted-foreground' data-tip='Their team: players on the same team are allies'>
											<NumberField
												size='sm'
												class='w-[38px]'
												steppers={false}
												aria-label='Team'
												min={1}
												max={client().doc.players.maxPlayers}
												value={player().team}
												onValue={(value) => props.client.edit((editor) => editor.players.updatePlayer(player().id, { team: value }))}
											/>
										</Label>
									</Show>
									<Button
										variant='bare'
										class={cn(squareButton, {
											'text-accent': !!player().start,
											[chosenClass]: client().tool.picked.kind === 'start' && (client().tool.picked as { player: number }).player === player().id
										})}
										tip={
											player().start ? 'Their start: click to see it, then again to move it' : 'Set start: where their base goes, a click on the map'
										}
										aria-label={player().start ? 'Start' : 'Set start'}
										onClick={() => {
											const start = player().start
											const current = props.client.tool.picked
											if (start && !(current.kind === 'start' && current.player === player().id)) props.client.framing.focusOn(start)
											props.client.setTool({ kind: 'start', player: player().id })
										}}
									>
										<Icon name='tool.start' size={15} />
									</Button>
									<Button
										variant='bare'
										class={cn(iconButton, { [chosenClass]: setUp() === player().id })}
										tip='Who plays them, their colour, what they start with'
										aria-label='Set up'
										onClick={() => setSetUp(setUp() === player().id ? undefined : player().id)}
									>
										<Icon name='more' size={16} />
									</Button>
									<Show when={!fixed()}>
										<Button
											variant='bare'
											class={cn(iconButton, 'hover:text-danger')}
											tip='Take the player off the map, with everything of theirs'
											aria-label='Remove the player'
											disabled={client().map.players.length <= 1}
											onClick={() => props.client.edit((editor) => editor.players.removePlayer(player().id))}
										>
											<Icon name='close' size={16} />
										</Button>
									</Show>
								</div>
							)}
						</Key>
						{/* (a copy at each change: the map's player is changed in place, and the same one would not be read again) */}
						<Show when={((found) => found && { ...found })(client().map.players.find((player) => player.id === setUp()))}>
							{(player) => <PlayerSetup client={props.client} player={player()} fixed={fixed()} />}
						</Show>
						<Forces client={props.client} />
						<Show when={!fixed()}>
							<Button
								variant='bare'
								class={cn(addButton, 'w-full')}
								disabled={client().map.players.length >= client().doc.players.maxPlayers}
								tip={`Another seat on the map, ${client().doc.players.maxPlayers} at most`}
								onClick={() => props.client.edit((editor) => editor.players.addPlayer())}
							>
								<Icon name='add' size={15} />
								Add player
							</Button>
						</Show>
						<Show when={playersNote()}>{(text) => <p class={note}>{text()}</p>}</Show>
					</div>
				</Collapsible.Content>
			</Collapsible.Root>
			<Fold title='Map'>
				<MapProperties client={props.client} />
			</Fold>
			<Fold title='Random groups and drops'>
				<ChancesSection client={props.client} />
			</Fold>
			<Fold title='Measures'>
				<MeasuresSection client={props.client} />
			</Fold>
			<Fold title='Cameras'>
				<CamerasSection client={props.client} />
			</Fold>
			<SizePanel client={props.client} />
		</aside>
	)
}

/** Who plays a player, their colour, what they start with, and the game's own fields of them */
function PlayerSetup(props: { client: PanelClient; player: MapPlayer; fixed: boolean }) {
	const { registry } = props.client
	const set = (change: Parameters<MapEditor['players']['setPlayerSetup']>[1]) =>
		props.client.edit((editor) => editor.players.setPlayerSetup(props.player.id, change))
	return (
		<div class='mb-1 grid gap-0.5 rounded-panel bg-panel-deep p-2'>
			<h3 class={title}>{props.player.name}</h3>
			<Label class={row} data-tip='Who plays them: a person, the computer (set up below), nobody, or as the game says'>
				<span class={`${rowName} flex-1`}>Played by</span>
				<Select
					size='sm'
					class='min-w-0 flex-1'
					aria-label='Played by'
					value={props.player.controller ?? ''}
					none='As the game says'
					options={[
						{ value: 'person', label: 'A person' },
						{ value: 'computer', label: 'The computer' },
						{ value: 'nobody', label: 'Nobody' }
					]}
					onValue={(value) => set({ controller: (value || undefined) as MapPlayer['controller'] })}
				/>
			</Label>
			<Show when={registry.races.size > 0}>
				<Label class={row} data-tip='Fixed by the map, as a campaign does; otherwise chosen in the lobby'>
					<span class={`${rowName} flex-1`}>Race</span>
					<Select
						searchable
						size='sm'
						class='min-w-0 flex-1'
						aria-label='Race'
						value={props.player.race ?? ''}
						none='Chosen in the lobby'
						options={[...registry.races.all().map((race) => ({ value: race.id, label: race.name })), { value: RANDOM_RACE, label: 'Random' }]}
						onValue={(value) => set({ race: value || undefined })}
					/>
				</Label>
			</Show>
			<Show when={!props.fixed}>
				<ColourRow
					label='Colour'
					hint='Their colour: their units’ and their place on the minimap'
					value={props.player.color}
					onChange={(color) => props.client.edit((editor) => editor.players.updatePlayer(props.player.id, { color }))}
				/>
			</Show>
			<For each={registry.resources}>
				{(resource) => (
					<NumberRow
						label={`${resource.name ?? resource.id} to start`}
						hint="Over what the game gives everyone. Empty for the game's"
						value={props.player.resources?.[resource.id]}
						placeholder="the game's"
						min={0}
						onChange={(value) => {
							const resources = { ...props.player.resources }
							if (value === undefined) delete resources[resource.id]
							else resources[resource.id] = value
							set({ resources })
						}}
					/>
				)}
			</For>
			<Show when={props.player.controller === 'computer'}>
				<ComputerSetup client={props.client} player={props.player} />
			</Show>
			<DataFields
				client={props.client}
				fields={playerFields(registry)}
				data={props.player.data}
				onChange={(id, value) => {
					const data = { ...props.player.data }
					if (value === undefined) delete data[id]
					else data[id] = value
					set({ data })
				}}
			/>
		</div>
	)
}

/** The teams of the map: named, and what their players share */
function Forces(props: { client: PanelClient }) {
	const client = follow(props.client, 'map')
	const teams = () => [...new Set(client().map.players.map((player) => player.team))].sort((a, b) => a - b)
	const force = (team: number) => client().map.forces?.find((other) => other.team === team)
	const set = (team: number, change: Partial<Omit<MapForce, 'team'>>) => {
		const now = force(team) ?? { name: `Team ${team}` }
		const next = { ...now, ...change }
		props.client.edit((editor) => editor.info.setForce(team, next.name ? next : undefined))
	}
	return (
		<Show when={teams().length > 1}>
			<p class={`${note} mt-1`}>Teams</p>
			<For each={teams()}>
				{(team) => (
					<div class='flex items-center gap-1'>
						<TextField
							variant='bare'
							class={`${input} min-w-0 flex-1`}
							value={force(team)?.name ?? ''}
							placeholder={`Team ${team}`}
							aria-label={`The name of team ${team}`}
							data-tip='The team’s name, for the game to show'
							onChange={(e) => set(team, { name: e.currentTarget.value.trim() })}
						/>
						<Label class='flex items-center gap-1' data-tip='Its players see what each other sees'>
							<Checkbox checked={force(team)?.sharedVision ?? true} onValue={(checked) => set(team, { sharedVision: checked })} />
							<span class={note}>vision</span>
						</Label>
						<Label class='flex items-center gap-1' data-tip="Its players can give orders to each other's units: for the game to read">
							<Checkbox checked={force(team)?.sharedControl ?? false} onValue={(checked) => set(team, { sharedControl: checked })} />
							<span class={note}>control</span>
						</Label>
					</div>
				)}
			</For>
		</Show>
	)
}

/** The races the map offers its players whose race it does not fix: all of the game's when none is ticked */
function OfferedRaces(props: { client: PanelClient }) {
	const client = follow(props.client, 'map')
	const offered = () => client().map.races ?? []
	const toggle = (race: string, on: boolean) => {
		const races = props.client.registry.races.keys().filter((id) => (id === race ? on : offered().includes(id)))
		props.client.edit((editor) => editor.info.setMapInfo({ races }, 'Change the races offered'))
	}
	return (
		<div class={row} data-tip="What the lobby offers players the map gives no race: all of the game's when none is ticked" data-offered-races>
			<span class={`${rowName} flex-1`}>Races</span>
			<div class='flex flex-wrap gap-2'>
				<For each={props.client.registry.races.all()}>
					{(race) => (
						<Label class='flex items-center gap-1'>
							<Checkbox checked={offered().includes(race.id)} onValue={(checked) => toggle(race.id, checked)} aria-label={`Offer ${race.name}`} />
							<span class={note}>{race.name}</span>
						</Label>
					)}
				</For>
			</div>
		</div>
	)
}

/** The map's own properties: who made it and for whom, how it starts, its loading screen and picture, the game's own fields */
function MapProperties(props: { client: PanelClient }) {
	const client = follow(props.client, 'map')
	const map = () => client().map
	const set = (change: Parameters<MapEditor['info']['setMapInfo']>[0]) => props.client.edit((editor) => editor.info.setMapInfo(change))
	/** Set apart from what a new map has: the dot that takes it back (EQ6) */
	const reset = (field: string) => (client().mapFieldChanged(field) ? () => props.client.said(props.client.resetMapField(field)) : undefined)
	return (
		<>
			<TextRow
				label='Made by'
				value={map().author}
				placeholder='nobody said'
				onChange={(author) => set({ author: author as string | undefined })}
				reset={reset('author')}
			/>
			<TextRow
				label='For'
				hint='Who it is for, as lists show it'
				value={map().meantFor}
				placeholder='2 players'
				onChange={(meantFor) => set({ meantFor: meantFor as string | undefined })}
				reset={reset('meantFor')}
			/>
			<Label class={`${brushLabel} relative`}>
				<Show when={reset('description')}>{(back) => <ResetDot label='About it' onReset={back()} />}</Show>
				<span class={rowName}>About it</span>
				<TextArea
					variant='bare'
					class={`${input} h-14 resize-y`}
					value={map().description}
					onChange={(e) => props.client.edit((editor) => editor.info.describe({ description: e.currentTarget.value }))}
				/>
			</Label>
			<Label class={`${brushLabel} relative`}>
				<Show when={reset('loading')}>{(back) => <ResetDot label='While it loads' onReset={back()} />}</Show>
				<span class={rowName}>While it loads</span>
				<TextArea
					variant='bare'
					class={`${input} h-14 resize-y`}
					value={map().loading ?? ''}
					onChange={(e) => set({ loading: e.currentTarget.value.trim() })}
				/>
			</Label>
			<Show when={props.client.registry.races.size > 1}>
				<OfferedRaces client={props.client} />
			</Show>
			<ChoiceRow
				label='Starts explored'
				hint="The whole map seen once by everyone from the first moment, the fog over it all the same: the ground dim, trees, mines and neutral buildings there; units and players' buildings only once in sight. As the game says (its fog rules), or yes or no on this map"
				value={map().explored === undefined ? 'game' : map().explored ? 'yes' : 'no'}
				options={[
					{ value: 'game', label: `As the game says (${props.client.registry.settings.fog?.startExplored ? 'yes' : 'no'})` },
					{ value: 'yes', label: 'Yes' },
					{ value: 'no', label: 'No' }
				]}
				onChange={(choice) => set({ explored: choice === 'game' ? undefined : choice === 'yes' })}
				reset={reset('explored')}
			/>
			<NumberRow
				label='Cliff height'
				hint='How high a level of cliff is: every cliff of the map rises or sinks with it'
				value={map().cliffHeight}
				min={0.5}
				max={20}
				step={0.5}
				onChange={(height) => height !== undefined && props.client.edit((editor) => editor.info.setCliffHeight(height))}
				reset={reset('cliffHeight')}
			/>
			<div class='flex items-center gap-2'>
				<Show when={map().preview}>{(preview) => <img class='size-16 [image-rendering:pixelated]' src={preview()} alt='' />}</Show>
				<Button
					variant='bare'
					class={control}
					tip='A picture of the ground, for lists of maps'
					onClick={() => set({ preview: props.client.previewPicture() })}
				>
					{map().preview ? 'Take the picture again' : 'Take a picture'}
				</Button>
			</div>
			<Show when={props.client.project.has() && client().file}>
				<Button variant='bare' class={control} onClick={() => props.client.openMapFile()} tip='The map file itself, in the code editor'>
					Open the map file ↗
				</Button>
			</Show>
			<Show when={props.client.project.has()}>
				<MapScenario client={props.client} />
			</Show>
			<DataFields
				client={props.client}
				fields={mapFields(props.client.registry)}
				data={map().data}
				onChange={(id, value) => props.client.edit((editor) => editor.info.setData(id, value))}
				reset={(id) => props.client.said(props.client.resetMapField(`data.${id}`))}
			/>
		</>
	)
}

/**
 * Views of the map saved under names: for cinematics (`cut.camera('gate')`), code (`client.lookFrom('gate')`) and where
 * a player's view starts. Saved from where the editor's camera is
 */
function CamerasSection(props: { client: PanelClient }) {
	const client = follow(props.client, 'map')
	const [words, setWords] = createSignal('')
	const all = () => client().map.cameras
	const cameras = () => filterBy(all(), words(), (camera) => camera.name)
	const rename = (id: number, field: HTMLInputElement, before: string) => {
		const refusal = props.client.doc.markers.setCamera(id, { name: field.value.trim() })
		if (refusal) {
			props.client.say(refusal)
			field.value = before
		} else props.client.changed()
	}
	return (
		<>
			<Button variant='bare' class={control} onClick={() => props.client.framing.saveView()} tip='Saves where the camera is now under a name'>
				Camera from this view
			</Button>
			<Show when={all().length > 4}>
				<SearchField size='sm' value={words()} onValue={setWords} placeholder='Find a camera' aria-label='Find a camera' data-cameras-search />
			</Show>
			<Key each={cameras()} by={(camera) => camera.id}>
				{(camera) => (
					<div class='flex items-center gap-1'>
						<TextField
							variant='bare'
							class={`${input} min-w-0 flex-1`}
							value={camera().name}
							onChange={(e) => rename(camera().id, e.currentTarget, camera().name)}
						/>
						<Button variant='bare' class={control} tip='Look through it' onClick={() => props.client.framing.lookThrough(camera().id)}>
							Look
						</Button>
						<Button
							variant='bare'
							class={control}
							tip='Save where the camera is now in its place'
							onClick={() => props.client.edit((editor) => editor.markers.setCamera(camera().id, props.client.camera.pose()))}
						>
							Here
						</Button>
						<Button
							variant='bare'
							aria-label='Delete it'
							class={removeButton}
							tip='Delete it'
							onClick={() => props.client.edit((editor) => editor.markers.removeCamera(camera().id))}
						>
							<Icon name='close' size={14} />
						</Button>
					</div>
				)}
			</Key>
			<Show when={all().length}>
				<p class={note}>Where each player's view starts</p>
				<Key each={client().map.players} by={(player) => player.id}>
					{(player) => (
						<Label class={row}>
							<span class={`${rowName} flex-1`}>{player().name}</span>
							<Select
								searchable
								size='sm'
								class='min-w-0 flex-1'
								value={player().camera ?? ''}
								none='Over their start'
								options={[...all().map((camera) => ({ value: camera.name, label: camera.name }))]}
								onValue={(value) => props.client.edit((editor) => editor.players.setPlayerCamera(player().id, value || undefined))}
							/>
						</Label>
					)}
				</Key>
			</Show>
			<p class={note}>
				In a cinematic: cut.camera('{all()[0]?.name ?? 'name'}', seconds). In code: client.lookFrom('{all()[0]?.name ?? 'name'}')
			</p>
		</>
	)
}

/** The map as it is, as a scenario for a test to start from (`scenarioOfMap`) */
function MapScenario(props: { client: PanelClient }) {
	const [name, setName] = createSignal('')
	const [said, setSaid] = createSignal('')
	const save = async () => {
		try {
			const { file } = await props.client.project.saveScenario(props.client.game, name(), scenarioOfMap(props.client.map, name(), props.client.game))
			setSaid(`Saved ${file}`)
		} catch (error) {
			setSaid(error instanceof Error ? error.message : String(error))
		}
	}
	return (
		<>
			<div class='flex gap-1' data-tip='The map as it is, for a test to start from: loadScenario(game/name)'>
				<TextField
					variant='bare'
					class={`${input} min-w-0 flex-1`}
					placeholder='a scenario called'
					value={name()}
					onInput={(e) => setName(e.currentTarget.value.trim())}
				/>
				<Button variant='bare' class={control} disabled={!name()} onClick={() => void save()}>
					Save as a scenario
				</Button>
			</div>
			<Show when={said()}>
				<p class={note}>{said()}</p>
			</Show>
		</>
	)
}
