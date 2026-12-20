import { Show } from 'solid-js'
import type { PanelClient } from '#editor/editor/panels'
import { LookStore } from '#editor/editor/lookSettings'
import { AreaList } from './AreaList'
import { LookRows } from './LookRows'
import { note, follow } from './shared'

/**
 * The Look panel's Cloud layer (`MapCloudLayer`): its settings, then its patches, drawn on the map with the area tool as
 * regions are, or over a region by name, each with its cover and soft edge
 */
export function CloudLayerSection(props: { client: PanelClient }) {
	const client = follow(props.client, 'map')
	const environment = () => client().map.environment ?? {}
	const store = new LookStore(props.client, environment)
	const layer = () => environment().cloudLayer
	return (
		<>
			<LookRows store={store} defs={store.listIn('Cloud layer')} />
			<Show when={layer()}>
				<p class={`${note} mt-2`}>
					{layer()?.patches?.length ? 'It is in these places only:' : 'It is all over the map. Or in patches:'} drawn on the map as regions are, or
					over a region by its name.
				</p>
				<AreaList
					client={props.client}
					for='clouds'
					what='clouds'
					store={store}
					overRegion={(name) =>
						props.client.edit((editor) => editor.look.add('cloudPatches', { shape: { region: name } }, `Lay clouds over ${name}`))
					}
				/>
			</Show>
			<p class={note}>
				Over the fog of war, never picked; seen as the camera looks down, fading as it comes near. Its drift is the wind's unless it says.
			</p>
		</>
	)
}
