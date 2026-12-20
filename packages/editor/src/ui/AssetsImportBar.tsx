import { Show } from 'solid-js'
import { ASSET_FILE_TYPES } from '#editor/editor/assets/panelModel'
import { Button, Checkbox, pickFiles, Select } from '@v12-engine/client/kit'
import type { AssetsPage } from './AssetsToolbar'
import { control, note } from './shared'

/*
 * The Assets panel's bar of files taken in (design review D18): Import files…, where they go (the map, the game's
 * folder and its category), what pictures and MP3s go in as, and what the last change said. What it does is the model's
 */

/**
 * The Assets panel's bar of files taken in
 *
 * @internal
 */
export function AssetsImportBar(props: { page: AssetsPage }) {
	const { folder, take, into, setInto, intoCategory, setIntoCategory, categories, pictures, setPictures, asMusic, setAsMusic, message } =
		props.page.model
	return (
		<div class='flex flex-none flex-wrap items-center gap-2 border-t border-border px-3 py-1.5'>
			<Button
				variant='bare'
				class={`${control} cursor-pointer`}
				tip='Models (glb, gltf), pictures and sounds, taken in from your disk'
				onClick={() => void pickFiles({ accept: ASSET_FILE_TYPES, multiple: true }).then((files) => void (files.length && take(files)))}
			>
				Import files…
			</Button>
			<span class={`${note} mt-0!`}>or drop them here, into</span>
			<Select
				size='sm'
				class='w-40'
				wide={false}
				value={into()}
				aria-label='Where they go'
				data-tip='Where files taken in go: with the map (maps/<name>.files), or the game’s folder for every map'
				options={[{ value: 'map', label: 'the map' }, ...(folder ? [{ value: 'game', label: "the game's folder" }] : [])]}
				onValue={(value) => setInto(value as 'map' | 'game')}
			/>
			<Show when={into() === 'game' && folder}>
				<span class={`${note} mt-0!`}>in</span>
				<Select
					size='sm'
					class='w-40'
					wide={false}
					aria-label='The category they go in'
					data-tip='The category of the game’s the files taken in are put in'
					value={intoCategory()}
					none='no category'
					options={categories()}
					onValue={setIntoCategory}
				/>
			</Show>
			<span class={`${note} mt-0!`}>Pictures go in as</span>
			<Select
				size='sm'
				class='w-32'
				wide={false}
				value={pictures()}
				aria-label='Pictures go in as'
				data-tip='What a picture taken in is: a texture for models and grounds, an icon, or a picture for the screen'
				options={[
					{ value: 'texture', label: 'textures' },
					{ value: 'icon', label: 'icons' },
					{ value: 'image', label: 'pictures' }
				]}
				onValue={(value) => setPictures(value as 'texture' | 'icon' | 'image')}
			/>
			<Checkbox checked={asMusic()} onValue={setAsMusic} data-tip='MP3s taken in go in as music, not sounds'>
				<span class={`${note} mt-0!`}>MP3s are music</span>
			</Checkbox>
			<span class='flex-1' />
			<Show when={message()}>
				<p class='max-w-[50%] truncate whitespace-pre-line text-[12px]' data-asset-message title={message()}>
					{message()}
				</p>
			</Show>
		</div>
	)
}
