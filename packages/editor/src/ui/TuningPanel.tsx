import { createSignal, For, Show } from 'solid-js'
import { tuneCommand, scenarioOfWorld } from '@v12-engine/engine'
import type { PanelClient } from '#editor/editor/panels'
import type { GameClient } from '@v12-engine/client'
import { title, brushLabel, input, control, note } from './shared'
import { Button, Label, Slider, TextField } from '@v12-engine/client/kit'

/**
 * The numbers of the game's rules that can be tuned (`defineTunable`), as sliders over a game played in the editor:
 * each change goes to the running world as a debug command, so a remote one is tuned the same. Keep writes them into
 * the game's `tuning.json`, which it reads as its defaults
 */
export function TuningPanel(props: { game: GameClient; editor: PanelClient; onClose: () => void }) {
	const { registry } = props.game.session
	const world = props.game.debug?.world
	const [values, setValues] = createSignal<Record<string, number>>(
		Object.fromEntries(registry.tunables.map((def) => [def.id, world ? world.tunable(def.id) : def.default]))
	)
	const [said, setSaid] = createSignal('')
	const tune = (id: string, value: number) => {
		setValues({ ...values(), [id]: value })
		props.game.session.send(tuneCommand.make({ id, value }))
	}
	const [scenario, setScenario] = createSignal('')
	/** The game as it is this moment, into the tests' scenarios */
	const saveHere = async () => {
		try {
			const { file } = await props.editor.project.saveScenario(props.editor.game, scenario(), scenarioOfWorld(world!, scenario()))
			setSaid(`Saved ${file}: loadScenario('${props.editor.game}/${scenario()}') in a test`)
		} catch (error) {
			setSaid(error instanceof Error ? error.message : String(error))
		}
	}
	const keep = async () => {
		try {
			const { file } = await props.editor.project.saveTuning(props.editor.game, values())
			setSaid(`Kept in ${file}`)
		} catch (error) {
			setSaid(error instanceof Error ? error.message : String(error))
		}
	}
	return (
		<div
			class='panel absolute bottom-2.5 left-1/2 z-40 grid max-h-[60%] w-[280px] -translate-x-1/2 gap-1 overflow-auto p-2.5 text-[13px]'
			data-tuning-panel
		>
			<div class='flex items-center'>
				<h3 class={`${title} flex-1`}>Tuning</h3>
				<Button variant='bare' class={control} aria-label='Close' onClick={() => props.onClose()}>
					×
				</Button>
			</div>
			<For each={registry.tunables}>
				{(def) => (
					<Label class={brushLabel} data-tip={def.id}>
						<span>
							{def.name ?? def.id} <span class='text-accent tabular-nums'>{values()[def.id]}</span>
						</span>
						<Slider
							show={false}
							min={def.min}
							max={def.max}
							step={def.step ?? (def.max - def.min) / 100}
							value={values()[def.id]}
							onValue={(value) => tune(def.id, value)}
						/>
					</Label>
				)}
			</For>
			<Show when={props.editor.project.has() && registry.tunables.length}>
				<Button variant='bare' class={control} onClick={() => void keep()} tip="Writes these into the game's tuning.json, as its defaults">
					Keep these
				</Button>
			</Show>
			<Show when={props.editor.project.has() && world}>
				<h3 class={`${title} mt-1`}>Scenario</h3>
				<div class='flex gap-1'>
					<TextField
						variant='bare'
						class={`${input} min-w-0 flex-1`}
						placeholder='its name'
						value={scenario()}
						onInput={(e) => setScenario(e.currentTarget.value.trim())}
					/>
					<Button
						variant='bare'
						class={control}
						disabled={!scenario()}
						onClick={() => void saveHere()}
						tip='The game as it is this moment, for a test to start from'
					>
						Save
					</Button>
				</div>
			</Show>
			<Show when={said()}>
				<p class={note}>{said()}</p>
			</Show>
		</div>
	)
}
