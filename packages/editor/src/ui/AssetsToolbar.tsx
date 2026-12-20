import { For } from 'solid-js'
import type { Asset } from '#editor/editor/assets/index'
import { BUDGET, KINDS, NO_CATEGORY, sizeOf } from '#editor/editor/assets/panel'
import type { AssetsModel } from '#editor/editor/assets/panelModel'
import type { EditorMenuItem } from '#editor/editor/EditorClient'
import type { PanelClient } from '#editor/editor/panels'
import { Button, Select, Slider } from '@v12-engine/client/kit'
import { Icon } from './icons'
import { note } from './shared'

/*
 * The Assets panel's toolbar (design review D18): the panel's search, the kinds, Unused, Large, Tagged, New and the
 * favourites, a category, how many are shown, the pictures' size, a grid or a list. What it does is the model's
 */

/**
 * What the Assets panel's pieces are given: the editor, the panel's model, and what is the page's to do with a file
 * (opened, its menu, its name to edit)
 *
 * @beta
 */
export interface AssetsPage {
	/** The editor the panel is in */
	client: PanelClient
	/** What the panel shows and does (`createAssetsModel`) */
	model: AssetsModel
	/** Looks into a model in the Inspector, plays a sound, opens a picture: what Enter and a double click do */
	open(asset: Asset): void
	/** What else there is to do with a file: on a right click */
	menu(asset: Asset): EditorMenuItem[]
	/** Its name to edit, as the menu's Rename… does; selected too, as F2 has it */
	rename(select?: boolean): void
	/** The field its name is edited in, as the details draw it */
	renameField(field: HTMLInputElement): void
}

/**
 * The Assets panel's toolbar
 *
 * @internal
 */
export function AssetsToolbar(props: { page: AssetsPage }) {
	const { filter, kind, flags, setFlags, category, setCategory, categories, shown, assets, size, view } = props.page.model
	const flag = (key: keyof ReturnType<typeof flags>, label: string, tip: string, attr: string) => (
		<Button
			size='sm'
			variant={flags()[key] ? 'chosen' : 'default'}
			aria-pressed={flags()[key] ? 'true' : 'false'}
			tip={tip}
			onClick={() => setFlags((was) => ({ ...was, [key]: !was[key] }))}
			{...{ [attr]: '' }}
		>
			{label}
		</Button>
	)
	return (
		<div class='flex flex-none flex-wrap items-center gap-1.5 border-b border-border px-3 py-2'>
			<div class='w-56'>
				<filter.Field />
			</div>
			<For each={KINDS}>
				{(choice) => (
					<Button
						size='sm'
						variant={kind() === choice.kind ? 'chosen' : 'default'}
						onClick={() => kind.set(choice.kind)}
						data-asset-kind={choice.kind}
						tip={choice.kind === 'all' ? 'Files of every kind' : `The ${choice.label.toLowerCase()} alone`}
					>
						{choice.label}
					</Button>
				)}
			</For>
			<span class='mx-1 h-5 w-px bg-border' />
			{flag(
				'unused',
				'Unused',
				"The game's own files and the map's that nothing on the map or in the game's files uses (the code may still)",
				'data-asset-unused'
			)}
			{flag('large', 'Large', `Over the budgets: ${BUDGET.triangles} triangles, ${BUDGET.bones} bones, ${sizeOf(BUDGET.bytes)}`, 'data-asset-large')}
			{flag('tagged', 'Tagged', 'The files with tags', 'data-asset-tagged')}
			{flag('recent', 'New', 'Taken in this week', 'data-asset-recent')}
			<Button
				size='icon-sm'
				variant={flags().favourites ? 'chosen' : 'default'}
				aria-pressed={flags().favourites ? 'true' : 'false'}
				tip='The favourites alone: a star on a picture makes one'
				aria-label='Favourites'
				onClick={() => setFlags((was) => ({ ...was, favourites: !was.favourites }))}
				data-asset-favourites
			>
				<Icon name='favourite' size={14} />
			</Button>
			<Select
				size='sm'
				class='w-40'
				wide={false}
				aria-label='A category'
				data-tip='The files of one category of the game’s (or of none), or of every one'
				value={category()}
				none='Every category'
				options={[...categories(), { value: NO_CATEGORY, label: 'Of no category' }]}
				onValue={setCategory}
			/>
			<span class='flex-1' />
			<span class={`${note} mt-0! tabular-nums`} data-asset-count>
				{shown().length} of {assets().length}
			</span>
			<div class='flex w-28 items-center' data-tip='How big the pictures are'>
				<Slider value={size()} min={48} max={160} step={4} show={false} onValue={(next) => size.set(next)} class='w-full' />
			</div>
			<Button size='icon-sm' variant={view() === 'grid' ? 'chosen' : 'default'} tip='Pictures' aria-label='Pictures' onClick={() => view.set('grid')}>
				<Icon name='grid' size={14} />
			</Button>
			<Button size='icon-sm' variant={view() === 'list' ? 'chosen' : 'default'} tip='A list' aria-label='A list' onClick={() => view.set('list')}>
				<Icon name='list' size={14} />
			</Button>
		</div>
	)
}
