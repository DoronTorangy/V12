import { Show } from 'solid-js'
import { sizeOf, tagsFrom } from '#editor/editor/assets/panel'
import { isCompressible, isOwnAsset } from '#editor/editor/assets/panelModel'
import { Button, Select, TextField } from '@v12-engine/client/kit'
import type { AssetsPage } from './AssetsToolbar'
import { control, input, note, title } from './shared'

/*
 * The Assets panel's details of several files picked (design review D18): how many and how big, tags and a category
 * for the game's own among them, lighter levels of the models, the models and pictures made smaller, deleting them. What it does is the model's
 */

/**
 * The Assets panel's details of several files picked, or what to do to pick one
 *
 * @internal
 */
export function AssetsMany(props: { page: AssetsPage }) {
	const { folder, pickedMany, tagsText, setTagsText, tagAll, categories, categorizeAll, levelsFor, compress, confirming, message, remove } =
		props.page.model
	return (
		<Show
			when={pickedMany().length > 1}
			fallback={
				<p class={note}>Pick a file to see what it is. A model is used by its path in models/, a sound by its name. Shift and Ctrl pick several.</p>
			}
		>
			<p class={title} data-asset-many>
				{pickedMany().length} files · {sizeOf(pickedMany().reduce((sum, asset) => sum + asset.size, 0))}
			</p>
			<Show when={pickedMany().some((asset) => asset.place === 'game')}>
				<div class='grid gap-1'>
					<span class={note}>Add tags to the game's own among them</span>
					<div class='flex gap-1'>
						<TextField
							variant='bare'
							class={`${input} min-w-0 flex-1`}
							placeholder='gate, wall'
							data-asset-tags
							value={tagsText()}
							onInput={(e) => setTagsText(e.currentTarget.value)}
							onKeyDown={(e) => e.key === 'Enter' && tagsFrom(tagsText()).length && void tagAll(tagsFrom(tagsText()))}
						/>
						<Button variant='bare' class={control} disabled={!tagsFrom(tagsText()).length} onClick={() => void tagAll(tagsFrom(tagsText()))}>
							Tag
						</Button>
					</div>
					<Show when={folder}>
						<Select
							size='sm'
							aria-label='Their category'
							value=''
							none='Put them in a category…'
							options={categories()}
							onValue={(to) => void categorizeAll(to || undefined)}
						/>
					</Show>
				</div>
			</Show>
			<Show when={props.page.client.project.has() && pickedMany().some((asset) => asset.kind === 'model' && asset.place !== 'map')}>
				<Button
					variant='bare'
					class={control}
					onClick={() => void levelsFor(pickedMany().filter((asset) => asset.kind === 'model' && asset.place !== 'map'))}
				>
					Make lighter levels of the models
				</Button>
			</Show>
			<Show when={pickedMany().some((asset) => isCompressible(asset, props.page.client.project))}>
				<Button
					variant='bare'
					class={control}
					tip='Each model and picture of the game’s among them made smaller where it is: a model as it is on the way in, a picture written again no larger than its kind is drawn'
					onClick={() => void compress(pickedMany())}
					data-asset-compress
				>
					Compress {pickedMany().filter((asset) => isCompressible(asset, props.page.client.project)).length} files
				</Button>
			</Show>
			<Show when={pickedMany().some((asset) => isOwnAsset(asset, props.page.client.project))}>
				<Show when={confirming()}>
					<p class='text-[12px] text-warning'>{message() || 'Delete them?'}</p>
				</Show>
				<Button variant='bare' class={control} onClick={() => void remove()} data-asset-delete>
					{confirming() ? `Delete ${pickedMany().filter((asset) => isOwnAsset(asset, props.page.client.project)).length} files` : 'Delete…'}
				</Button>
			</Show>
		</Show>
	)
}
