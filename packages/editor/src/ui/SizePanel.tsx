import { createSignal, Show } from 'solid-js'
import type { CellRect, MapSides } from '@v12-engine/engine'
import type { PanelClient } from '#editor/editor/panels'
import { Fold, NumberRow } from './rows'
import { follow, note, control, row, rowName } from './shared'
import { Button, Checkbox, Label, pickFiles } from '@v12-engine/client/kit'

/** The size of the map, the part of it play happens in, heightmaps, and new land to start from */
export function SizePanel(props: { client: PanelClient }) {
	const client = follow(props.client, 'map')
	const map = () => client().map
	const [sides, setSides] = createSignal({ left: 0, right: 0, top: 0, bottom: 0 })
	/** How far everything is to move over, in cells, the size kept */
	const [by, setBy] = createSignal({ x: 0, z: 0 })
	const side = (key: keyof MapSides) => (value: number) => setSides({ ...sides(), [key]: Math.round(value) })
	const bounds = () => map().bounds
	const setBounds = (change: Partial<CellRect>) => {
		const { width, depth } = map()
		props.client.edit((editor) => editor.ground.setBounds({ x: 0, z: 0, width, depth, ...bounds(), ...change }))
	}
	const [low, setLow] = createSignal(0)
	const [high, setHigh] = createSignal(8)
	const [land, setLand] = createSignal({ seed: 1, hillHeight: 2.5, hillScale: 28, plateaus: 3 })
	const writeHeightmap = async () => {
		const { png, low, high } = await props.client.heightmap()
		const link = document.createElement('a')
		link.href = URL.createObjectURL(png)
		link.download = `${map().name || 'map'}.heights.png`
		link.click()
		URL.revokeObjectURL(link.href)
		props.client.say(`Wrote the heightmap: black is ${low.toFixed(2)}, white is ${high.toFixed(2)}`)
	}
	return (
		<>
			<Fold title='Size'>
				<p class={note}>
					{map().width} × {map().depth} now. Cells to add on each side, or less than 0 to cut: what is no longer on the map is gone.
				</p>
				<NumberRow label='West (x 0)' value={sides().left} onChange={(value) => value !== undefined && side('left')(value)} />
				<NumberRow label='East' value={sides().right} onChange={(value) => value !== undefined && side('right')(value)} />
				<NumberRow label='North (z 0)' value={sides().top} onChange={(value) => value !== undefined && side('top')(value)} />
				<NumberRow label='South' value={sides().bottom} onChange={(value) => value !== undefined && side('bottom')(value)} />
				<Button
					variant='bare'
					class={control}
					onClick={() => {
						props.client.said(props.client.resizeMap(sides()))
						setSides({ left: 0, right: 0, top: 0, bottom: 0 })
					}}
				>
					Make it {map().width + sides().left + sides().right} × {map().depth + sides().top + sides().bottom}
				</Button>
			</Fold>
			<Fold title='Offset'>
				<p class={note}>
					Everything moved over by whole cells, the size kept: the ground, what is on it, the bounds, the starts. What goes past an edge is gone.
				</p>
				<NumberRow label='East (x)' value={by().x} onChange={(x) => x !== undefined && setBy({ ...by(), x: Math.round(x) })} />
				<NumberRow label='South (z)' value={by().z} onChange={(z) => z !== undefined && setBy({ ...by(), z: Math.round(z) })} />
				<Button
					variant='bare'
					class={control}
					disabled={!by().x && !by().z}
					data-offset-map
					onClick={() => {
						props.client.said(props.client.offsetMap(by()))
						setBy({ x: 0, z: 0 })
					}}
				>
					Move it by {by().x}, {by().z}
				</Button>
			</Fold>
			<Fold title='Bounds of play'>
				<Label class={row}>
					<Checkbox
						checked={!!bounds()}
						onValue={(checked) => {
							const margin = Math.min(8, Math.floor(Math.min(map().width, map().depth) / 4))
							const { width, depth } = map()
							props.client.edit((editor) =>
								editor.ground.setBounds(checked ? { x: margin, z: margin, width: width - 2 * margin, depth: depth - 2 * margin } : undefined)
							)
						}}
					/>
					<span class={rowName}>Play on part of the map</span>
				</Label>
				<Show when={bounds()}>
					{(rect) => (
						<>
							<NumberRow label='From x' value={rect().x} onChange={(x) => x !== undefined && setBounds({ x })} />
							<NumberRow label='From z' value={rect().z} onChange={(z) => z !== undefined && setBounds({ z })} />
							<NumberRow label='Width' value={rect().width} onChange={(width) => width !== undefined && setBounds({ width })} />
							<NumberRow label='Depth' value={rect().depth} onChange={(depth) => depth !== undefined && setBounds({ depth })} />
						</>
					)}
				</Show>
				<p class={note}>Nothing walks or is built beyond them, and the camera keeps inside. What is beyond is scenery, drawn darker.</p>
			</Fold>
			<Fold title='Heightmap'>
				<NumberRow
					label='Black is'
					hint='The height of the darkest'
					value={low()}
					step={0.5}
					onChange={(value) => value !== undefined && setLow(value)}
				/>
				<NumberRow
					label='White is'
					hint='The height of the lightest'
					value={high()}
					step={0.5}
					onChange={(value) => value !== undefined && setHigh(value)}
				/>
				<Button
					variant='bare'
					class={`${control} cursor-pointer text-center`}
					onClick={() =>
						void pickFiles({ accept: 'image/*' }).then(([file]) => {
							if (file) void props.client.readHeightmap(file, low(), high()).then((read) => props.client.said(read))
						})
					}
				>
					Read a picture…
				</Button>
				<Button variant='bare' class={control} onClick={() => void writeHeightmap()}>
					Write the ground as a picture
				</Button>
			</Fold>
			<Fold title='New land'>
				<NumberRow label='Seed' value={land().seed} onChange={(seed) => seed !== undefined && setLand({ ...land(), seed: Math.round(seed) })} />
				<NumberRow
					label='Hill height'
					value={land().hillHeight}
					step={0.5}
					onChange={(hillHeight) => hillHeight !== undefined && setLand({ ...land(), hillHeight })}
				/>
				<NumberRow
					label='Hill width'
					value={land().hillScale}
					onChange={(hillScale) => hillScale !== undefined && setLand({ ...land(), hillScale: Math.max(hillScale, 2) })}
				/>
				<NumberRow
					label='Plateaus'
					value={land().plateaus}
					onChange={(plateaus) => plateaus !== undefined && setLand({ ...land(), plateaus: Math.max(Math.round(plateaus), 0) })}
				/>
				<div class='grid grid-cols-2 gap-1'>
					<Button variant='bare' class={control} onClick={() => props.client.edit((editor) => editor.ground.generate(land()))}>
						Make it
					</Button>
					<Button
						variant='bare'
						class={control}
						tip='Another seed'
						onClick={() => {
							setLand({ ...land(), seed: props.client.doc.rng.int(0, 99999) })
							props.client.edit((editor) => editor.ground.generate(land()))
						}}
					>
						Another
					</Button>
				</div>
				<p class={note}>New hills, cliffs and ramps. The water, the paint and what is on the map stay. One step: undo takes it back.</p>
			</Fold>
		</>
	)
}
