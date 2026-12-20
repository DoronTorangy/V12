import { For, Show } from 'solid-js'
import { MAP_CREEPS, MAP_NEUTRAL, type MapObject } from '@v12-engine/engine'
import type { EditorClient } from '#editor/editor/EditorClient'
import type { SelectionModel } from '#editor/editor/selectionModel'
import { Button, cn, Label, NumberField, Select, Slider } from '@v12-engine/client/kit'
import { Icon } from './icons'
import { UnitModel, UsedBy } from './Inspector'
import { common, IdField, MIXED, NameField, ResetDot } from './rows'
import { control, degrees, follow, iconButton, row, rowName, sliderFigure, sliderName, subject, typeName } from './shared'

/*
 * The Inspector's object fields (design review D18): the objects selected, their type (its code, its data, its
 * model), the one's name, whose they are, how they face, how big, where they stand. What is changed is the editor's
 */

/**
 * The fields of the objects selected, as the Inspector shows them
 *
 * @internal
 */
export function SelectionObject(props: { client: EditorClient; model: SelectionModel }) {
	const { objects, camps, first, dataOf, spots, rename } = props.model
	const client = follow(props.client, 'selection', 'map', 'inspected', 'registries', 'data', 'files')
	/** What every object selected has for something: theirs, or `MIXED` where they differ (shown as mixed, set on all) */
	const shared = <T,>(get: (object: MapObject) => T): T | typeof MIXED => common(objects(), get) as T | typeof MIXED
	const name = (type: string) => typeName(props.client, type)
	/** What is selected, said: the one's type, so many of one type, or so many objects */
	const describe = () => {
		const list = objects()
		if (list.length === 1) return name(list[0].type)
		const kinds = new Set(list.map((object) => object.type))
		return kinds.size === 1 ? `${list.length} × ${name(list[0].type)}` : `${list.length} objects`
	}
	return (
		<Show when={first()}>
			{(object) => (
				<>
					<h3 class={`${subject} flex items-baseline gap-2`}>
						{describe()}
						<Show when={props.client.project.has() && new Set(objects().map((o) => o.type)).size === 1}>
							<Button
								variant='bare'
								class={cn(iconButton, 'self-center')}
								tip='Where this type is defined, in the code editor'
								aria-label='Open its code'
								onClick={() => props.client.openDefinition(objects()[0].type)}
							>
								<Icon name='open-data' size={15} />
							</Button>
							<Button
								variant='bare'
								class={cn(iconButton, 'self-center')}
								tip='Where this type is defined, shown in the Code panel'
								aria-label='Show its code'
								data-inspector-code
								onClick={() => void props.client.code.showDefinition(objects()[0].type)}
							>
								<Icon name='code' size={15} />
							</Button>
						</Show>
						<Show when={dataOf()}>
							{(type) => (
								<Button
									variant='bare'
									class={cn(iconButton, 'ml-auto self-center')}
									tip="Its type's numbers, in the Data panel: changed there for every one of them"
									aria-label='Its data'
									data-inspector-data
									onClick={() => props.client.data.show('units', type())}
								>
									<Icon name='data' size={16} />
								</Button>
							)}
						</Show>
					</h3>
					<Show when={new Set(objects().map((o) => o.type)).size === 1}>
						<UnitModel client={props.client} type={object().type} look={object().look} />
						<div class='mb-1 flex flex-wrap gap-1'>
							<Button
								variant='bare'
								class={control}
								tip='Another type in its place: its place, owner, facing, name and fields kept. The selection, or every one of the type'
								data-change-type
								onClick={() => props.client.askReplace({ type: object().type }, 'selection')}
							>
								Change type…
							</Button>
						</div>
					</Show>
					<Show when={objects().length === 1 && !camps().length}>
						<NameField name={object().name} onChange={(field) => rename({ object: object().id }, field, object().name)} />
						<IdField id={object().id} />
						<Show when={object().name}>{(name) => <UsedBy client={props.client} reference={{ name: name() }} />}</Show>
					</Show>
					<Label class={row} data-tip='Whose it is: a player, nobody (neutral) or the creeps. Type to find one'>
						<span class={rowName}>Owner</span>
						<Select
							searchable
							size='sm'
							class='min-w-0 flex-1'
							value={shared((each) => each.owner) === MIXED ? undefined : String(object().owner)}
							placeholder='mixed'
							options={[
								{ value: String(MAP_NEUTRAL), label: 'Neutral' },
								...client().map.players.map((player) => ({ value: String(player.id), label: player.name })),
								{ value: String(MAP_CREEPS), label: 'Creeps' }
							]}
							onValue={(value) => props.client.setSelectionOwner(Number(value))}
						/>
					</Label>
					<Label class={`${row} relative`} data-tip='The way it faces, in steps of 15 degrees: 0 is up the map'>
						{/* turned on any of them: the dot that takes every one back to 0, as one put down is (EQ6) */}
						<Show when={objects().some((each) => each.facing !== 0)}>
							<ResetDot label='Facing' onReset={() => props.client.said(props.client.resetSelectionField('facing'))} />
						</Show>
						<span class={sliderName}>Facing</span>
						<span class={sliderFigure}>{shared((each) => each.facing) === MIXED ? 'mixed' : `${degrees(object().facing)}°`}</span>
						<Slider
							show={false}
							class='min-w-0 flex-1'
							min={0}
							max={345}
							step={15}
							mixed={shared((each) => each.facing) === MIXED}
							value={degrees(object().facing)}
							onCommit={(value) => props.client.transformSelection({ facing: (value * Math.PI) / 180 })}
						/>
					</Label>
					<Label class={`${row} relative`} data-tip='How big it is drawn: 1 as its type is'>
						<Show when={objects().some((each) => each.scale !== 1)}>
							<ResetDot label='Scale' onReset={() => props.client.said(props.client.resetSelectionField('scale'))} />
						</Show>
						<span class={sliderName}>Scale</span>
						<span class={sliderFigure}>{shared((each) => each.scale) === MIXED ? 'mixed' : object().scale.toFixed(2)}</span>
						<Slider
							show={false}
							class='min-w-0 flex-1'
							min={0.25}
							max={4}
							step={0.05}
							mixed={shared((each) => each.scale) === MIXED}
							value={object().scale}
							onCommit={(value) => props.client.transformSelection({ scale: value })}
						/>
					</Label>
					<div class={row} data-tip='Where it stands, in cells across (x) and down (z) the map: it goes where it can'>
						<span class={rowName}>Position</span>
						<For each={['x', 'z'] as const}>
							{(axis) => (
								// `min` is also where the arrows count their steps from: the spots the object can stand at
								<NumberField
									size='sm'
									class='w-[70px]'
									steppers={false}
									// it goes where it can: what it shows after is where it is
									settle
									step={spots().step}
									min={spots()[axis][0]}
									max={spots()[axis][1]}
									value={shared((each) => each[axis]) === MIXED ? undefined : first()?.[axis]}
									placeholder='mixed'
									aria-label={axis}
									onValue={(value) => props.client.said(props.client.moveSelectionTo({ [axis]: value }))}
								/>
							)}
						</For>
					</div>
				</>
			)}
		</Show>
	)
}
