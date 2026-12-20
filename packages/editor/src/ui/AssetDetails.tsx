import { createEffect, createMemo, For, on, onCleanup, Show } from 'solid-js'
import { makeModelStage } from '#editor/editor/modelStages'
import { showForTests } from '@v12-engine/client/common'
import type { ModelInfo } from '@v12-engine/client/lite-views'
import { createAssetStage } from '#editor/editor/assets/assetStage'
import type { Asset, AssetUse } from '#editor/editor/assets/index'
import { BUDGET, PLACE_LABELS, sizeOf, srcOf, tagsFrom } from '#editor/editor/assets/panel'
import { assetUrl, isCompressible, isOwnAsset, isPictureAsset, isSoundAsset } from '#editor/editor/assets/panelModel'
import { categoryLabel, categoryOfAsset } from '#editor/editor/content'
import type { PanelClient } from '#editor/editor/panels'
import { Button, cn, Select, TextField } from '@v12-engine/client/kit'
import { AssetsMany } from './AssetsMany'
import type { AssetsPage } from './AssetsToolbar'
import { control, input, note } from './shared'
import { SoundControls } from './Sound'

/*
 * The Assets panel's details of what is picked (design review D18): a model on the details' one stage (`AssetStageView`),
 * its facts, its tags and category, who made it,
 * where it is used (a click selects it on the map), and what there is to do with it; several picked are `AssetsMany`.
 * What it does is the model's
 */

/** What there is in a model, with what is over the budget said */
function ModelFacts(props: { info: ModelInfo; bytes: number; levels?: number }) {
	const heavy = () => [
		props.info.triangles > BUDGET.triangles &&
			`${props.info.triangles} triangles is many for a unit seen from above${props.levels ? '' : ': lighter levels of it draw it with fewer from far (Make lighter levels, or npm run lod)'}`,
		props.info.bones > BUDGET.bones && `${props.info.bones} bones is many`,
		props.bytes > BUDGET.bytes && `${sizeOf(props.bytes)} is big to load`
	]
	return (
		<div class='grid gap-1' data-asset-facts>
			<p>
				{props.info.triangles} triangles · {props.info.meshes} meshes · {props.info.bones ? `${props.info.bones} bones` : 'no skeleton'}
			</p>
			<p class={note}>{props.info.size.map((n) => n.toFixed(2)).join(' × ')} across, up and deep</p>
			<Show when={props.levels}>
				<p class={note}>
					{props.levels} lighter level{props.levels === 1 ? '' : 's'} of detail made, drawn from far
				</p>
			</Show>
			<For each={heavy().filter(Boolean)}>{(warning) => <p class='text-[12px] text-warning'>{warning}</p>}</For>
			<Show when={props.info.animations.length} fallback={<p class={note}>No animations</p>}>
				<p class={note}>Animations:</p>
				<div class='flex flex-wrap gap-1'>
					<For each={props.info.animations}>{(name) => <span class='bg-panel-deep px-1.5 text-[12px]'>{name}</span>}</For>
				</div>
			</Show>
		</div>
	)
}

/** Where a file is used: selected on the map, or its definition opened, by a click */
function Use(props: { client: PanelClient; use: AssetUse }) {
	const use = props.use
	const action = use.select
		? () => props.client.selection.showTarget(use.select!)
		: use.type && props.client.project.has()
			? () => props.client.openDefinition(use.type!)
			: undefined
	return (
		<Show when={action} fallback={<li class={`${note} mt-0!`}>{`${use.what} · ${use.where}`}</li>}>
			<li>
				<Button variant='bare' class='text-left text-[12px] text-accent hover:underline' onClick={action} data-asset-use>
					{use.what} · {use.where}
				</Button>
			</li>
		</Show>
	)
}

/**
 * The model picked, on the details' one stage (`createAssetStage`): turned by a drag, closer by the wheel. Drawn for
 * the panel while it is open, whatever is picked after: shown for a model, hidden (and not drawn) for the rest
 */
function AssetStageView(props: { page: AssetsPage }) {
	const client = props.page.client
	const src = createMemo(() => {
		const asset = props.page.model.picked()
		return asset?.kind === 'model' ? srcOf(asset.path) : undefined
	})
	let canvas!: HTMLCanvasElement
	let resized: ResizeObserver | undefined
	const stage = createAssetStage(async () => {
		// drawn only when something changed, and the wheel over it comes closer rather than scrolling the details
		const stageMade = (await makeModelStage(client, canvas, { onDemand: true, wheel: 'zooms' }))!
		const made = stageMade.stage
		made.setGuides(false)
		resized = new ResizeObserver(() => {
			stageMade.resize()
			made.invalidate()
		})
		resized.observe(canvas)
		showForTests('assetStage', made)
		return made
	})
	createEffect(on(src, (now) => void stage.show(now === undefined ? undefined : { src: now, scale: 1 })))
	onCleanup(() => {
		resized?.disconnect()
		stage.dispose()
	})
	const state = stage.state
	return (
		<div class={cn('relative', { hidden: src() === undefined })} data-asset-stage={state().now}>
			<canvas
				ref={canvas}
				class='block h-44 w-full touch-none rounded-panel bg-panel-deep outline-none'
				tabIndex={0}
				aria-label='The model: drag to turn it, the wheel to come closer'
			/>
			<Show when={state().now === 'loading' || state().now === 'failed'}>
				<p class={`${note} absolute inset-x-2 bottom-2 mt-0!`}>
					{(() => {
						const now = state()
						return now.now === 'failed' ? `It did not show: ${now.why}` : 'Putting it on the stage…'
					})()}
				</p>
			</Show>
		</div>
	)
}

const when = (modified: number) => (modified ? new Date(modified).toLocaleDateString() : '')

/** What there is to do with a file picked: look into it, put it down, split it, set it up, paint with it, copy its path */
function AssetActions(props: { page: AssetsPage; asset: Asset }) {
	const { open, model } = props.page
	const { putDown, setSplitting, setSettingUp, levelsFor, paintWith, compress } = model
	const asset = () => props.asset
	return (
		<div class='grid gap-1'>
			<Show when={asset().kind === 'model'}>
				<Button
					variant='bare'
					class={control}
					tip='In the Inspector: drawn to turn and look into, part by part, with what it is made of and what it costs'
					onClick={() => open(asset())}
				>
					Look into it
				</Button>
				<Button variant='bare' class={control} onClick={() => putDown(asset())}>
					Put it down, as scenery
				</Button>
				<Button
					variant='bare'
					class={control}
					onClick={() => setSplitting(srcOf(asset().path))}
					tip='Cut it into models of its parts: a part picked in a view of it, named, and written as a GLB or a glTF of its own; as many as wanted'
					data-asset-split
				>
					Split into models…
				</Button>
				<Button
					variant='bare'
					class={control}
					disabled={!props.page.client.project.has()}
					onClick={() => setSettingUp(srcOf(asset().path))}
					tip='Scale it, turn it, name its animations, and write it as what a unit type looks like'
				>
					Set up as a unit…
				</Button>
				<Show when={props.page.client.project.has() && asset().place !== 'map'}>
					<Button
						variant='bare'
						class={control}
						onClick={() => void levelsFor([asset()])}
						tip='Lighter levels of it, drawn from far (npm run lod, through the dev server)'
					>
						Make lighter levels
					</Button>
				</Show>
			</Show>
			<Show when={asset().kind === 'texture' && asset().path.startsWith('textures/')}>
				<Button
					variant='bare'
					class={control}
					tip="A ground of the map's own made of it, picked to paint with in the Terrain panel"
					data-paint-ground
					onClick={() => paintWith(asset())}
				>
					Paint the ground with it
				</Button>
			</Show>
			<Show when={isCompressible(asset(), props.page.client.project)}>
				<Button
					variant='bare'
					class={control}
					tip={
						asset().kind === 'model'
							? 'Its duplicates and what it does not use taken out, as on the way in: written where it is, if it comes out smaller'
							: 'Written again, no larger than its kind is drawn: where it is, if it comes out smaller'
					}
					onClick={() => void compress([asset()])}
					data-asset-compress
				>
					Compress
				</Button>
			</Show>
			<Button variant='bare' class={control} onClick={() => void navigator.clipboard?.writeText(asset().path)}>
				Copy its path
			</Button>
		</div>
	)
}

/**
 * The Assets panel's details of what is picked: one file, or several (`AssetsMany`)
 *
 * @internal
 */
export function AssetDetails(props: { page: AssetsPage }) {
	const { client, model, renameField } = props.page
	const { folder, picked, facts, uses, tagsText, setTagsText, saveTags, categories, categorize, newCategory, setNewCategory, makeCategory } = model
	const { renaming, setRenaming, rename, confirming, remove } = model
	return (
		<div class='scroll-thin grid min-h-0 auto-rows-min gap-2 overflow-y-auto border-l border-border bg-panel-deep/40 p-2' data-asset-details>
			<AssetStageView page={props.page} />
			<Show when={picked()} fallback={<AssetsMany page={props.page} />}>
				{(asset) => (
					<>
						<p class='break-all font-semibold' data-asset-picked>
							{asset().path}
						</p>
						<p class={`${note} mt-0!`}>
							{asset().place === 'map' ? 'Brought by the map' : asset().place === 'game' ? `In ${client.assets.folder}` : PLACE_LABELS[asset().place]}{' '}
							· {sizeOf(asset().size)}
							{when(asset().modified) ? ` · ${when(asset().modified)}` : ''}
						</p>
						<Show when={asset().credit}>
							<p class={`${note} mt-0!`} data-asset-credit>
								By {asset().credit}
								{asset().groupName ? ` (${asset().groupName})` : ''}
							</p>
						</Show>
						<Show when={isSoundAsset(asset())}>
							<SoundControls url={assetUrl(client, asset())} class='w-full' />
						</Show>
						<Show when={isPictureAsset(asset())}>
							<img class='max-h-40 w-full object-contain bg-panel-deep' src={assetUrl(client, asset())} alt='' />
						</Show>
						<Show when={asset().kind === 'model'}>
							<Show when={facts().get(asset().id)} fallback={<p class={note}>Reading it…</p>}>
								{(known) =>
									typeof known() === 'string' ? (
										<p class={note}>{known() as string}</p>
									) : (
										<ModelFacts info={known() as ModelInfo} bytes={asset().size} levels={client.assets.levelsOf(srcOf(asset().path))?.length} />
									)
								}
							</Show>
							<p class={note}>
								In a view: <code>{`{ src: '${srcOf(asset().path)}', scale: 1 }`}</code>
							</p>
						</Show>
						<Show when={asset().place === 'game'}>
							<div class='grid gap-1' data-asset-tags-row>
								<span class={note}>Tags: the words it is found by</span>
								<div class='flex gap-1'>
									<TextField
										variant='bare'
										class={`${input} min-w-0 flex-1`}
										placeholder='gate, wall, stone'
										data-asset-tags
										value={tagsText()}
										onInput={(e) => setTagsText(e.currentTarget.value)}
										onKeyDown={(e) => e.key === 'Enter' && void saveTags(asset(), tagsFrom(tagsText()))}
									/>
									<Button
										variant='bare'
										class={control}
										disabled={tagsFrom(tagsText()).join(',') === asset().tags.join(',')}
										onClick={() => void saveTags(asset(), tagsFrom(tagsText()))}
									>
										Save
									</Button>
								</div>
							</div>
						</Show>
						<Show when={asset().place !== 'map'}>
							<div class='grid gap-1' data-asset-category-row>
								<span class={note}>Category: {categoryLabel(client, asset())}</span>
								<Show when={folder && asset().place === 'game'}>
									<Select
										size='sm'
										aria-label='Its category'
										value={categoryOfAsset(client, asset()) ?? ''}
										none='None'
										options={categories()}
										onValue={(to) => void categorize(asset(), to || undefined)}
									/>
									<div class='flex gap-1'>
										<TextField
											variant='bare'
											class={`${input} min-w-0 flex-1`}
											placeholder='A new category: My weapons'
											data-new-category
											value={newCategory()}
											onInput={(e) => setNewCategory(e.currentTarget.value)}
											onKeyDown={(e) => e.key === 'Enter' && makeCategory()}
										/>
										<Button variant='bare' class={control} disabled={!newCategory().trim()} onClick={makeCategory}>
											Make
										</Button>
									</div>
								</Show>
							</div>
						</Show>
						<div class='grid gap-1' data-asset-uses>
							<span class={note}>Used by{uses()?.uses.length || uses()?.code?.length ? '' : ': nothing on the map or in the game’s files'}</span>
							<Show when={uses()?.uses.length}>
								<ul class='grid gap-0.5'>
									<For each={uses()!.uses}>{(use) => <Use client={client} use={use} />}</For>
								</ul>
							</Show>
							<Show when={uses()?.code?.length}>
								<p class={`${note} mt-0!`}>In the code: {uses()!.code!.join(', ')}</p>
							</Show>
						</div>
						<AssetActions page={props.page} asset={asset()} />
						<Show when={isOwnAsset(asset(), props.page.client.project)}>
							<div class='flex gap-1'>
								<TextField
									variant='bare'
									ref={renameField}
									class={`${input} min-w-0 flex-1`}
									aria-label='Its name'
									data-asset-rename
									value={renaming()}
									onInput={(e) => setRenaming(e.currentTarget.value)}
									onKeyDown={(e) => e.key === 'Enter' && void rename(asset())}
								/>
								<Button variant='bare' class={control} disabled={renaming().trim() === asset().path} onClick={() => void rename(asset())}>
									Rename
								</Button>
							</div>
							<Show when={confirming()}>
								<p class='text-[12px] text-warning' data-asset-confirm>
									{uses()?.uses.length || uses()?.code?.length
										? `Used by ${[...(uses()?.uses.map((use) => use.where) ?? []), ...(uses()?.code ?? [])].join(', ')}. Delete it anyway?`
										: 'Nothing says its name. Delete it?'}
								</p>
							</Show>
							<Button variant='bare' class={control} onClick={() => void remove()} data-asset-delete>
								{asset().place === 'map' ? 'Take it out of the map' : confirming() ? 'Delete it' : 'Delete…'}
							</Button>
						</Show>
					</>
				)}
			</Show>
		</div>
	)
}
