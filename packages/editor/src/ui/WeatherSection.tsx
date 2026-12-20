import { createSignal, For, onMount, Show } from 'solid-js'
import type { PanelClient } from '#editor/editor/panels'
import { LookStore } from '#editor/editor/lookSettings'
import { AreaList } from './AreaList'
import { chosen as chosenClass } from '#editor/ui/looks'
import { Button, cn } from '@v12-engine/client/kit'
import { LookRows } from './LookRows'
import { control, note, follow } from './shared'

/**
 * The Look panel's Weather: its kind (none, the client's rain and snow, every kind of the game's own), then its
 * settings over its kind's look (`weatherSettings`): how much, which way, colour, size, speed, splashes, sound
 */
export function WeatherSection(props: { client: PanelClient }) {
	const client = follow(props.client, 'map')
	const environment = () => client().map.environment ?? {}
	const weather = () => environment().weather
	const [sounds, setSounds] = createSignal<readonly string[]>([])
	onMount(() => void props.client.assets.ready.then(() => setSounds(props.client.assets.soundNames())))
	const own = props.client.options.view.world?.weather ?? {}
	const store = new LookStore(props.client, environment, {
		weatherLook: (kind) => {
			const look = own[kind]
			return typeof look === 'object' ? look : undefined
		},
		sounds
	})
	const kinds = [undefined, ...new Set(['rain', 'snow', ...Object.keys(own)])]
	// another kind falls where this one did, as much
	const pick = (kind: string | undefined) =>
		props.client.edit((editor) => {
			const places = weather()?.areas
			editor.look.setEnvironment(
				{ weather: kind ? { kind, amount: weather()?.amount ?? 0.5, ...(places && { areas: places }) } : undefined },
				kind ? `Make it ${kind}` : 'Clear the weather'
			)
		})
	return (
		<>
			<div class='grid grid-cols-3 gap-1'>
				<For each={kinds}>
					{(kind) => (
						<Button
							variant='bare'
							class={cn(control, { [chosenClass]: weather()?.kind === kind })}
							data-weather={kind ?? 'clear'}
							onClick={() => pick(kind)}
						>
							{kind ? kind[0].toUpperCase() + kind.slice(1) : 'Clear'}
						</Button>
					)}
				</For>
			</div>
			<LookRows store={store} defs={store.listIn('Weather')} />
			<Show when={weather()}>
				<p class={`${note} mt-2`}>
					{weather()?.areas?.length ? 'It falls in these places only:' : 'It falls all over the map. Or in places:'} drawn on the map as regions are,
					or over a region by its name.
				</p>
				<AreaList
					client={props.client}
					for='weather'
					what={weather()!.kind}
					store={store}
					overRegion={(name) =>
						props.client.edit((editor) => editor.look.add('weatherAreas', { shape: { region: name } }, `Have it fall over ${name}`))
					}
				/>
			</Show>
		</>
	)
}
