import { createSignal, For, onCleanup, onMount, Show } from 'solid-js'
import type { SoundDef } from '@v12-engine/client'
import { BUSES } from '@v12-engine/client/common'
import { Button, cn, filterBy } from '@v12-engine/client/kit'
import type { EditorPanelProps } from '#editor/editor/panels'
import { asPercent, ChoiceRow, NumberRow, SliderRow } from './rows'
import { follow, listRow, listRowPicked, note, selectionPanel } from './shared'
import { Icon } from './icons'

/** The buses a sound can be heard through, and "as what plays it says" for none */
const BUS_CHOICES = [{ value: '', label: 'As it is played' }, ...BUSES.map((bus) => ({ value: bus, label: bus[0]!.toUpperCase() + bus.slice(1) }))]
/** Those and the game's own (`GameView.sounds.mix.buses`), by what each is called */
const busChoices = (own: Readonly<Record<string, { label?: string }>> = {}) => [
	...BUS_CHOICES,
	...Object.entries(own).map(([bus, { label }]) => ({ value: bus, label: label ?? bus }))
]

/**
 * The Sounds panel (campaign plan EQ9): every sound there is (the Assets index's), found by name, and how the one picked
 * is played, as the game's `sounds.json` says (`SOUNDS_FILE`): its volume, how much higher or lower each time, how far
 * it carries and where it is cut off, its bus; played as it says (Play, or Space while the keyboard is in the panel).
 * Each change a step of the history, laid at once here and in a game played here, saved with the map (Ctrl+S); in
 * code, `editor.sounds`
 */
export function SoundsPanel(props: EditorPanelProps) {
	const client = follow(props.editor, 'files')
	const sounds = () => client().sounds
	const filter = props.panel.filter({ placeholder: 'Find a sound' })
	const picked = props.panel.state<string | undefined>('picked', undefined)
	const [names, setNames] = createSignal<string[]>([])
	const [said, setSaid] = createSignal<string>()
	onMount(() => {
		void props.panel.run('reading the sounds', props.editor.assets.ready).then(() => setNames(props.editor.sounds.names()))
		void props.panel.run('reading sounds.json', props.editor.sounds.load())
		onCleanup(props.editor.files.watch('sounds.json', (text) => void props.editor.sounds.load(text ?? '')))
	})
	const shown = () => {
		const file = Object.keys(sounds().file())
		return filterBy([...new Set([...names(), ...file])].sort(), filter(), (name) => name)
	}
	const def = (): SoundDef => (picked() ? sounds().def(picked()!) : {})
	const set = (change: SoundDef, merge?: string) => {
		const name = picked()
		if (name) void props.panel.run('writing sounds.json', props.editor.sounds.set(name, change, merge))
	}
	const play = () => {
		const name = picked()
		if (!name) return
		setSaid(props.editor.sounds.play(name) ? undefined : `${name} has no file to play, or the page may not play sound yet`)
	}
	const pitch = () => def().pitch
	return (
		<aside
			class={selectionPanel}
			data-sounds-panel
			onKeyDown={(e) => {
				// Space plays the one picked, but in a field, where it is a space
				if (e.key !== ' ' || (e.target as HTMLElement).closest('input, textarea, select, [contenteditable]')) return
				e.preventDefault()
				e.stopPropagation()
				play()
			}}
		>
			<Show when={sounds().error()}>
				<p class={`${note} mt-2! text-danger!`} data-sounds-error>
					sounds.json does not read: {sounds().error()}
				</p>
			</Show>
			<filter.Field />
			<div class='-mx-3 mt-1.5 max-h-[40vh] overflow-y-auto' role='list' aria-label='Sounds'>
				<For each={shown()} fallback={<p class={`${note} px-3`}>No sounds: drop files on the Assets panel to take them in</p>}>
					{(name) => (
						<Button
							variant='bare'
							role='listitem'
							aria-current={picked() === name}
							class={cn(listRow, picked() === name && listRowPicked)}
							data-sound={name}
							tip='A click picks it to set how it is played; a double click plays it'
							onClick={() => picked.set(name)}
							onDblClick={() => (picked.set(name), play())}
						>
							<span class='min-w-0 flex-1 truncate'>{name}</span>
							<Show when={sounds().file()[name]}>
								<span class='size-1.5 flex-none rounded-full bg-accent' data-tip='Said in sounds.json' />
							</Show>
						</Button>
					)}
				</For>
			</div>
			<Show when={picked()} fallback={<p class={note}>Pick a sound to set how it is played, wherever it is played from</p>}>
				{(name) => (
					<div class='grid gap-0.5' data-sound-def={name()}>
						<div class='mt-3 mb-1 flex items-center gap-2'>
							<span class='min-w-0 flex-1 truncate font-semibold'>{name()}</span>
							<Button variant='bare' class={`${listRow} h-7! w-auto! px-2!`} tip='Play it as it is set (Space)' data-sound-play-def onClick={play}>
								<Icon name='play' size={13} /> Play
							</Button>
							<Button
								variant='bare'
								class={`${listRow} h-7! w-auto! px-2!`}
								tip='Take it out of sounds.json: played as what plays it asks'
								disabled={!sounds().file()[name()]}
								data-sound-forget
								onClick={() => void props.panel.run('writing sounds.json', props.editor.sounds.set(name(), null))}
							>
								<Icon name='delete' size={13} />
							</Button>
						</div>
						<SliderRow
							label='Volume'
							title='How loud, times what plays it asks (a blow lands at 60%): 100% as it is, above louder'
							value={def().volume ?? 1}
							min={0}
							max={2}
							step={0.05}
							shown={asPercent}
							onChange={(volume) => set({ volume: volume === 1 ? undefined : volume }, 'volume')}
						/>
						<NumberRow
							label='Lowest pitch'
							hint='The lowest rate it plays at, picked each time between this and the highest: 1 as the file is, 2 an octave up'
							value={pitch()?.[0]}
							placeholder='0.94'
							min={0.1}
							max={4}
							step={0.01}
							onChange={(low) => set({ pitch: low === undefined ? undefined : [low, Math.max(low, pitch()?.[1] ?? low)] })}
							reset={pitch() ? () => set({ pitch: undefined }) : undefined}
						/>
						<NumberRow
							label='Highest pitch'
							hint='The highest rate it plays at; the same as the lowest for the same every time'
							value={pitch()?.[1]}
							placeholder='1.06'
							min={0.1}
							max={4}
							step={0.01}
							onChange={(high) => set({ pitch: high === undefined ? undefined : [Math.min(high, pitch()?.[0] ?? high), high] })}
							reset={pitch() ? () => set({ pitch: undefined }) : undefined}
						/>
						<NumberRow
							label='Reach'
							hint='How far it is heard, in cells: loudest where it is, nothing at its reach. The game’s hearing when empty'
							value={def().reach}
							placeholder='the game’s'
							min={0.1}
							step={1}
							onChange={(reach) => set({ reach })}
							reset={def().reach !== undefined ? () => set({ reach: undefined }) : undefined}
						/>
						<NumberRow
							label='Cutoff'
							hint='Past this many cells from where the player listens it is not started at all, though it would be heard faintly: its reach when empty'
							value={def().cutoff}
							placeholder='its reach'
							min={0.1}
							step={1}
							onChange={(cutoff) => set({ cutoff })}
							reset={def().cutoff !== undefined ? () => set({ cutoff: undefined }) : undefined}
						/>
						<ChoiceRow
							label='Bus'
							hint='Whose volume of the player’s it is heard at, over the one what plays it says'
							value={def().bus ?? ''}
							options={busChoices(props.editor.view.sounds?.mix?.buses)}
							onChange={(bus) => set({ bus: bus ? (bus as SoundDef['bus']) : undefined })}
							reset={def().bus ? () => set({ bus: undefined }) : undefined}
						/>
						<Show when={said()}>
							<p class={note}>{said()}</p>
						</Show>
						<p class={note}>
							Laid over the game’s code as it plays: a unit’s sounds, an ability’s, a cinematic’s. A sound standing on the map keeps its own reach and
							volume, and starts at these where they are set
						</p>
					</div>
				)}
			</Show>
		</aside>
	)
}
