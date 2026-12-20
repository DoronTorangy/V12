import { createSignal, For, type JSX, Show } from 'solid-js'
import type { InspectTarget } from '@v12-engine/engine'
import type { GameClient } from '@v12-engine/client'
import { Button, Checkbox, cn, Label, NumberField, Select, TextField } from '@v12-engine/client/kit'
import type { EditorClient } from '#editor/editor/EditorClient'
import { Entities, Inspector } from '@v12-engine/client/debug'
import { armSpawn, CHEAT_SPEEDS, cheatsOf, giveCheatItem, type PlayCheats, playCheats, TEST_POINTS_FOLD } from '#editor/editor/cheats'
import { type PlayTo, playToWords } from '#editor/editor/testPoints'
import { typePicture } from '#editor/editor/content'
import { chosen, control, follow, grid, h3, listRow, listRowPicked, note, removeButton, row, rowName, sliderRow } from './shared'
import { Fold } from './rows'
import { Icon } from './icons'
import { Slider } from '@v12-engine/client/kit'
import { Thumb } from './Thumb'
import { PlayedGrass } from './PlayedGrass'

/*
 * The Hierarchy and the Inspector while the map is played here (S30): they look at the running world, through the
 * game's debug tools (its list of entities, its inspector: read, and numbers to change), in the place of the map's.
 * Stopped, they are the map's again. Beside them the Cheats (EQ1): the game's debug tools to change it, docked.
 */

const look = 'flex h-full flex-col bg-panel text-[12px] text-foreground'

/** Opens something of the running world in the Inspector, or (null) has it follow what is selected in the game again */
function inspect(client: EditorClient, target: InspectTarget | null): void {
	client.inspecting = target
	if (target) client.dock?.open('inspector')
	client.changes.mark('inspected')
}

/** The game played here, while it is and its world can be looked at (a game played in the page) */
const playedOf = (client: () => EditorClient) => {
	const game = client().played
	return game?.session.can.inspect ? game : undefined
}

/** The Hierarchy: the map's (`map`), or, while it is played here, everything in its world by player and type */
export function PlayedHierarchy(props: { client: EditorClient; map: () => JSX.Element }) {
	// (whether it is played here, as the editor says it: a signal; the map's while it is shown to be edited, EQ10)
	const client = follow(props.client, 'play')
	return (
		<Show when={props.client.playing() && !client().plays.mapShown && playedOf(client)} keyed fallback={props.map()}>
			{(game) => (
				<div class={look} data-played-hierarchy>
					<Entities client={game} debug={game.session.can.inspect!} open={(target) => inspect(props.client, target)} class={look} />
				</div>
			)}
		</Show>
	)
}

/** The Inspector: of what is selected on the map (`map`), or, while it is played here, of what is selected in the game, live */
export function PlayedInspector(props: { client: EditorClient; map: () => JSX.Element }) {
	const client = follow(props.client, 'inspected', 'play')
	return (
		<Show when={!client().plays.mapShown && playedOf(client)} keyed fallback={props.map()}>
			{(game) => (
				<div class={look} data-played-inspector>
					<Inspector
						client={game}
						debug={game.session.can.inspect!}
						pinned={client().inspecting ?? null}
						open={(target) => inspect(props.client, target)}
						class={look}
					/>
				</div>
			)}
		</Show>
	)
}

/** A switch of the Cheats: what is so, as the simulation says, and the key that turns it */
interface CheatSwitch {
	id: string
	label: string
	tip: string
	get: (game: GameClient) => boolean
	set: (game: GameClient, on: boolean) => void
}

const SWITCHES: CheatSwitch[] = [
	{
		id: 'reveal',
		label: 'No fog',
		tip: 'The fog lifted for your team, in the simulation: units react to what is shown',
		get: (game) => game.debugTools.revealed,
		set: (game, on) => void game.debugTools.reveal(on)
	},
	{
		id: 'invulnerable',
		label: 'Invulnerable',
		tip: 'What you own takes no harm, and so does not die of it',
		get: (game) => game.debugTools.cheating('invulnerable'),
		set: (game, on) => void game.debugTools.cheat('invulnerable', on)
	},
	{
		id: 'noCooldowns',
		label: 'No cooldowns',
		tip: 'Abilities and what is carried used again at once',
		get: (game) => game.debugTools.cheating('noCooldowns'),
		set: (game, on) => void game.debugTools.cheat('noCooldowns', on)
	},
	{
		id: 'noManaCosts',
		label: 'No mana costs',
		tip: 'Abilities cost no mana, and are cast with none left',
		get: (game) => game.debugTools.cheating('noManaCosts'),
		set: (game, on) => void game.debugTools.cheat('noManaCosts', on)
	}
]

/**
 * The Cheats panel while the map is played here (EQ1): the game's debug tools, docked (`played.debugTools`, the debug
 * commands, through the simulation): the fog, invulnerable and the other switches, the speed, the time of day,
 * resources and experience, the spawn tool with the palette's types, an item and a level for what is selected in the
 * game, won and lost. Each on a key (`play.cheat.*`, Alt+Shift and a letter); what it picked the keys use too (`playCheats`)
 */
export function PlayedCheats(props: { client: EditorClient }) {
	const client = follow(props.client, 'play')
	return (
		<div class={cn(look, 'overflow-y-auto')} data-played-cheats-panel>
			<PlayedTestPoints client={props.client} />
			<Show
				when={cheatsOf(client())}
				keyed
				fallback={<p class={cn(note, 'px-3')}>The game played here was made without its debug tools: nothing to cheat with.</p>}
			>
				{(game) => <Cheats client={props.client} game={game} />}
			</Show>
		</div>
	)
}

/** The kinds of moment Play to runs to, as its list says them */
const PLAY_TO_KINDS = [
	{ value: 'time', label: 'A time' },
	{ value: 'given', label: 'An objective given' },
	{ value: 'done', label: 'An objective done' },
	{ value: 'failed', label: 'An objective failed' },
	{ value: 'wave', label: 'A wave' }
] as const

type PlayToKind = (typeof PLAY_TO_KINDS)[number]['value']

/**
 * The test points of the map and Play to (EQ2), the first fold of the Cheats panel: the game played here saved as it
 * stands into the map's files (`plays.saveTestPoint`, Ctrl+Shift+S), each of them played from (`plays.playFrom`) or
 * taken out, and the game run on at full speed to a time, an objective or a wave (`plays.playTo`), paused there
 */
function PlayedTestPoints(props: { client: EditorClient }) {
	const client = follow(props.client, 'play', 'map')
	const [name, setName] = createSignal('')
	const [kind, setKind] = createSignal<PlayToKind>('time')
	const [seconds, setSeconds] = createSignal(300)
	const [objective, setObjective] = createSignal('')
	const [wave, setWave] = createSignal(1)
	const plays = () => client().plays
	const key = (id: string) => props.client.keys.key(id) || undefined
	/** The moment asked, as the fields say it: none for an objective not named */
	const until = (): PlayTo | undefined => {
		const asked = kind()
		if (asked === 'time') return { time: seconds() }
		if (asked === 'wave') return { wave: wave() }
		return objective().trim() ? { objective: objective().trim(), status: asked } : undefined
	}
	/** The objectives of the player played, given so far: what the field may be told */
	const given = () => {
		const world = client().world
		const player = client().played?.state.playerId
		return world && player !== undefined && world.players.has(player) ? world.objectives.of(player).map((each) => each.id) : []
	}
	return (
		<Fold title={TEST_POINTS_FOLD} icon='play'>
			<div class={row}>
				<TextField
					size='sm'
					class='min-w-0 flex-1'
					placeholder='Named by the moment'
					value={name()}
					onValue={setName}
					aria-label='Test point name'
					data-test-point-name
				/>
				<Button
					variant='bare'
					class={control}
					tip='The game as it stands, saved into the map’s files (tests/), to play from again'
					data-tip-key={key('play.test-point')}
					onClick={() =>
						void plays()
							.saveTestPoint(name() || undefined)
							.then((saved) => saved && setName(''))
					}
					data-save-test-point
				>
					Save here
				</Button>
			</div>
			<For each={plays().testPoints()} fallback={<p class={note}>None yet: a test point is saved of the game as it plays.</p>}>
				{(point) => (
					<div class={row} data-test-point={point}>
						<span class={cn(rowName, 'flex-1 truncate')}>{point}</span>
						<Button
							variant='bare'
							class={control}
							tip='The game played again from here'
							onClick={() => plays().playFrom(point)}
							data-play-from={point}
						>
							Play from
						</Button>
						<Button
							variant='bare'
							class={removeButton}
							tip='Taken out of the map’s files, at the next save'
							aria-label={`Remove the test point ${point}`}
							onClick={() => plays().removeTestPoint(point)}
						>
							<Icon name='close' size={14} />
						</Button>
					</div>
				)}
			</For>

			<p class={cn(note, 'mt-2')}>Play to: the game run on as fast as it goes, paused at the moment</p>
			<div class={row}>
				<Select
					size='sm'
					class='min-w-0 flex-1'
					aria-label='Play to'
					value={kind()}
					options={[...PLAY_TO_KINDS]}
					onValue={(value) => setKind(value as PlayToKind)}
					data-play-to-kind
				/>
				<Show when={kind() === 'time'}>
					<NumberField
						size='sm'
						class='w-20'
						min={0}
						step={30}
						value={seconds()}
						onValue={setSeconds}
						aria-label='Seconds into the game'
						data-tip={`Seconds into the game: ${playToWords({ time: seconds() })}`}
						data-play-to-seconds
					/>
				</Show>
				<Show when={kind() === 'wave'}>
					<NumberField
						size='sm'
						class='w-14'
						min={1}
						value={wave()}
						onValue={setWave}
						aria-label='Waves sent'
						data-tip='A computer player has sent so many waves'
					/>
				</Show>
			</div>
			<Show when={kind() !== 'time' && kind() !== 'wave'}>
				<div class={row}>
					<TextField
						size='sm'
						class='min-w-0 flex-1'
						placeholder={given()[0] ?? 'The objective’s id'}
						value={objective()}
						onValue={setObjective}
						aria-label='Objective'
						data-tip={given().length ? `Given so far: ${given().join(', ')}` : 'The objective’s id, as the rules give it'}
					/>
				</div>
			</Show>
			<Show
				when={plays().playingTo}
				keyed
				fallback={
					<Button
						variant='bare'
						class={control}
						disabled={!until()}
						tip='The game run on at full speed until then, and paused there'
						data-tip-key={key('play.to')}
						onClick={() => {
							const asked = until()
							if (asked) void plays().playTo(asked)
						}}
						data-play-to
					>
						Play to
					</Button>
				}
			>
				{(going) => (
					<div class={row} data-playing-to>
						<span class={cn(rowName, 'flex-1')}>
							To {playToWords(going.until)}: {playToWords({ time: going.seconds })}
						</span>
						<Button variant='bare' class={control} tip='Stopped where it has come, paused' onClick={() => plays().stopPlayingTo()}>
							Stop
						</Button>
					</div>
				)}
			</Show>
		</Fold>
	)
}

function Cheats(props: { client: EditorClient; game: GameClient }) {
	const tools = props.game.debugTools
	const picked = playCheats(props.client)
	const pick = (change: Partial<PlayCheats>) => picked.set((was) => ({ ...was, ...change }))
	// what the debug tools say, read again whenever one of them changes (a switch flips once the simulation has done it)
	const live = <T,>(read: () => T): T => {
		props.game.ui.debugVersion()
		return read()
	}
	const key = (id: string) => props.client.keys.key(`play.cheat.${id}`) || undefined
	const players = tools.spawnOptions()?.players ?? []
	const items = tools.itemOptions()
	const units = props.game.session.registry.units
	const groups = () =>
		props.client
			.palette()
			.map((group) => ({ name: group.name, types: props.client.placeable(group).filter((def) => units.has(def.id)) }))
			.filter((group) => group.types.length)
	const stats = () => props.game.ui.stats()
	return (
		<div class='px-3 pb-3' data-played-cheats>
			<h3 class={h3}>Switches</h3>
			<For each={SWITCHES}>
				{(each) => (
					<Label class={row} data-tip={each.tip} data-tip-key={key(each.id)}>
						<span class={cn(rowName, 'flex-1')}>{each.label}</span>
						<Checkbox
							checked={live(() => each.get(props.game))}
							onValue={(on) => each.set(props.game, on)}
							data-cheat={each.id}
							aria-label={each.label}
						/>
					</Label>
				)}
			</For>

			<h3 class={h3}>Speed</h3>
			<div class='grid grid-cols-6 gap-[3px]' role='group' aria-label='Game speed'>
				<For each={CHEAT_SPEEDS}>
					{(speed) => (
						<Button
							variant='bare'
							class={cn(control, 'px-1 text-center', stats().speed === speed && chosen)}
							aria-pressed={stats().speed === speed ? 'true' : 'false'}
							tip={speed === 0 ? 'Paused, in the simulation' : `${speed} times as fast`}
							data-tip-key={speed > 1 ? key('faster') : speed < 1 ? key('slower') : undefined}
							onClick={() => (props.game.speed = speed)}
						>
							{speed === 0 ? '❚❚' : `${speed}×`}
						</Button>
					)}
				</For>
			</div>
			<Show when={props.game.session.registry.day}>
				<div class={cn(sliderRow, 'mt-2')} data-tip='The hour of the day, for everyone' data-tip-key={key('later')}>
					<span class='truncate text-muted-foreground'>Time of day</span>
					<Slider
						aria-label='Time of day'
						min={0}
						max={23.75}
						step={0.25}
						value={live(() => Math.round((props.game.state.hour ?? 0) * 4) / 4)}
						show={(hour) => `${Math.floor(hour)}:${String(Math.round((hour % 1) * 60)).padStart(2, '0')}`}
						onCommit={(hour) => void tools.setHour(hour)}
					/>
				</div>
			</Show>

			<h3 class={h3}>Give</h3>
			<div class={row}>
				<span class={cn(rowName, 'flex-1')}>Resources</span>
				<NumberField
					size='sm'
					class='w-20'
					min={1}
					step={100}
					value={picked().resources}
					onValue={(resources) => pick({ resources })}
					aria-label='How much of every resource'
				/>
				<Button
					variant='bare'
					class={control}
					tip='This much of every resource, for you'
					data-tip-key={key('resources')}
					onClick={() => tools.giveResources(picked().resources)}
					data-cheat='resources'
				>
					Give
				</Button>
			</div>
			<div class={row}>
				<span class={cn(rowName, 'flex-1')}>Experience</span>
				<NumberField
					size='sm'
					class='w-20'
					min={1}
					step={100}
					value={picked().experience}
					onValue={(experience) => pick({ experience })}
					aria-label='How much experience'
				/>
				<Button
					variant='bare'
					class={control}
					tip='This much experience for each of your heroes'
					data-tip-key={key('experience')}
					onClick={() => tools.giveExperience(picked().experience)}
				>
					Give
				</Button>
			</div>

			<h3 class={h3}>The selected</h3>
			<Show when={items.length}>
				<div class={row}>
					<Select
						searchable
						size='sm'
						class='min-w-0 flex-1'
						aria-label='Item'
						value={picked().item ?? items[0].id}
						options={items.map((item) => ({ value: item.id, label: item.name }))}
						onValue={(item) => pick({ item })}
					/>
					<Button
						variant='bare'
						class={control}
						tip='The item, in the first free slot of each unit selected in the game that carries things'
						data-tip-key={key('giveItem')}
						onClick={() => giveCheatItem(props.client)}
					>
						Give
					</Button>
				</div>
			</Show>
			<div class={row}>
				<span class={cn(rowName, 'flex-1')}>Hero level</span>
				<NumberField size='sm' class='w-14' min={1} max={100} value={picked().level} onValue={(level) => pick({ level })} aria-label='Hero level' />
				<Button
					variant='bare'
					class={control}
					tip='The heroes selected in the game raised to this level (never down)'
					data-tip-key={key('setLevel')}
					onClick={() => tools.setLevel(picked().level)}
				>
					Set
				</Button>
				<Button
					variant='bare'
					class={control}
					tip='The heroes selected in the game a level up'
					data-tip-key={key('levelUp')}
					onClick={() => tools.levelUp()}
				>
					+1
				</Button>
			</div>

			<h3 class={h3}>Spawn</h3>
			<div class={row}>
				<Select
					searchable
					size='sm'
					class='min-w-0 flex-1'
					aria-label='For'
					value={String(picked().owner ?? props.game.state.playerId)}
					options={players.map((player) => ({ value: String(player.id), label: player.name }))}
					onValue={(owner) => pick({ owner: Number(owner) })}
				/>
				<NumberField
					size='sm'
					class='w-14'
					min={1}
					max={50}
					value={picked().count}
					onValue={(count) => pick({ count })}
					aria-label='How many'
					data-tip='How many at a click'
				/>
			</div>
			<p class={note}>Pick one, then click the game’s map: Shift to keep placing, Esc to stop.</p>
			<For each={groups()}>
				{(group) => (
					<>
						<p class={cn(note, 'mt-2')}>{group.name}</p>
						<div class='-mx-3 grid'>
							<For each={group.types}>
								{(def) => (
									<Button
										variant='bare'
										class={cn(listRow, 'h-[30px]', { [listRowPicked]: picked().unitType === def.id })}
										tip={`Spawn ${def.name} where the game’s map is clicked`}
										data-tip-key={key('spawn')}
										data-spawn-type={def.id}
										onClick={() => {
											pick({ unitType: def.id })
											armSpawn(props.client, def.id)
										}}
									>
										<Thumb client={props.client} name={def.name} glyph='unit' {...typePicture(props.client, def.id)} size={20} class='size-5 flex-none' />
										<span class='truncate'>{def.name}</span>
									</Button>
								)}
							</For>
						</div>
					</>
				)}
			</For>

			<PlayedGrass client={props.client} game={props.game} />

			<h3 class={h3}>The end</h3>
			<div class={grid}>
				<Button
					variant='bare'
					class={control}
					tip='Your team wins: the others are out, and it is over'
					data-tip-key={key('win')}
					onClick={() => tools.win()}
					data-cheat='win'
				>
					Win
				</Button>
				<Button
					variant='bare'
					class={control}
					tip='You are out, as if beaten'
					data-tip-key={key('lose')}
					onClick={() => tools.lose()}
					data-cheat='lose'
				>
					Lose
				</Button>
			</div>
		</div>
	)
}
