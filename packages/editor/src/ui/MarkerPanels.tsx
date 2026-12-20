import { For, Show } from 'solid-js'
import { type AreaShape, type MapPath, type MapPoint, type MapRegion, Path, type PathProfile } from '@v12-engine/engine'
import { LightFields } from './LightFields'
import type { PanelClient } from '#editor/editor/panels'
import { type MapEditor, REGION_COLORS } from '#editor/editor/MapEditor'
import { button } from '#editor/ui/looks'
import { NameField, NumberRow, GameFields, MarkerChips, renameMarker, ColorRow, ChoiceRow, ToggleRow } from './rows'
import { follow, brushBox, note, css, row, rowName, control, degrees } from './shared'
import { Button } from '@v12-engine/client/kit'
import type { MapLightSource } from '@v12-engine/client'
import { FieldGroup } from './fieldGroups'

/** The regions of the map, to pick one, and what the one picked is: its name, colour, place and size, and the game's fields */
export function RegionPanel(props: { client: PanelClient }) {
	const client = follow(props.client, 'map', 'selection', 'tool')
	// a copy: the editor changes regions in place, and the panel has to see that they changed
	const picked = (): MapRegion | undefined => {
		const id = client().tool.region
		const region = id === null ? undefined : client().doc.markers.region(id)
		return region && structuredClone(region)
	}
	const rename = (id: number, field: HTMLInputElement, before: string) => {
		const wanted = field.value.trim()
		if (!props.client.said(props.client.setName({ region: id }, wanted || undefined)).ok) field.value = before
		else field.value = wanted
	}
	const reshape = (region: MapRegion, change: Record<string, number | undefined>) => {
		// an emptied field says nothing about the shape: it keeps what it was
		if (Object.values(change).some((value) => value === undefined || !Number.isFinite(value))) return
		props.client.edit((editor) => editor.markers.setRegionShape(region.id, { ...region.shape, ...change } as AreaShape))
	}
	return (
		<section class={brushBox}>
			<MarkerChips
				items={client().map.regions}
				picked={client().tool.region ?? undefined}
				empty='No regions yet: drag on the map to mark one out'
				onPick={(region) => {
					props.client.selection.pick({ region: region.id })
					props.client.framing.focusOn(region.shape)
				}}
				onReorder={(from, to) => props.client.edit((editor) => editor.markers.moveMarker('regions', from, to))}
			/>
			<Show when={picked()}>
				{(region) => (
					<>
						<NameField name={region().name} onChange={(field) => rename(region().id, field, region().name)} />
						<div class={row}>
							<span class={rowName}>Colour</span>
							<For each={REGION_COLORS}>
								{(color) => (
									<Button
										variant='bare'
										class={`${button} size-[18px] flex-none`}
										style={{ background: css(color), outline: region().color?.join() === color.join() ? '2px solid white' : undefined }}
										onClick={() => props.client.edit((editor) => editor.markers.setRegionColor(region().id, color))}
									/>
								)}
							</For>
						</div>
						<FieldGroup>
							<NumberRow label='Middle x' value={region().shape.x} step={0.5} onChange={(x) => reshape(region(), { x })} />
							<NumberRow label='Middle z' value={region().shape.z} step={0.5} onChange={(z) => reshape(region(), { z })} />
						</FieldGroup>
						<Show
							when={region().shape.kind === 'rect'}
							fallback={
								region().shape.kind === 'polygon' ? (
									<div class='text-[11px] text-faint-foreground' data-tip='Drag a corner with the region tool to move it'>
										{(region().shape as { points: unknown[] }).points.length} corners
									</div>
								) : (
									<NumberRow
										label='Radius'
										value={(region().shape as { radius: number }).radius}
										step={0.5}
										min={0.5}
										onChange={(radius) => reshape(region(), { radius })}
									/>
								)
							}
						>
							<NumberRow
								label='Width'
								value={(region().shape as { width: number }).width}
								step={0.5}
								min={1}
								onChange={(width) => reshape(region(), { width })}
							/>
							<NumberRow
								label='Depth'
								value={(region().shape as { depth: number }).depth}
								step={0.5}
								min={1}
								onChange={(depth) => reshape(region(), { depth })}
							/>
						</Show>
						<ChoiceRow
							label='Cinematic'
							hint='Played for everyone the first time a unit of a player walks in, or by the game’s own code'
							value={region().cinematic?.id ?? ''}
							options={[{ value: '', label: 'None' }, ...props.client.cinematics.ids().map((id) => ({ value: id, label: id }))]}
							onChange={(id) =>
								props.client.edit((editor) => editor.markers.setRegionCinematic(region().id, id ? { ...region().cinematic, id } : undefined))
							}
						/>
						<Show when={region().cinematic}>
							{(cinematic) => (
								<ChoiceRow
									label='Played'
									value={cinematic().play ?? 'enter'}
									options={[
										{ value: 'enter', label: 'As a unit walks in' },
										{ value: 'code', label: 'By the game’s code' }
									]}
									onChange={(play) =>
										props.client.edit((editor) =>
											editor.markers.setRegionCinematic(region().id, { id: cinematic().id, ...(play === 'code' && { play: 'code' as const }) })
										)
									}
								/>
							)}
						</Show>
						<GameFields client={props.client} objects={[]} camps={[]} regions={[region()]} />
						<Button variant='bare' class={`${control} mt-1`} onClick={() => props.client.selection.deleteSelection()}>
							Delete region
						</Button>
					</>
				)}
			</Show>
		</section>
	)
}

/** The points of the map, to pick one, and the one picked: its name, place, the way it faces and its colour */
export function PointPanel(props: { client: PanelClient }) {
	const client = follow(props.client, 'map', 'selection', 'tool')
	const picked = (): MapPoint | undefined => {
		const id = client().tool.marker?.point
		const point = id === undefined ? undefined : client().doc.markers.point(id)
		return point && { ...point }
	}
	const set = (id: number, change: Parameters<MapEditor['markers']['setPoint']>[1]) =>
		props.client.edit((editor) => editor.markers.setPoint(id, change))
	const number = (value: number | undefined, then: (value: number) => void) => {
		if (value !== undefined && Number.isFinite(value)) then(value)
	}
	return (
		<section class={brushBox}>
			<MarkerChips
				items={client().map.points}
				picked={client().tool.marker?.point}
				empty='No points yet: click on the map to put one down'
				onPick={(point) => {
					props.client.selection.pick({ point: point.id })
					props.client.framing.focusOn(point)
				}}
				onReorder={(from, to) => props.client.edit((editor) => editor.markers.moveMarker('points', from, to))}
			/>
			<Show when={picked()}>
				{(point) => (
					<>
						<NameField name={point().name} onChange={(field) => renameMarker(props.client, { point: point().id }, field, point().name)} />
						<FieldGroup>
							<NumberRow label='x' value={point().x} step={0.5} onChange={(x) => number(x, (x) => set(point().id, { x }))} />
							<NumberRow label='z' value={point().z} step={0.5} onChange={(z) => number(z, (z) => set(point().id, { z }))} />
						</FieldGroup>
						<NumberRow
							label='Facing °'
							hint='The way it faces: 0 is up the map'
							value={degrees(point().facing)}
							step={15}
							onChange={(facing) => number(facing, (facing) => set(point().id, { facing: (facing * Math.PI) / 180 }))}
						/>
						<ColorRow color={point().color} onPick={(color) => set(point().id, { color })} />
						<Button variant='bare' class={`${control} mt-1`} onClick={() => props.client.selection.deleteMarker()}>
							Delete point
						</Button>
					</>
				)}
			</Show>
		</section>
	)
}

/** The paths of the map, to pick one, and the one picked: its name, width, what it paints, whether it keeps buildings off */
export function PathPanel(props: { client: PanelClient }) {
	const client = follow(props.client, 'map', 'selection', 'tool')
	const picked = (): MapPath | undefined => {
		const id = client().tool.marker?.path
		const path = id === undefined ? undefined : client().doc.markers.path(id)
		return path && structuredClone(path)
	}
	const length = (path: MapPath) => Math.round(new Path(path.points, path.width).length * 10) / 10
	const set = (id: number, change: Parameters<MapEditor['markers']['setPath']>[1]) =>
		props.client.edit((editor) => editor.markers.setPath(id, change))
	const tiles = () => [{ value: '', label: 'Nothing' }, ...props.client.registry.tiles.map((tile) => ({ value: tile.id, label: tile.name }))]
	return (
		<section class={brushBox}>
			<MarkerChips
				items={client().map.paths}
				picked={client().tool.marker?.path}
				empty='No paths yet: click on the map to start one, then click on to lay it out'
				onPick={(path) => {
					props.client.selection.pick({ path: path.id })
					props.client.framing.focusOn(path.points[0])
				}}
				onReorder={(from, to) => props.client.edit((editor) => editor.markers.moveMarker('paths', from, to))}
			/>
			<Show when={picked()}>
				{(path) => (
					<>
						<NameField name={path().name} onChange={(field) => renameMarker(props.client, { path: path().id }, field, path().name)} />
						<p class={note}>
							{path().points.length} points, {length(path())} long. Click to add a point at the end, on the line to put one in between. Del takes the
							point picked away
						</p>
						<NumberRow
							label='Width'
							hint='How wide it is: what it paints and keeps clear, and what the rules count as on it'
							value={path().width}
							step={0.5}
							min={0.5}
							onChange={(width) => {
								if (width !== undefined && Number.isFinite(width)) set(path().id, { width })
							}}
						/>
						<ChoiceRow
							label='Paints'
							hint='The ground under it is painted with this, over the paint of the map'
							value={path().paint ?? ''}
							options={tiles()}
							onChange={(paint) => set(path().id, { paint: paint || undefined })}
						/>
						<ToggleRow
							label='Nothing built on it'
							hint='Buildings may not stand on it: a road that has to stay open'
							value={path().keepClear ?? false}
							onChange={(keepClear) => set(path().id, { keepClear })}
						/>
						<ColorRow color={path().color} onPick={(color) => set(path().id, { color })} />
						<ToggleRow
							label='Carves its bed'
							hint='A road or a river: the ground under it carved and painted as it is laid out, again wherever its points go'
							value={!!path().profile}
							onChange={(on) => set(path().id, { profile: on ? { banks: 2 } : undefined })}
						/>
						<Show when={path().profile}>
							{(profile) => {
								const bed = (change: Partial<PathProfile>) => set(path().id, { profile: { ...profile(), ...change } })
								return (
									<div data-path-profile={path().id}>
										<FieldGroup label='Its bed'>
											<NumberRow
												label='Bed width'
												hint='How wide the bed is, in cells: the path’s own width when it is not set'
												value={profile().width ?? path().width}
												step={0.5}
												min={0.5}
												onChange={(width) => width !== undefined && Number.isFinite(width) && bed({ width })}
											/>
											<NumberRow
												label='Depth'
												hint='How far below the land along it the bed is: 0 for a road, more for a river or a sunken lane'
												value={profile().depth ?? 0}
												step={0.25}
												min={0}
												onChange={(depth) => depth !== undefined && Number.isFinite(depth) && bed({ depth })}
											/>
											<NumberRow
												label='Banks'
												hint='Over how many cells each side the bed is eased into the land'
												value={profile().banks ?? 2}
												step={0.5}
												min={0}
												onChange={(banks) => banks !== undefined && Number.isFinite(banks) && bed({ banks })}
											/>
											<ChoiceRow
												label='Ground'
												hint='The bed is painted with this, over what the path paints'
												value={profile().ground ?? ''}
												options={tiles()}
												onChange={(ground) => bed({ ground: ground || undefined })}
											/>
											<ToggleRow
												label='Water in it'
												hint='A river: deep where the bed is 1 or more down, else shallow, a ford'
												value={profile().water ?? false}
												onChange={(water) => bed({ water })}
											/>
										</FieldGroup>
									</div>
								)
							}}
						</Show>
						<div class={`${row} mt-1`}>
							<Button
								variant='bare'
								class={control}
								tip='Its last point becomes its first'
								onClick={() => props.client.edit((editor) => editor.markers.reversePath(path().id))}
							>
								Reverse
							</Button>
							<Button
								variant='bare'
								class={control}
								tip='The land under it made smooth along it and level across it, as a road, eased into the land around, once: written into the map’s own heights (Carves its bed keeps it carved as the path is changed)'
								onClick={() => props.client.edit((editor) => void editor.brushes.carvePath(path().id))}
							>
								Carve
							</Button>
							<Button variant='bare' class={control} onClick={() => props.client.selection.deleteMarker(true)}>
								Delete path
							</Button>
						</div>
					</>
				)}
			</Show>
		</section>
	)
}

/**
 * A light of the map, to set every way (`MapLightSource`): its name, where it stands, how high, and all a light has
 * (`LightFields`); the next ones put down are as this one is set. The Inspector's and the light tool's
 *
 * @beta
 */
export function LightEditor(props: { client: PanelClient; light: MapLightSource }) {
	const set = (change: Partial<Omit<MapLightSource, 'id'>>) => {
		props.client.edit((editor) => editor.look.setLight(props.light.id, change))
	}
	const number = (value: number | undefined, then: (value: number) => void) => {
		if (value !== undefined && Number.isFinite(value)) then(value)
	}
	return (
		<div class='grid gap-1' data-light-editor={props.light.id}>
			<NameField name={props.light.name} onChange={(field) => renameMarker(props.client, { light: props.light.id }, field, props.light.name ?? '')} />
			<FieldGroup>
				<NumberRow label='x' value={props.light.x} step={0.5} onChange={(x) => number(x, (x) => set({ x }))} />
				<NumberRow label='z' value={props.light.z} step={0.5} onChange={(z) => number(z, (z) => set({ z }))} />
			</FieldGroup>
			<NumberRow
				label='Height'
				hint='How high over the ground, in cells'
				value={props.light.height ?? 1.5}
				step={0.25}
				onChange={(height) => number(height, (height) => set({ height }))}
			/>
			<LightFields value={props.light} hours onChange={(change) => set(change as Partial<MapLightSource>)} />
			<div class='mt-1 flex gap-1'>
				<Button
					variant='bare'
					class={control}
					tip='The next lights put down are as this one is: its colour, reach, when it is on'
					onClick={() => {
						const { id: _, x: __, z: ___, name: ____, ...look } = props.light
						props.client.tool.newLight = look
					}}
				>
					New ones like this
				</Button>
				<Button variant='bare' class={control} onClick={() => props.client.edit((editor) => editor.look.removeLights([props.light.id]))}>
					Delete light
				</Button>
			</div>
		</div>
	)
}

/** The light tool's: the lights of the map to pick one, the one picked to set, and what new ones are */
export function LightPanel(props: { client: PanelClient }) {
	const client = follow(props.client, 'map', 'selection', 'tool')
	const lights = () => (client().map.environment?.lights ?? []).map((light) => ({ ...light, name: light.name ?? `Light ${light.id}` }))
	const picked = (): MapLightSource | undefined => {
		const [id] = [...client().selection.ids('lights')]
		const light = client().doc.look.lights.find((each) => each.id === id)
		return light && structuredClone(light)
	}
	return (
		<section class={brushBox} data-light-panel>
			<MarkerChips
				items={lights()}
				picked={picked()?.id}
				empty='No lights yet: click on the map to put one down'
				onPick={(light) => {
					props.client.selection.pick({ light: light.id })
					props.client.framing.focusOn(light)
				}}
			/>
			<Show
				when={picked()}
				fallback={
					<>
						<p class={note}>New lights are put down as this says:</p>
						<LightFields
							value={client().tool.newLight}
							hours
							onChange={(change) => (props.client.tool.newLight = { ...props.client.tool.newLight, ...(change as Partial<MapLightSource>) })}
						/>
					</>
				}
			>
				{(light) => <LightEditor client={props.client} light={light()} />}
			</Show>
		</section>
	)
}
