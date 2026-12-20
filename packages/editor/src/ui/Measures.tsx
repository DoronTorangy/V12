import { createSignal, For, Show } from 'solid-js'
import { BUILD_REACH, type MapReport, measureMap, walkingTime } from '@v12-engine/engine'
import type { PanelClient } from '#editor/editor/panels'
import { follow, brushBox, title, row, rowName, note, typeName, control } from './shared'
import { Button, Label, Select } from '@v12-engine/client/kit'

/** What the measure tool measured, and the unit type the way on foot is timed for */
export function MeasurePanel(props: { client: PanelClient }) {
	const client = follow(props.client, 'tool')
	const { registry } = props.client
	const walkers = registry.units.all().filter((def) => def.kind === 'unit' && (def.stats.moveSpeed ?? 0) > 0)
	const unit = () => client().tool.measureFor ?? walkers[0]?.id
	const measured = () => client().tool.measurement
	const straight = () => {
		const now = measured()
		return now?.to ? Math.hypot(now.to.x - now.from.x, now.to.z - now.from.z) : undefined
	}
	return (
		<section class={brushBox}>
			<h3 class={title}>Measure</h3>
			<Label class={row}>
				<span class={rowName}>Timed for</span>
				<Select
					searchable
					size='sm'
					class='min-w-0 flex-1'
					value={unit() ?? ''}
					options={[...walkers.map((def) => ({ value: def.id, label: def.name }))]}
					onValue={(value) => {
						props.client.tool.measureFor = value
						props.client.changes.mark('tool')
					}}
				/>
			</Label>
			<Show when={straight() !== undefined} fallback={<p class={note}>{measured() ? 'Now click where to' : 'Click where from'}</p>}>
				<p>Straight: {straight()!.toFixed(1)} cells</p>
				<Show when={measured()?.walk} fallback={<p class='text-warning'>No way on foot</p>}>
					{(walk) => (
						<p>
							On foot: {walk().length.toFixed(1)} cells
							<Show when={unit() && walkingTime(registry, unit()!, walk().length)}>
								{(seconds) => (
									<span class={note}>
										{' '}
										· {seconds()} s for {typeName(props.client, unit()!)}
									</span>
								)}
							</Show>
						</p>
					)}
				</Show>
				<p class={note}>A click starts again, Esc lets go</p>
			</Show>
		</section>
	)
}

/**
 * What the map is like to play on: rushes, the narrowest passage, each start side by side, and what is not fair
 *
 * @beta
 */
export function MeasuresSection(props: { client: PanelClient }) {
	const [report, setReport] = createSignal<MapReport>()
	const name = (id: number) => props.client.map.players.find((player) => player.id === id)?.name ?? `Player ${id}`
	return (
		<>
			<Button
				variant='bare'
				class={control}
				onClick={() => setReport(measureMap(props.client.map, props.client.registry))}
				tip='Measured on foot, with what is in the way'
			>
				{report() ? 'Measure it again' : 'Measure the map'}
			</Button>
			<Show when={report()}>
				{(measured) => (
					<div class='grid gap-1'>
						<Show when={measured().rushes.length} fallback={<p class={note}>No two starts to measure between</p>}>
							<p class={note}>The way on foot between the starts</p>
							<For each={measured().rushes}>
								{(rush) => (
									<p>
										{name(rush.from)} to {name(rush.to)}:{' '}
										{rush.length === undefined ? <span class='text-danger'>no way</span> : `${rush.length} cells`}
									</p>
								)}
							</For>
						</Show>
						<Show when={measured().narrowest}>
							{(narrowest) => (
								<p>
									Narrowest on the way: {narrowest().width} cells{' '}
									<Button variant='bare' class='text-accent' onClick={() => props.client.framing.focusOn(narrowest().at)}>
										look
									</Button>
								</p>
							)}
						</Show>
						<For each={measured().starts}>
							{(start) => (
								<div class='rounded-panel bg-panel-deep p-1.5'>
									<p class={title}>{start.name}</p>
									<p class={note}>
										{start.mine ? `Nearest mine ${start.mine.distance} cells away, ${start.mine.amount} in it` : 'No mine to walk to'}
									</p>
									<p class={note}>
										{start.buildable} cells to build on, {start.trees} trees, within {BUILD_REACH}
									</p>
								</div>
							)}
						</For>
						<For each={measured().unfair}>{(line) => <p class='text-[12px] text-warning'>{line}</p>}</For>
						<For each={measured().game}>
							{(measure) => (
								<p>
									{measure.name}: {measure.value}
								</p>
							)}
						</For>
					</div>
				)}
			</Show>
		</>
	)
}
