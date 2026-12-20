import { createSignal, For, onMount, Show } from 'solid-js'
import type { MapWaterfall, WaterFalls } from '@v12-engine/client'
import { WATER_FALLS } from '@v12-engine/client/common'
import { Button, Checkbox, cn, Label, Select } from '@v12-engine/client/kit'
import type { PanelClient } from '#editor/editor/panels'
import { chosen as chosenClass } from '#editor/ui/looks'
import { asDegrees, asPercent, ColourRow, SliderRow } from './rows'
import { control, follow, iconButton, note, removeButton, row, rowName } from './shared'
import { Icon } from './icons'

/** A sound's name for none: the falls are silent */
const SILENT = ''

/**
 * The waterfalls (WT2), in the Look panel's Water: how they look and whether they are found by themselves where the
 * water spills over a cliff, down a ramp or a step (`WaterLook.falls`), the tool that puts one down by hand, and those put
 * down (`MapEnvironment.waterfalls`) to change, look at or take away. Every change is seen on the map at once, one step
 * of the history each
 */
export function WaterfallsSection(props: { client: PanelClient }) {
	const client = follow(props.client, 'map', 'selection', 'tool')
	const [names, setNames] = createSignal<string[]>([])
	onMount(() => void props.client.assets.ready.then(() => setNames(props.client.assets.soundNames())))
	const water = () => client().map.environment?.water ?? {}
	const falls = () => ({ ...WATER_FALLS, ...water().falls })
	const setFalls = (change: Partial<WaterFalls>, name = 'Change the waterfalls') =>
		props.client.edit((editor) => editor.look.setEnvironment({ water: { ...water(), falls: { ...water().falls, ...change } } }, name))
	const placed = () => client().doc.look.items('waterfalls')
	const picked = () => client().selection.ids('waterfalls')
	const edit = (id: number, change: Partial<MapWaterfall>, name?: string) =>
		props.client.edit((editor) => editor.look.set('waterfalls', id, change, name))
	const sound = () => falls().sound ?? SILENT
	return (
		<>
			<Label class={row} data-tip='Water falling where it spills over a cliff, down a ramp or a step of the ground, and where one is put down'>
				<Checkbox checked={falls().on} onValue={(on) => setFalls({ on })} />
				<span class={rowName}>Waterfalls</span>
			</Label>
			<Show when={falls().on}>
				<Label class={row} data-tip='Found by themselves where the water spills from a level to a lower one, or steps down by the least drop or more'>
					<Checkbox checked={falls().auto} onValue={(auto) => setFalls({ auto })} />
					<span class={rowName}>Found from the ground</span>
				</Label>
				<Show when={falls().auto}>
					<SliderRow
						label='Width'
						title='How much of the edge the water spills over a fall found covers'
						value={falls().width}
						min={0.2}
						max={1}
						step={0.05}
						shown={asPercent}
						onChange={(width) => setFalls({ width })}
					/>
					<SliderRow
						label='Least drop'
						title='How far the water must step down between two cells to fall, where no cliff or ramp is'
						value={falls().least}
						min={0.2}
						max={6}
						step={0.1}
						shown={(v) => v.toFixed(1)}
						onChange={(least) => setFalls({ least })}
					/>
				</Show>
				<SliderRow
					label='Speed'
					title='Cells a second the water runs down them'
					value={falls().speed}
					min={0}
					max={8}
					step={0.1}
					shown={(v) => v.toFixed(1)}
					onChange={(speed) => setFalls({ speed })}
				/>
				<SliderRow
					label='Mist'
					title='How much mist and spray rises at their foot (none at low quality)'
					value={falls().mist}
					min={0}
					max={1}
					step={0.05}
					shown={asPercent}
					onChange={(mist) => setFalls({ mist })}
				/>
				<ColourRow label='Water' value={[...falls().color]} onChange={(color) => setFalls({ color })} />
				<ColourRow label='Foam' value={[...falls().foam]} onChange={(foam) => setFalls({ foam })} />
				<Label class={row} data-tip='What they sound like: a sound made to loop, heard from where each lands'>
					<span class={`${rowName} flex-1`}>Sound</span>
					<Select
						searchable
						size='sm'
						class='min-w-0 flex-1'
						value={sound()}
						options={[
							{ value: SILENT, label: 'None' },
							...(names().includes(sound()) || sound() === SILENT ? names() : [sound(), ...names()]).map((name) => ({ value: name, label: name }))
						]}
						onValue={(value) => setFalls({ sound: value === SILENT ? undefined : value })}
					/>
				</Label>
				<Show when={sound() !== SILENT}>
					<SliderRow
						label='Volume'
						title='How loud a fall a cliff high is: lower ones softer'
						value={falls().volume}
						min={0}
						max={1}
						step={0.05}
						shown={asPercent}
						onChange={(volume) => setFalls({ volume })}
					/>
				</Show>
				<Button
					variant='bare'
					class={cn(control, { [chosenClass]: client().tool.picked.kind === 'waterfall' })}
					onClick={() => props.client.setTool({ kind: 'waterfall' })}
					tip='Click the edge of a cliff to put one down, falling the way [ and ] turn it; drag one to move it'
				>
					Put waterfalls down
				</Button>
				<For each={placed()}>
					{(fall) => (
						<div class={`grid gap-1 p-1.5 ${picked().has(fall.id) ? 'bg-panel-raised' : 'rounded-panel bg-panel-deep'}`}>
							<div class='flex items-center gap-1'>
								<Checkbox checked={fall.on !== false} onValue={(on) => edit(fall.id, { on: on ? undefined : false })} aria-label='Drawn' />
								<span class={`${rowName} flex-1 truncate`}>{fall.name ?? `Waterfall ${fall.id}`}</span>
								<Button
									variant='bare'
									class={iconButton}
									tip='Pick it'
									onClick={() => props.client.selection.pick({ waterfall: fall.id })}
									aria-label='Pick it'
								>
									<Icon name='tool.select' size={14} />
								</Button>
								<Button variant='bare' class={iconButton} tip='Look at it' onClick={() => props.client.framing.focusOn(fall)} aria-label='Look at it'>
									<Icon name='locate' size={14} />
								</Button>
								<Button
									variant='bare'
									aria-label='Take it away'
									class={removeButton}
									tip='Take it away'
									onClick={() => props.client.edit((editor) => editor.look.remove('waterfalls', [fall.id]))}
								>
									<Icon name='close' size={14} />
								</Button>
							</div>
							<SliderRow label='Width' value={fall.width ?? 2} min={0.25} max={16} step={0.25} onChange={(width) => edit(fall.id, { width })} />
							<SliderRow
								label='Falls'
								title='The way it falls: degrees around from north'
								value={((((fall.facing * 180) / Math.PI) % 360) + 360) % 360}
								min={0}
								max={359}
								step={1}
								shown={asDegrees}
								onChange={(degrees) => edit(fall.id, { facing: (degrees * Math.PI) / 180 }, 'Turn a waterfall')}
							/>
							<Label class={row} data-tip='How far it falls: down to the ground or the water ahead of it, or as far as said'>
								<Checkbox checked={fall.drop === undefined} onValue={(found) => edit(fall.id, { drop: found ? undefined : 3 })} />
								<span class={rowName}>Down to what is under it</span>
							</Label>
							<Show when={fall.drop !== undefined}>
								<SliderRow label='Drop' value={fall.drop ?? 3} min={0} max={20} step={0.25} onChange={(drop) => edit(fall.id, { drop })} />
							</Show>
						</div>
					)}
				</For>
				<p class={note}>
					A fall's lip is where the water goes over; mist rises at its foot from medium quality up. Those found by themselves change as the ground and
					the water are changed.
				</p>
			</Show>
		</>
	)
}
