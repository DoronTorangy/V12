import { createMemo, For, Show } from 'solid-js'
import type { UnitHudDef } from '@v12-engine/client'
import type { PanelClient } from '#editor/editor/panels'
import type { UnitHudModel } from '#editor/editor/unitHudModel'
import { NEW_WIDGETS, platesOf, type WidgetNode } from '#editor/editor/unitHudPlates'
import { Button, Select, Tabs, TreeView } from '@v12-engine/client/kit'
import { Icon } from './icons'
import { chip, chips, iconButton, note, removeButton, row } from './shared'
import { PlateFields, RuleFields } from './UnitHudFields'
import { WidgetFields } from './UnitHudWidgetFields'

/*
 * The Unit HUD panel's plates and rules (design review D18): the plate picked (added, a far one, taken away) and its
 * fields, its widgets as a tree (picked, moved, taken away, added by kind) and the picked one's fields; the def's
 * rules. What is written is the model's
 */

/**
 * The Unit HUD panel's plates, widgets and rules, of a HUD that is data
 *
 * @internal
 */
export function UnitHudPlates(props: { client: PanelClient; model: UnitHudModel; def: UnitHudDef }) {
	const { tab, plateKey, pickPlate, plateOptions, newPlate, newFarPlate, removePlatePicked, plate, setPlate, path, setPath, move, removePicked } =
		props.model
	const { tree, expanded, setExpanded, addKind, widget, setField, setRule } = props.model
	const collection = createMemo(() =>
		TreeView.createTreeCollection<WidgetNode>({
			nodeToValue: (node) => node.id,
			nodeToString: (node) => node.label,
			rootNode: { id: 'root', label: '', kind: '', children: tree() }
		})
	)
	return (
		<Tabs
			class='mt-2 grid-cols-[minmax(0,1fr)]'
			value={tab()}
			onValue={(id) => tab.set(id)}
			tabs={[
				{ id: 'widgets', label: 'Plates', tip: 'The plates over the unit and the widgets in each, as a tree' },
				{ id: 'rules', label: 'Rules', tip: 'When each plate shows, from how far, for whom' }
			]}
		>
			{(shown) => (
				<>
					<Show when={shown === 'widgets'}>
						<div class={row}>
							<Select
								size='sm'
								class='min-w-0 flex-1'
								value={String(plateKey())}
								onValue={(value) => pickPlate(value === 'far' ? 'far' : Number(value))}
								options={plateOptions()}
								aria-label='The plate'
								data-tip='The first plate whose when holds is drawn; the far one past within'
							/>
							<Button variant='bare' class={iconButton} tip='Another plate, first, picked when selected' onClick={newPlate} data-unit-hud-add-plate>
								<Icon name='add' size={16} />
							</Button>
							<Show when={!props.def.far}>
								<Button variant='bare' class={chip} tip='A plate past within cells: a thin bar, a dot' onClick={newFarPlate}>
									+ Far
								</Button>
							</Show>
							<Show when={plateKey() === 'far' || platesOf(props.def).length > 1}>
								<Button variant='bare' class={removeButton} tip='Take this plate away' onClick={removePlatePicked}>
									<Icon name='delete' size={14} />
								</Button>
							</Show>
						</div>
						<Show when={plate()}>{(shownPlate) => <PlateFields plate={shownPlate()} far={plateKey() === 'far'} set={setPlate} />}</Show>
						<div class='mt-2 flex items-center gap-1'>
							<span class='text-[11px] font-bold tracking-[0.08em] text-faint-foreground uppercase'>Widgets</span>
							<span class='ml-auto' />
							<Button variant='bare' class={iconButton} disabled={!path()} tip='Up' onClick={() => move(-1)} data-unit-hud-up>
								<Icon name='up' size={14} />
							</Button>
							<Button variant='bare' class={iconButton} disabled={!path()} tip='Down' onClick={() => move(1)} data-unit-hud-down>
								<Icon name='down' size={14} />
							</Button>
							<Button variant='bare' class={removeButton} disabled={!path()} tip='Take it away' onClick={removePicked} data-unit-hud-remove>
								<Icon name='delete' size={14} />
							</Button>
						</div>
						<div class='rounded-md border border-border bg-panel-deep p-1' data-unit-hud-tree>
							<Show when={tree().length} fallback={<p class={`${note} m-1`}>No widgets: add one below.</p>}>
								<TreeView.Root
									collection={collection()}
									expandedValue={expanded()}
									onExpandedChange={(details) => setExpanded(details.expandedValue)}
									selectedValue={path() ? [path()] : []}
									onSelectionChange={(details) => setPath(details.selectedValue[0] ?? '')}
								>
									<TreeView.Tree aria-label='The widgets'>
										<For each={collection().rootNode.children ?? []}>
											{(node, index) => (
												<TreeView.Node
													node={node}
													indexPath={[index()]}
													label={(each) => (
														<span class='truncate' data-unit-hud-node={each.id}>
															{each.label}
														</span>
													)}
												/>
											)}
										</For>
									</TreeView.Tree>
								</TreeView.Root>
							</Show>
						</div>
						<div class={`${chips} mt-1.5`}>
							<For each={Object.entries(NEW_WIDGETS)}>
								{([kind, made]) => (
									<Button
										variant='bare'
										class={chip}
										data-unit-hud-add={kind}
										onClick={() => addKind(kind)}
										tip={path() ? 'Into the widget picked where it holds others, else after it' : 'At the end'}
									>
										+ {made.label}
									</Button>
								)}
							</For>
						</div>
						<Show when={widget()}>{(picked) => <WidgetFields widget={picked()} set={setField} />}</Show>
					</Show>
					<Show when={shown === 'rules'}>
						<RuleFields def={props.def} set={setRule} sharing={props.client.registry.settings.hud} />
					</Show>
				</>
			)}
		</Tabs>
	)
}
