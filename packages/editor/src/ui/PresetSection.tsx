import { Show } from 'solid-js'
import { nearestEnvironment } from '@v12-engine/client/common'
import type { PanelClient } from '#editor/editor/panels'
import { Label, Select } from '@v12-engine/client/kit'
import { note, row, rowName, follow } from './shared'

/** A preset's name as the panel says it: its first letter up */
const named = (name: string) => name[0].toUpperCase() + name.slice(1)

/**
 * The Look panel's Preset: one of the game's named looks (`GameView.world.environments`) put on the map, every part of its
 * look at once (one step to undo), and which of them the map's look is nearest to now. Nothing where the game has none
 */
export function PresetSection(props: { client: PanelClient }) {
	const client = follow(props.client, 'map')
	const presets = () => props.client.view.world?.environments ?? {}
	const names = () => Object.keys(presets())
	const nearest = () => nearestEnvironment(client().map.environment, presets())
	return (
		<Show when={names().length}>
			<div class='mt-2 mb-2 grid gap-1 px-3' data-look-preset>
				<Label class={row} data-tip="Puts one of the game's looks on the map: its sky, light, mist, wind, clouds, weather and water at once">
					<span class={`${rowName} flex-1`}>Preset</span>
					<Select
						searchable
						size='sm'
						class='min-w-0 flex-1'
						value=''
						placeholder='Put a look on…'
						options={names().map((name) => ({ value: name, label: named(name) }))}
						onValue={(name) => name && props.client.applyEnvironment(name)}
					/>
				</Label>
				<Show when={nearest()}>
					{(near) => (
						<p class={note} data-look-nearest={near().name}>
							{near().distance < 0.001 ? `The map looks as ${named(near().name)} does` : `Nearest ${named(near().name)}`}
						</p>
					)}
				</Show>
			</div>
		</Show>
	)
}
