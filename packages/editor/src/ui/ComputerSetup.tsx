import { createSignal, Show } from 'solid-js'
import type { MapPlayer } from '@v12-engine/engine'
import type { MapAi } from '@v12-engine/engine/ai'
import type { PanelClient } from '#editor/editor/panels'
import { Button, cn, Label } from '@v12-engine/client/kit'
import { SearchSelect } from '@v12-engine/client/kit'
import { AiFields } from './AiFields'
import { Icon } from './icons'
import { labelButton, row, rowName, title } from './shared'

/*
 * A computer player of the map, as the map says it plays (master plan OC4, `MapPlayer.data.ai`, read by `world.computers.seat`):
 * its difficulty and personality, its flags, its build order and its waves, all plain data in the map's file; and a
 * button that plays the map with the AI overlay on, the Inspector on that seat
 */

/** A computer player's setup in the Map panel: what the map says of how it plays, each change a step to undo */
export function ComputerSetup(props: { client: PanelClient; player: MapPlayer }) {
	const { registry } = props.client
	const ai = (): MapAi => (props.player.data?.ai as MapAi | undefined) ?? {}
	const set = (change: Partial<MapAi>) => props.client.edit((editor) => editor.players.setPlayerAi(props.player.id, change))
	// the settings for every race the player may play, or those for one of them over them (`MapAi.races`)
	const [race, setRace] = createSignal<string>()
	const settings = () => {
		const chosen = race()
		return chosen === undefined ? ai().settings : ai().races?.[chosen]
	}

	return (
		<div class='mt-1 grid gap-1 border-t border-border pt-1.5' data-computer-setup={props.player.id}>
			<h3 class={title}>How the computer plays</h3>
			<AiFields
				client={props.client}
				chosen={ai}
				settings={settings}
				choose={set}
				setPart={(part, value) => props.client.edit((editor) => editor.players.setPlayerAiPart(props.player.id, part, value, race()))}
				move={(part, from, to) => props.client.edit((editor) => editor.players.movePlayerAi(props.player.id, part, from, to, race()))}
			>
				<Show when={registry.races.size > 0}>
					<Label
						class={row}
						data-tip='The flags, build order and waves below: for every race the player may play, or for one of them, over those for every race'
					>
						<span class={`${rowName} flex-1`}>For</span>
						<SearchSelect
							size='sm'
							class='min-w-0 flex-1'
							aria-label='For the race'
							value={race()}
							none='Every race'
							options={registry.races.all().map((one) => ({
								value: one.id,
								label: ai().races?.[one.id] ? `${one.name} (set)` : one.name
							}))}
							onValue={(value) => setRace(value || undefined)}
							data-computer-race
						/>
					</Label>
				</Show>
			</AiFields>

			<Button
				variant='bare'
				class={cn(labelButton, 'mt-1 justify-center')}
				tip='Plays the map here with the AI overlay on, the Inspector on this computer: what it thinks, its squads, its waves'
				onClick={() => props.client.testComputer(props.player.id)}
				data-computer-test
			>
				<Icon name='play' size={14} />
				Test this computer
			</Button>
		</div>
	)
}
