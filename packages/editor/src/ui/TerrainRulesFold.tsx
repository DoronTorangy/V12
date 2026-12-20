import { For, Show } from 'solid-js'
import { Button, Select } from '@v12-engine/client/kit'
import type { PanelClient } from '#editor/editor/panels'
import type { TerrainBand, TerrainRules } from '#editor/editor/map/terrainRules'
import { Fold, NumberRow, ToggleRow } from './rows'
import { control, follow, note, row, rowName } from './shared'

/**
 * The rule that paints the ground by height and slope (MF6), in a fold of the Terrain panel: bands (a tile for the cells
 * whose height and slope fall in it, tried in order), applied once or kept live as the ground is shaped. The brush's paint
 * is untouched; the cells no band holds of keep what they have
 */
export function TerrainRulesFold(props: { client: PanelClient }) {
	const client = follow(props.client, 'map')
	const rules = (): TerrainRules => (client(), props.client.terrainRules())
	const bands = () => rules().bands
	const set = (next: TerrainRules) => props.client.setTerrainRules(next)
	const change = (at: number, patch: Partial<TerrainBand>) =>
		set({ ...rules(), bands: bands().map((band, i) => (i === at ? { ...band, ...patch } : band)) })
	const tiles = () => [{ value: '', label: 'Natural' }, ...client().tiles.map((tile) => ({ value: tile.id, label: tile.name }))]
	const add = () => {
		const first = client().tiles[0]
		set({ ...rules(), bands: [...bands(), { tile: first?.id ?? null }] })
	}
	return (
		<Fold title='Rules' icon='brush.paint'>
			<div data-terrain-rules class='grid gap-[5px]'>
				<p class={note}>
					Paints the ground by its height and slope: the first band that holds of a cell paints it, the others keep their paint. Empty is no limit.
				</p>
				<For each={bands()}>
					{(band, at) => (
						<div class='grid gap-[3px] border-l-2 border-border pl-2' data-terrain-band={at()}>
							<div class={row}>
								<span class={rowName}>Paint</span>
								<Select
									searchable
									size='sm'
									class='min-w-0 flex-1'
									aria-label='Tile of the band'
									value={band.tile ?? ''}
									options={tiles()}
									onValue={(value) => change(at(), { tile: value || null })}
								/>
								<Button
									variant='bare'
									class={control}
									aria-label='Remove the band'
									tip='Takes this band away'
									onClick={() => set({ ...rules(), bands: bands().filter((_, i) => i !== at()) })}
								>
									Remove
								</Button>
							</div>
							<NumberRow
								label='Height from'
								value={band.heightFrom}
								placeholder='any'
								step={0.5}
								onChange={(value) => change(at(), { heightFrom: value })}
							/>
							<NumberRow
								label='Height to'
								value={band.heightTo}
								placeholder='any'
								step={0.5}
								onChange={(value) => change(at(), { heightTo: value })}
							/>
							<NumberRow label='Slope from °' value={band.slopeFrom} placeholder='any' onChange={(value) => change(at(), { slopeFrom: value })} />
							<NumberRow label='Slope to °' value={band.slopeTo} placeholder='any' onChange={(value) => change(at(), { slopeTo: value })} />
						</div>
					)}
				</For>
				<div class='flex gap-1'>
					<Button variant='bare' class={control} data-terrain-add-band onClick={add} tip='A band: a tile for the cells within a height and a slope'>
						Add a band
					</Button>
					<Show when={bands().length}>
						<Button
							variant='bare'
							class={control}
							data-terrain-apply
							onClick={() => props.client.applyTerrainRules()}
							tip='Paints the map by the bands once. One step of the history'
						>
							Apply
						</Button>
					</Show>
				</div>
				<Show when={bands().length}>
					<ToggleRow
						label='Keep live'
						hint='Paints again by the bands after every change to the ground, its levels or its ramps. Each is a step of the history after the change'
						value={!!rules().live}
						onChange={(live) => set({ ...rules(), live })}
					/>
				</Show>
			</div>
		</Fold>
	)
}
