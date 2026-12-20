import { Key } from '@solid-primitives/keyed'
import { For, Index, type JSX, Show } from 'solid-js'
import type { EditorClient } from '#editor/editor/EditorClient'
import { INSPECTOR_SECTIONS } from '#editor/editor/inspector'
import { createSelectionModel } from '#editor/editor/selectionModel'
import { Button, OwnPiece } from '@v12-engine/client/kit'
import {
	DoodadFields,
	GameSection,
	MarkerFields,
	ObjectChances,
	OwnSection,
	PrefabInstanceSection,
	PrefabStageSection,
	SavePrefab,
	StartsAs,
	ThingFields
} from './Inspector'
import { ModelView } from './ModelView'
import { GameFields, IdField, NameField } from './rows'
import { SelectionActions } from './SelectionActions'
import { SelectionObject } from './SelectionObject'
import { chip, chips, control, follow, h3, kbd, keyOf, note, selectionPanel, subject, typeName } from './shared'

/*
 * The Inspector's selection panel: what is selected on the map, each part of it (`INSPECTOR_SECTIONS`) in its place among
 * a game's sections; a part of a game's own inspected, or a model looked into, in its place. What it shows is its model
 * (`createSelectionModel`, design review D18): this draws it, with the objects' fields (`SelectionObject`) and the
 * arranging and buttons (`SelectionActions`) apart
 */

/**
 * What is selected on the map in the Inspector: or a part of a game's own inspected, or a model looked into
 *
 * @beta
 */
export function SelectionPanel(props: { client: EditorClient }) {
	const model = createSelectionModel(props.client)
	const { objects, camps, first, selected, thingKinds, levelOf, markers, markerShown, rename, any } = model
	const client = follow(props.client, 'selection', 'map', 'inspected', 'registries', 'data', 'files')
	const name = (type: string) => typeName(props.client, type)
	/** The sections of the game's that say they are shown with nothing selected: over the words on how to begin */
	const unasked = () =>
		client()
			.inspector.list()
			.filter((section) => !(INSPECTOR_SECTIONS as readonly string[]).includes(section.id) && !!section.when?.(selected(), props.client))

	return (
		<Show
			when={client().inspected}
			keyed
			fallback={
				<Show when={client().inspectedModel} fallback={selection()}>
					{(inspected) => <ModelView client={props.client} inspected={inspected()} />}
				</Show>
			}
		>
			{(part) => (
				<aside class={selectionPanel} data-inspected={part.id}>
					<Show when={part.title}>
						<h3 class={h3}>{part.title}</h3>
					</Show>
					<OwnPiece own={part} given={{ client: props.client }} />
				</aside>
			)}
		</Show>
	)

	/** What is selected on the map, or how to begin with nothing selected */
	function selection(): JSX.Element {
		return (
			<Show
				when={any()}
				fallback={
					<aside class={selectionPanel}>
						<For each={unasked()}>{(section) => <GameSection client={props.client} section={section} selected={selected()} />}</For>
						<OwnSection id='help' client={props.client} selected={selected()}>
							<p class='mt-2 text-muted-foreground'>
								Left-click to use the tool, right-click to go back to selecting. As in Unity: hold the right button to look around, and{' '}
								<kbd class={kbd}>W</kbd> <kbd class={kbd}>A</kbd> <kbd class={kbd}>S</kbd> <kbd class={kbd}>D</kbd> to fly (<kbd class={kbd}>Q</kbd>{' '}
								<kbd class={kbd}>E</kbd> down and up, <kbd class={kbd}>Shift</kbd> faster); <kbd class={kbd}>Alt</kbd> and drag turns about,
								middle-drag moves the view, the wheel zooms, <kbd class={kbd}>{keyOf(props.client, 'frame')}</kbd> looks at what is selected,{' '}
								<kbd class={kbd}>{keyOf(props.client, 'reset-view')}</kbd> puts it back.
							</p>
							<p class='mt-2 text-muted-foreground'>
								With something selected: drag it or its handles (<kbd class={kbd}>{keyOf(props.client, 'tool.move')}</kbd> move,{' '}
								<kbd class={kbd}>{keyOf(props.client, 'tool.turn')}</kbd> turn, <kbd class={kbd}>{keyOf(props.client, 'tool.resize')}</kbd> resize,{' '}
								<kbd class={kbd}>{keyOf(props.client, 'tool.select')}</kbd> none), <kbd class={kbd}>{keyOf(props.client, 'selection.turn-left')}</kbd>{' '}
								<kbd class={kbd}>{keyOf(props.client, 'selection.turn-right')}</kbd> turn,{' '}
								<kbd class={kbd}>{keyOf(props.client, 'selection.smaller')}</kbd> <kbd class={kbd}>{keyOf(props.client, 'selection.bigger')}</kbd>{' '}
								resize, <kbd class={kbd}>{keyOf(props.client, 'duplicate')}</kbd> copy, <kbd class={kbd}>{keyOf(props.client, 'delete')}</kbd> delete,{' '}
								<kbd class={kbd}>{keyOf(props.client, 'back')}</kbd> takes a drag back. Every key, and other keys for it:{' '}
								<kbd class={kbd}>{keyOf(props.client, 'shortcuts')}</kbd>.
							</p>
						</OwnSection>
					</aside>
				}
			>
				<aside class={selectionPanel}>
					{/* the values of what is selected (EQ6): what they have alike, copied, and set on other things */}
					<div class='mt-1 flex justify-end gap-1' data-inspector-values>
						<Button
							variant='bare'
							class={`${control} py-0.5!`}
							tip='What they have alike, as JSON on the clipboard, to set on other things: not where they stand or what they are'
							data-tip-key={props.client.keys.key('copy-values')}
							data-inspector-copy-values
							onClick={() => props.client.said(props.client.clipboard.copyValues())}
						>
							Copy values
						</Button>
						<Button
							variant='bare'
							class={`${control} py-0.5!`}
							tip='The values copied set on what is selected, as one step: all of them on things of the kind they came from, the fields they have on others'
							data-tip-key={props.client.keys.key('paste-values')}
							data-inspector-paste-values
							onClick={async () => void props.client.said(await props.client.clipboard.pasteValues())}
						>
							Paste values
						</Button>
					</div>
					<OwnSection id='object' client={props.client} selected={selected()}>
						<SelectionObject client={props.client} model={model} />
					</OwnSection>
					<OwnSection id='starts' client={props.client} selected={selected()}>
						<Show when={first()}>
							<StartsAs client={props.client} objects={objects()} />
						</Show>
					</OwnSection>
					<OwnSection id='camps' client={props.client} selected={selected()}>
						<Key each={camps()} by={(camp) => camp.id}>
							{(camp) => (
								<div>
									<h3 class={subject}>Camp, level {camp().units.reduce((sum, type) => sum + levelOf(type), 0)}</h3>
									<Show when={camps().length === 1 && !objects().length}>
										<NameField name={camp().name} onChange={(field) => rename({ camp: camp().id }, field, camp().name)} />
										<IdField id={camp().id} />
									</Show>
									<div class={chips}>
										<Index each={camp().units}>
											{(type, index) => (
												<Button
													variant='bare'
													class={chip}
													tip='Take out'
													disabled={camp().units.length <= 1}
													onClick={() =>
														props.client.setCampUnits(
															camp().id,
															camp().units.filter((_, i) => i !== index)
														)
													}
												>
													{name(type())} ×
												</Button>
											)}
										</Index>
									</div>
								</div>
							)}
						</Key>
					</OwnSection>
					<OwnSection id='markers' client={props.client} selected={selected()}>
						<Show when={markers().length}>
							<h3 class={subject}>{markers().length === 1 ? markers()[0].name : `${markers().length} regions, points and paths`}</h3>
							<p class={note}>Drag them, or their handles, to move, turn and resize them with the rest. Click one to open it in its own tool</p>
							<div class={chips}>
								<Key each={markers()} by={(marker) => marker.key}>
									{(marker) => (
										<Button variant='bare' class={chip} tip='Open in its tool: its name, its size and the rest' onClick={() => marker().open()}>
											{marker().name}
										</Button>
									)}
								</Key>
							</div>
						</Show>
					</OwnSection>
					<OwnSection id='marker' client={props.client} selected={selected()}>
						<Show when={markerShown()} keyed>
							{(marker) => <MarkerFields client={props.client} marker={marker} rename={rename} />}
						</Show>
					</OwnSection>
					<OwnSection id='doodads' client={props.client} selected={selected()}>
						<Show when={client().selection.ids('doodads').size}>
							<DoodadFields client={props.client} />
						</Show>
					</OwnSection>
					<OwnSection id='things' client={props.client} selected={selected()}>
						<Key each={thingKinds()} by={(kind) => kind}>
							{(kind) => (
								<Show when={client().kinds.get(kind())} keyed>
									{(def) => <ThingFields client={props.client} kind={def} things={selected()[`kind:${kind()}`] ?? []} rename={rename} />}
								</Show>
							)}
						</Key>
					</OwnSection>
					<OwnSection id='chances' client={props.client} selected={selected()}>
						<Show when={objects().length && ((client().map.randomGroups?.length ?? 0) || (client().map.itemTables?.length ?? 0))}>
							<ObjectChances client={props.client} objects={objects()} />
						</Show>
					</OwnSection>
					<Show when={client().prefabEditing}>
						{(editing) => <PrefabStageSection client={props.client} editing={editing()} selected={selected()} />}
					</Show>
					<OwnSection id='prefab' client={props.client} selected={selected()}>
						<Show when={client().clipboard.prefabInstanceSelected()} keyed fallback={<SavePrefab client={props.client} />}>
							{(instance) => <PrefabInstanceSection client={props.client} instance={instance} />}
						</Show>
					</OwnSection>
					<OwnSection id='fields' client={props.client} selected={selected()}>
						<GameFields client={props.client} objects={objects()} camps={camps()} />
					</OwnSection>
					<OwnSection id='same' client={props.client} selected={selected()}>
						<Show when={objects().length && new Set(objects().map((object) => object.type)).size === 1}>
							<Button
								variant='bare'
								class={`${control} mt-2 w-full`}
								tip='Every one of this type on the map, selected'
								onClick={() => props.client.selection.selectAllOf(objects()[0].type)}
							>
								Select every {name(objects()[0].type)}
							</Button>
						</Show>
					</OwnSection>
					<SelectionActions client={props.client} model={model} />
				</aside>
			</Show>
		)
	}
}
