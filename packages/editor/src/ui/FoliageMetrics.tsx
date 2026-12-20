import { For, Show } from 'solid-js'
import { type FoliageMetric, foliageMetrics } from '#editor/editor/foliageOverlays'
import type { PanelClient } from '#editor/editor/panels'

const ms = (value: number) => `${value.toFixed(2)} ms`
const count = (value: number) => value.toLocaleString('en')

/**
 * The grass and bushes in Metrics, a list a layer drawn as them: its chunks drawn of those laid, its tufts and bushes
 * drawn of those laid, what its last laying and its last frame took, and its cells burning now. Of the game played
 * here while it is shown, else of the editor's view and the map; read as often as the panel reads its measures
 */
export function FoliageMetrics(props: { client: PanelClient; tick: number }) {
	const rows = (): FoliageMetric[] => (props.tick, foliageMetrics(props.client))
	return (
		<For each={rows()}>
			{(row) => (
				<dl data-foliage-metrics={row.layer}>
					<dt class='text-[11px] text-faint-foreground'>Grass: {row.layer}</dt>
					<dd />
					<dt>Chunks drawn</dt>
					<dd data-metric='chunks'>
						{count(row.chunksDrawn)} / {count(row.chunks)}
					</dd>
					<dt>Tufts and bushes drawn</dt>
					<dd data-metric='instances'>
						{count(row.instancesDrawn)} / {count(row.instances)}
					</dd>
					<dt>Last laying</dt>
					<dd data-metric='lay'>{ms(row.layMs)}</dd>
					<dt>A frame</dt>
					<dd data-metric='frame'>{ms(row.frameMs)}</dd>
					<dt>Cells burning</dt>
					<dd data-metric='burning'>{count(row.burning)}</dd>
					<Show when={props.client.playedFoliage.counts}>
						{(found) => (
							<>
								<dt>Hiding patches</dt>
								<dd data-metric='patches'>{count(found().patches)}</dd>
							</>
						)}
					</Show>
				</dl>
			)}
		</For>
	)
}
