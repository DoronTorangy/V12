import { createMemo, For, Show } from 'solid-js'
import type { InspectedModel } from '#editor/editor/EditorClient'
import { type PartNode, primitivesOf } from '#editor/editor/modelParts'
import { bytesOf, countOf, type ModelViewModel } from '#editor/editor/modelViewModel'
import type { PanelClient } from '#editor/editor/panels'
import { Button, cn, filterBy, SearchField, Tabs, TreeView } from '@v12-engine/client/kit'
import { ConstructionTab, DamageTab, DeathTab, lookTabs, RallyFlagTab } from './LookTabs'
import { IconTab, SoundsTab } from './LookAssetTabs'
import { PortraitTab } from './PortraitTab'
import { AttackTab } from './AttackTab'
import { ModelDetail } from './ModelDetail'
import { ModelFact, ModelMaterials, ModelPartFacts, ModelSummary } from './ModelViewFacts'
import { note } from './shared'

/*
 * The Model view's tabs (design review D18): its summary, its parts as a tree (found by words, one picked), its
 * materials, its clips (a click plays one), its levels of detail, how it dies, goes up and looks hurt, its file. What
 * is picked and played is the model's
 */

/**
 * The Model view's tabs of what the model is made of
 *
 * @internal
 */
export function ModelViewTabs(props: { client: PanelClient; inspected: InspectedModel; model: ModelViewModel; wide: () => boolean }) {
	const {
		anatomy,
		drawn,
		heavy,
		words,
		setWords,
		found,
		expanded,
		setExpanded,
		picked,
		setPicked,
		pickedPart,
		clip,
		setClip,
		clipWords,
		setClipWords
	} = props.model
	const { stage, show } = props.model
	const tree = createMemo(() =>
		TreeView.createTreeCollection<PartNode>({
			nodeToValue: (node) => node.id,
			nodeToString: (node) => node.label,
			rootNode: { id: 'model', label: '', children: found().parts }
		})
	)
	return (
		<Show when={anatomy()}>
			{(facts) => (
				<Tabs
					class={cn('[&_[data-part=list]]:flex-wrap [&_[data-part=trigger]]:px-2', props.wide() ? 'mt-0' : 'mt-3')}
					tabs={[
						{ id: 'summary', label: 'Summary' },
						{ id: 'parts', label: 'Parts' },
						{ id: 'materials', label: 'Materials' },
						{ id: 'animations', label: 'Clips' },
						{ id: 'detail', label: 'Detail' },
						...lookTabs(props.client, props.inspected.type),
						{ id: 'file', label: 'File' }
					]}
				>
					{(tab) => (
						<>
							<Show when={tab === 'summary'}>
								<ModelSummary anatomy={facts()} drawn={drawn()} heavy={heavy(facts())} as={props.inspected.as} />
							</Show>
							<Show when={tab === 'parts'}>
								<SearchField
									size='sm'
									value={words()}
									onValue={setWords}
									placeholder='Find a part'
									aria-label='Find a part'
									class='mb-1'
									data-model-search
								/>
								<TreeView.Root
									collection={tree()}
									expandedValue={words() ? found().open : expanded()}
									onExpandedChange={(details) => !words() && setExpanded(details.expandedValue)}
									selectionMode='single'
									selectedValue={picked() ? [picked()!] : []}
									onSelectionChange={(details) => setPicked(details.selectedValue[0])}
								>
									<TreeView.Tree aria-label='Its parts' class='max-h-[260px] overflow-y-auto'>
										<For each={tree().rootNode.children ?? []}>
											{(node, index) => (
												<TreeView.Node
													node={node}
													indexPath={[index()]}
													label={(part) => (
														<span class='flex min-w-0 items-baseline gap-1.5'>
															<span class='truncate'>{part.label}</span>
															<Show when={primitivesOf(part).length}>
																<span class={cn(note, 'mt-0 flex-none')}>
																	{countOf(primitivesOf(part).reduce((sum, p) => sum + p.triangles, 0))} ▲
																</span>
															</Show>
															<Show when={part.node?.kind === 'bone'}>
																<span class={cn(note, 'mt-0')}>bone</span>
															</Show>
														</span>
													)}
												/>
											)}
										</For>
									</TreeView.Tree>
								</TreeView.Root>
								<Show when={pickedPart()} fallback={<p class={note}>Pick a part, here or in the view, to see what it is made of.</p>}>
									{(part) => <ModelPartFacts part={part()} anatomy={facts()} />}
								</Show>
							</Show>
							<Show when={tab === 'materials'}>
								<ModelMaterials anatomy={facts()} />
							</Show>
							<Show when={tab === 'animations'}>
								<Show when={facts().animations.length} fallback={<p class={note}>No clips.</p>}>
									<SearchField
										size='sm'
										value={clipWords()}
										onValue={setClipWords}
										placeholder='Find a clip'
										aria-label='Find a clip'
										class='mb-1'
										data-model-clips-search
									/>
									<For each={filterBy(facts().animations, clipWords(), (animation) => animation.name)}>
										{(animation) => (
											<Button
												variant='bare'
												class={cn('mb-0.5 flex w-full items-baseline justify-between gap-2 px-1 text-left hover:bg-panel-raised', {
													'text-accent': clip() === animation.name
												})}
												tip={`${animation.channels} tracks moving ${animation.nodes} nodes: a click plays it`}
												onClick={() => setClip(clip() === animation.name ? undefined : animation.name)}
											>
												<span class='truncate'>{animation.name}</span>
												<span class='flex-none text-muted-foreground tabular-nums'>
													{animation.seconds.toFixed(2)} s · {animation.frames} keys
												</span>
											</Button>
										)}
									</For>
								</Show>
								<For each={facts().skins}>
									{(skin) => (
										<p class={note}>
											Skeleton {skin.name}: {skin.bones} bones, a vertex follows up to {skin.influences}
										</p>
									)}
								</For>
							</Show>
							<Show when={tab === 'detail'}>
								<ModelDetail client={props.client} model={props.inspected.model} anatomy={facts()} stage={stage} reshow={show} />
							</Show>
							<Show when={props.inspected.type && tab === 'attack'}>
								<AttackTab client={props.client} type={props.inspected.type!} stage={stage} model={props.inspected.model} />
							</Show>
							<Show when={props.inspected.type && tab === 'death'}>
								<DeathTab client={props.client} type={props.inspected.type!} stage={stage} model={props.inspected.model} />
							</Show>
							<Show when={props.inspected.type && tab === 'construction'}>
								<ConstructionTab client={props.client} type={props.inspected.type!} stage={stage} model={props.inspected.model} />
							</Show>
							<Show when={props.inspected.type && tab === 'damage'}>
								<DamageTab client={props.client} type={props.inspected.type!} stage={stage} model={props.inspected.model} />
							</Show>
							<Show when={props.inspected.type && tab === 'rallyFlag'}>
								<RallyFlagTab client={props.client} type={props.inspected.type!} stage={stage} model={props.inspected.model} />
							</Show>
							<Show when={props.inspected.type && tab === 'icon'}>
								<IconTab client={props.client} type={props.inspected.type!} stage={stage} model={props.inspected.model} />
							</Show>
							<Show when={props.inspected.type && tab === 'portrait'}>
								<PortraitTab client={props.client} type={props.inspected.type!} stage={stage} model={props.inspected.model} />
							</Show>
							<Show when={props.inspected.type && tab === 'sounds'}>
								<SoundsTab client={props.client} type={props.inspected.type!} stage={stage} model={props.inspected.model} />
							</Show>
							<Show when={tab === 'file'}>
								<ModelFact name='File'>{bytesOf(facts().file.bytes)}</ModelFact>
								<ModelFact name='glTF'>{facts().file.version}</ModelFact>
								<ModelFact name='Made with'>{facts().file.generator ?? 'not said'}</ModelFact>
								<ModelFact name='Nodes'>{countOf(facts().totals.nodes)}</ModelFact>
								<ModelFact name='Extensions'>{facts().file.extensionsUsed.join(', ') || 'none'}</ModelFact>
								<Show when={facts().file.clipsIn?.length}>
									<ModelFact name='Clips in'>{facts().file.clipsIn!.join(', ')}</ModelFact>
								</Show>
								<Show when={facts().file.extensionsRequired.length}>
									<ModelFact name='Needs'>{facts().file.extensionsRequired.join(', ')}</ModelFact>
								</Show>
								<Show when={facts().file.extensionsUsed.some((name) => /draco|meshopt/i.test(name))}>
									<p class={note}>Its meshes are squeezed in the file: they are unpacked as it loads, which takes a little longer.</p>
								</Show>
							</Show>
						</>
					)}
				</Tabs>
			)}
		</Show>
	)
}
