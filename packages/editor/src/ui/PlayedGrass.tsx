import { createSignal, For, Show } from 'solid-js'
import type { FoliageBrushAct } from '@v12-engine/engine/debug'
import type { GameClient } from '@v12-engine/client'
import { Button, cn, NumberField, Select, Slider } from '@v12-engine/client/kit'
import type { EditorClient } from '#editor/editor/EditorClient'
import { grassBrushOptions, grassLayersOf, playedWind, setPlayedWind } from '#editor/editor/playGrass'
import { chosen, control, follow, h3, note, row, rowName, sliderRow } from './shared'

/**
 * The grass of the game played here, in the Cheats panel: the brushes that set it alight, put it out, cut it and grow
 * it back where the game's map is clicked and dragged over (`editor.grassBrush`), the layer and how far round, and the
 * wind's strength and way. Each through the simulation, as a debug command. Shown for a game whose rules have grass
 * (the foliage pack)
 */
export function PlayedGrass(props: { client: EditorClient; game: GameClient }) {
	const client = follow(props.client, 'play')
	const layers = grassLayersOf(props.game)
	const [layer, setLayer] = createSignal(layers[0] ?? '')
	const [radius, setRadius] = createSignal(2)
	const start = playedWind(props.game)
	const [strength, setStrength] = createSignal(start.strength)
	const [around, setAround] = createSignal(start.around)
	const brush = () => (client(), props.client.grassBrush.picked)
	const options = () => (layer() ? grassBrushOptions(props.game, layer()) : [])
	const arm = (act: FoliageBrushAct) => {
		if (brush()?.act === act) return props.client.grassBrush.arm(undefined)
		props.client.grassBrush.arm({ act, layer: layer(), radius: radius() })
	}
	return (
		<Show when={layers.length}>
			<div data-played-grass>
				<h3 class={h3}>Grass</h3>
				<Show when={layers.length > 1}>
					<div class={row}>
						<span class={cn(rowName, 'flex-1')}>Layer</span>
						<Select
							size='sm'
							class='min-w-0 flex-1'
							aria-label='Layer of grass'
							value={layer()}
							options={layers.map((each) => ({ value: each, label: each }))}
							onValue={(value) => {
								setLayer(value)
								const now = brush()
								if (now) props.client.grassBrush.arm({ ...now, layer: value })
							}}
						/>
					</div>
				</Show>
				<div class='grid grid-cols-4 gap-[3px]' role='group' aria-label='Grass brushes'>
					<For each={options()}>
						{(option) => (
							<Button
								variant='bare'
								class={cn(control, 'px-1 text-center', brush()?.act === option.act && chosen)}
								aria-pressed={brush()?.act === option.act ? 'true' : 'false'}
								tip={`${option.hint}. Esc or a right click lets it go`}
								data-grass-brush={option.act}
								onClick={() => arm(option.act)}
							>
								{option.label}
							</Button>
						)}
					</For>
				</div>
				<div class={row}>
					<span class={cn(rowName, 'flex-1')}>How far round</span>
					<NumberField
						size='sm'
						class='w-16'
						min={0.5}
						max={32}
						step={0.5}
						value={radius()}
						onValue={(value) => {
							if (value === undefined) return
							setRadius(value)
							const now = brush()
							if (now) props.client.grassBrush.arm({ ...now, radius: value })
						}}
						aria-label='How far round the brush reaches, in cells'
						data-grass-radius
					/>
				</div>
				<Show when={brush()} fallback={<p class={note}>Pick one, then click or drag over the game’s map.</p>}>
					{(now) => <p class={note}>{options().find((each) => each.act === now().act)?.label}: click or drag over the game’s map; Esc lets go.</p>}
				</Show>
				<h3 class={h3}>Wind</h3>
				<div class={sliderRow} data-tip='How strong the wind blows, 0 (still) to 1 (a gale), for everyone: the grass and the fire go by it'>
					<span class='truncate text-muted-foreground'>Strength</span>
					<Slider
						aria-label='Wind strength'
						min={0}
						max={1}
						step={0.05}
						value={strength()}
						show={(value) => `${Math.round(value * 100)}%`}
						onCommit={(value) => {
							setStrength(value)
							setPlayedWind(props.client, { strength: value, around: around() })
						}}
						data-wind-strength
					/>
				</div>
				<div class={sliderRow} data-tip='Where the wind blows towards: degrees round from north, clockwise seen from above'>
					<span class='truncate text-muted-foreground'>Towards</span>
					<Slider
						aria-label='Wind way'
						min={0}
						max={355}
						step={5}
						value={around()}
						show={(value) => `${Math.round(value)}°`}
						onCommit={(value) => {
							setAround(value)
							setPlayedWind(props.client, { strength: strength(), around: value })
						}}
						data-wind-around
					/>
				</div>
			</div>
		</Show>
	)
}
