import { For, Show } from 'solid-js'
import type { PanelClient } from '#editor/editor/panels'
import { createPingsModel, PING_ORIGIN_WORDS } from '#editor/editor/pingsModel'
import type { PingsFile } from '@v12-engine/client'
import { PING_WHEEL_DEFAULTS, PINGS_FILE } from '@v12-engine/client/common'
import { Button, cn, Select, TextField } from '@v12-engine/client/kit'
import { Icon } from './icons'
import { PingFields, PingMark } from './PingFields'
import { ChoiceRow, NumberRow } from './rows'
import { addButton, control, iconButton, listRow, listRowPicked, note, removeButton, row } from './shared'
import { usePanelFile } from './viewFile'

const LABELS = [
	{ value: 'hover', label: 'The picked one' },
	{ value: 'always', label: 'All of them' },
	{ value: 'never', label: 'None' }
]
const RELEASES = [
	{ value: 'nothing', label: 'Sends nothing' },
	{ value: 'default', label: 'Sends the first' }
]
const WHEEL_RENDERS = [
	{ value: 'dom', label: 'By the HUD' },
	{ value: 'canvas', label: 'On the canvas' }
]

/**
 * The Look panel's Pings fold (indicators-plan P5): the kinds of ping the game has (`GameView.pings.kinds`), each a def
 * of its label, mark, colour, chat line, sound, effect, seconds, audience, place on the wheel, cooldown and focus
 * (`PingFields`); added from the ready-made ones or of the game's own, taken away, put in order; the wheel's look; a
 * kind pinged where the camera looks (sent in the game played here, looked at on the scene otherwise). Written to the
 * game's `pings.json` (`PINGS_FILE`, laid over the pings and the wheel) as steps of the history, a change until the map
 * is saved. What it shows and does is its model (`createPingsModel`, design review D18)
 */
export function PingsSection(props: { client: PanelClient }) {
	// the file, as it is and as it changes on disk; written as a step of the history
	const pingsFile = usePanelFile<PingsFile>(props.client, PINGS_FILE, {})
	const fileError = pingsFile.error
	const model = createPingsModel(props.client, pingsFile)
	const { readsFile, listed, listedIds, takenAway, shown, setPicked, originOf, move, remove, putBack, add, addOwn, newKind, setNewKind } = model
	const { presetsLeft, wheelOf, setWheel, ownWheel } = model

	return (
		<div class='grid gap-1' data-look-pings>
			<Show when={!readsFile()}>
				<p class={note}>The game's view does not read its pings.json yet: lay it over the view with layFiles (PINGS_FILE) to play what is set here</p>
			</Show>
			<Show when={fileError()}>{(error) => <p class={note}>pings.json: {error()}</p>}</Show>
			<div class='grid' role='list' aria-label='Kinds of ping'>
				<For each={listedIds()} fallback={<p class={note}>The game has no pings: add one</p>}>
					{(id, i) => {
						// by its id: the row stays (and what is clicked in it) as its def changes
						const def = () => listed().find((each) => each.id === id) ?? listed()[0]
						return (
							<div class='flex items-center' role='listitem' data-ping-kind={def().id} data-ping-origin={originOf(def().id)}>
								<Button
									variant='bare'
									class={cn(listRow, 'flex-1 px-1.5', { [listRowPicked]: shown()?.id === def().id })}
									onClick={() => setPicked(def().id)}
								>
									<PingMark def={def()} />
									<span class='min-w-0 flex-1 truncate'>{def().label}</span>
									<span class='text-[11px] text-faint-foreground'>{PING_ORIGIN_WORDS[originOf(def().id)]}</span>
								</Button>
								<Button
									variant='bare'
									class={iconButton}
									aria-label='Up'
									tip='Earlier on the wheel'
									disabled={i() === 0}
									onClick={() => move(def().id, -1)}
								>
									<Icon name='up' size={14} />
								</Button>
								<Button
									variant='bare'
									class={iconButton}
									aria-label='Down'
									tip='Later on the wheel'
									disabled={i() === listed().length - 1}
									onClick={() => move(def().id, 1)}
								>
									<Icon name='down' size={14} />
								</Button>
								<Button variant='bare' class={removeButton} aria-label='Take away' tip='Take this kind away' onClick={() => remove(def().id)}>
									<Icon name='delete' size={14} />
								</Button>
							</div>
						)
					}}
				</For>
				<For each={takenAway()}>
					{(def) => (
						<div class='flex items-center opacity-60' data-ping-kind={def.id} data-ping-origin='off'>
							<span class={cn(listRow, 'flex-1 px-1.5')}>
								<PingMark def={def} />
								<span class='min-w-0 flex-1 truncate line-through'>{def.label}</span>
							</span>
							<Button variant='bare' class={control} tip='Put it back as the code has it' onClick={() => putBack(def.id)}>
								Put back
							</Button>
						</div>
					)}
				</For>
			</div>
			<div class={row}>
				<Select
					size='sm'
					class='min-w-0 flex-1'
					value={undefined}
					placeholder='Add a ready-made kind'
					options={presetsLeft()}
					onValue={(kind) => add(kind)}
					aria-label='Add a ready-made kind'
				/>
			</div>
			<div class={row}>
				<TextField
					size='sm'
					class='min-w-0 flex-1'
					placeholder='or one of its own: its id'
					value={newKind()}
					onValue={setNewKind}
					onKeyDown={(event) => event.key === 'Enter' && addOwn()}
					aria-label='A kind of its own'
					data-ping-new
				/>
				<Button variant='bare' class={addButton} onClick={addOwn} disabled={!newKind().trim()}>
					Add
				</Button>
			</div>

			{/* made again for another kind only: a change keeps the keyboard where it is */}
			<Show when={shown()?.id} keyed>
				{(_id) => <PingFields model={model} />}
			</Show>

			<p class='mt-2 text-[11px] font-bold tracking-[0.08em] text-faint-foreground uppercase'>The wheel</p>
			<NumberRow
				label='Radius'
				hint='Pixels from the middle to the items'
				value={wheelOf('radius')}
				placeholder={String(PING_WHEEL_DEFAULTS.radius)}
				fallback={PING_WHEEL_DEFAULTS.radius}
				min={40}
				max={300}
				onChange={(radius) => setWheel({ radius }, 'Change the wheel’s radius')}
			/>
			<NumberRow
				label='Dead zone'
				hint='Pixels from the middle within which nothing is picked'
				value={wheelOf('deadZone')}
				placeholder={String(PING_WHEEL_DEFAULTS.deadZone)}
				fallback={PING_WHEEL_DEFAULTS.deadZone}
				min={0}
				max={200}
				onChange={(deadZone) => setWheel({ deadZone }, 'Change the wheel’s dead zone')}
			/>
			<NumberRow
				label='Item size'
				hint='Pixels across an item'
				value={wheelOf('itemSize')}
				placeholder={String(PING_WHEEL_DEFAULTS.itemSize)}
				fallback={PING_WHEEL_DEFAULTS.itemSize}
				min={16}
				max={120}
				onChange={(itemSize) => setWheel({ itemSize }, 'Change the size of the wheel’s items')}
			/>
			<NumberRow
				label='Slots'
				hint='How many slots the ring has: more pings than that make it as many'
				value={wheelOf('slots')}
				placeholder={String(PING_WHEEL_DEFAULTS.slots)}
				fallback={PING_WHEEL_DEFAULTS.slots}
				min={1}
				max={32}
				onChange={(slots) => setWheel({ slots }, 'Change the wheel’s slots')}
			/>
			<ChoiceRow
				label='Labels'
				value={wheelOf('labels') ?? 'hover'}
				options={LABELS}
				onChange={(labels) => setWheel({ labels: labels as 'hover' }, 'Change the wheel’s labels')}
			/>
			<ChoiceRow
				label='In the middle'
				hint='What letting go in the dead zone does'
				value={wheelOf('release') ?? 'nothing'}
				options={RELEASES}
				onChange={(release) => setWheel({ release: release as 'nothing' }, 'Change what the wheel does let go in the middle')}
			/>
			<Show when={!ownWheel()} fallback={<p class={note}>The wheel is drawn by the game's own code (PingWheelLook.render)</p>}>
				<ChoiceRow
					label='Drawn'
					value={wheelOf('render') ?? 'dom'}
					options={WHEEL_RENDERS}
					onChange={(render) => setWheel({ render: render as 'dom' }, 'Change how the wheel is drawn')}
				/>
			</Show>
			<p class={note}>
				Written to the game's pings.json, beside its code. A kind added here is let go at once where the game's rules read the same file (a file of
				its own: Rules.files, registry.file)
			</p>
		</div>
	)
}
