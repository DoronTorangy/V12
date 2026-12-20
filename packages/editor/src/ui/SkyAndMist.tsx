import { Show } from 'solid-js'
import type { PanelClient } from '#editor/editor/panels'
import { LookStore, MIST_AREA } from '#editor/editor/lookSettings'
import { AreaList } from './AreaList'
import { LookRows } from './LookRows'
import { control, note, follow } from './shared'
import { Button } from '@v12-engine/client/kit'

/** A fold of the Look panel that is settings alone (`LookSetting`): the wind */
export function LookFoldRows(props: { client: PanelClient; fold: string }) {
	const client = follow(props.client, 'map')
	const store = new LookStore(props.client, () => client().map.environment ?? {})
	return <LookRows store={store} defs={store.listIn(props.fold)} />
}

/**
 * The Look panel's Sky and mist: the sky's colour, the clouds, the mist by distance and the ground mist as settings
 * (`LOOK_SETTINGS`), then mist in places (`MapMist.areas`): a row for each area with its settings, drawn on the map
 * with the area tool (as regions are) or laid over a region by name
 */
export function SkyAndMistSection(props: { client: PanelClient }) {
	const client = follow(props.client, 'map')
	const environment = () => client().map.environment ?? {}
	const store = new LookStore(props.client, environment)
	const fixed = () => store.listIn('Sky and mist')
	return (
		<>
			<LookRows store={store} defs={fixed()} />
			<Show when={environment().sky !== undefined}>
				<Button
					variant='bare'
					class={control}
					onClick={() => props.client.edit((editor) => editor.look.setEnvironment({ sky: undefined }, 'Sky as the game has it'))}
				>
					Sky as the game has it
				</Button>
			</Show>
			<p class={`${note} mt-2`}>Mist in places: drawn on the map as regions are, or laid over a region by its name.</p>
			<AreaList
				client={props.client}
				for='mist'
				what='mist'
				store={store}
				overRegion={(name) =>
					props.client.edit((editor) =>
						editor.look.add('mistAreas', { shape: { region: name }, density: MIST_AREA.density }, `Lay mist over ${name}`)
					)
				}
			/>
		</>
	)
}
