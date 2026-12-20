import { isAnimationFile } from '@v12-engine/client/common'
import { createSignal, onMount } from 'solid-js'
import type { EditorClient } from '#editor/editor/EditorClient'
import type { PanelClient } from '#editor/editor/panels'
import type { EditorChangeKind } from '#editor/editor/changes'
import { categoryOfAsset, sharedGroupOrder } from '#editor/editor/content'
import type { Project, ProjectAsset } from '#editor/editor/project'
import { button, field, heading } from '#editor/ui/looks'

export { BRUSH_GROUPS, REGION_SHAPES } from '#editor/editor/toolNames'
/** The look of a button of the editor's panels, and of the one picked among them */
export { button, chosen } from './looks'

/**
 * Turns a colour of the map (RGB, 0..1 each) into a CSS `rgb()` colour
 *
 * @beta
 */
export const css = (color: readonly number[]) => `rgb(${color.map((c) => Math.round(c * 255)).join(' ')})`

/**
 * Turns radians into degrees, rounded to a whole number
 *
 * @beta
 */
export const degrees = (radians: number) => Math.round((radians * 180) / Math.PI)

/**
 * The classes of a button of the editor's panels, with padding for a control
 *
 * @beta
 */
export const control = `${button} px-2 py-1`

/**
 * What a tooltip adds where the code can be opened: only with a project, whose dev server opens it
 *
 * @beta
 */
export const openHint = (project: Pick<Project, 'has'>): string => (project.has() ? '. Alt+click opens where it is defined' : '')

/**
 * The classes of a button that fills the width of a strip of tools, its words left
 *
 * @beta
 */
export const toolButton = `${control} w-full text-left`

/**
 * The classes of a text input of the editor's panels
 *
 * @beta
 */
export const input = `${field} cursor-text`

/**
 * The classes of a panel's heading
 *
 * @beta
 */
export const title = `${heading} leading-[normal]`

/**
 * The classes of a panel's smaller heading, with space above and below
 *
 * @beta
 */
export const h3 = `${title} mt-4 mb-2`

/**
 * The name of what a panel is about: what is selected
 *
 * @beta
 */
export const subject = 'mt-2 mb-2 font-display text-[19px] leading-tight font-bold text-accent'

/**
 * What opens a part of a panel that folds away, a line of its own (`Collapsible.Trigger`), and the part with it
 *
 * @beta
 */
export const foldBar =
	'h-[38px] gap-2.5! px-3 text-[14px]! transition-colors hover:bg-panel-raised hover:text-foreground! data-[state=open]:text-accent!'
/**
 * The classes of the part of a panel that folds away; it lights for a moment when a search finds it
 *
 * @beta
 */
export const foldPart = 'border-b border-border transition-colors duration-500 data-found:bg-accent-soft'

/**
 * The name of a slider's row and the figure it is at (`Scale` and `1.00`): two columns of their own, the same width on every
 * such row, so the sliders start on one line whatever the figure says
 *
 * @beta
 */
export const sliderName = 'w-[58px] shrink-0 text-muted-foreground'

/**
 * The classes of the figure a slider's row shows, a column of fixed width with its digits aligned
 *
 * @beta
 */
export const sliderFigure = 'w-[46px] shrink-0 text-right text-foreground tabular-nums'

/**
 * What opens a group that folds away (`Collapsible.Trigger`): a heading, with its chevron
 *
 * @beta
 */
export const foldTitle = 'mt-2 text-[11px]! font-bold tracking-[0.08em] text-faint-foreground! uppercase hover:text-foreground!'

/**
 * Drawn at the size the settings say (`EditorPrefs.uiScale`, EQ17): the bars, rails, panels and tool strip, by the
 * variable the editor's element has (`--editor-ui-scale`)
 *
 * @beta
 */
export const uiScaled = '[zoom:var(--editor-ui-scale,1)]'

/**
 * The classes of a small faint note under a field
 *
 * @beta
 */
export const note = 'mt-1 text-[12px] text-faint-foreground'

/**
 * The classes of a key shown in words, a small boxed monospaced cap
 *
 * @beta
 */
export const kbd = 'rounded-[3px] border border-border px-1 font-mono text-[11px] leading-[normal] text-faint-foreground'

/**
 * The classes of a grid of two equal columns for buttons
 *
 * @beta
 */
export const grid = 'grid grid-cols-[1fr_1fr] gap-[3px]'

/**
 * A row of a panel: its name, then what sets it. `field-row` is what a panel's search finds it by (`FieldFilter`); in a
 * group of two a line (`FieldGroup`) it is as wide as its share
 *
 * @beta
 */
export const row = 'field-row mb-1.5 flex min-w-0 items-center gap-1.5'

/**
 * The name of a row: in a group of two a line (`FieldGroup`, where it is wide enough for two: a container query), as wide
 * as its words, cut short past half the row, and the field beside it as wide as there is room
 *
 * @beta
 */
export const rowName =
	'min-w-[84px] text-muted-foreground @min-[17rem]/fields:max-w-[50%] @min-[17rem]/fields:min-w-0 @min-[17rem]/fields:flex-none @min-[17rem]/fields:truncate'

/**
 * A field of a row that is narrow alone (a number's 110 pixels): as wide as there is room in a group of two a line
 * (`FieldGroup`, where it is wide enough for two)
 *
 * @beta
 */
export const rowFieldInGroup = '@min-[17rem]/fields:w-auto! @min-[17rem]/fields:min-w-0 @min-[17rem]/fields:flex-1'

/**
 * The classes of a select in a row: a field that takes the room that is left
 *
 * @beta
 */
export const rowSelect = `${field} min-w-0 flex-1`

/**
 * The classes of the box that holds the brush's settings
 *
 * @beta
 */
export const brushBox = 'mt-2.5 grid gap-1.5 rounded-md border border-border bg-panel-deep p-2'

/**
 * The classes of a brush setting's label and its field, stacked
 *
 * @beta
 */
export const brushLabel = 'grid gap-0.5'

/**
 * A slider of a panel: its name, then the slider with its value
 *
 * @beta
 */
export const sliderRow =
	'field-row mb-1.5 grid grid-cols-[96px_minmax(0,1fr)] @min-[17rem]/fields:grid-cols-[minmax(0,auto)_minmax(0,1fr)] items-center gap-2 [&_[data-scope=slider]>span]:w-auto! [&_[data-scope=slider]>span]:min-w-10 [&_[data-scope=slider]>span]:font-mono [&_[data-scope=slider]>span]:text-foreground'

/**
 * The classes of a title for a group of rows in a panel
 *
 * @beta
 */
export const sectionTitle = 'mt-2 mb-0.5 font-semibold text-foreground'

/**
 * The classes of a row of chips
 *
 * @beta
 */
export const chips = 'mb-1.5 flex min-h-[26px] flex-wrap gap-[3px]'

/**
 * The classes of one chip, a rounded button
 *
 * @beta
 */
export const chip = `${button} rounded-full! px-2.5 py-0.5 text-[12px]`

/**
 * A button with nothing on it but an icon: what it does is its tooltip and its label
 *
 * @beta
 */
export const iconButton =
	'grid size-7 flex-none place-content-center rounded-panel text-muted-foreground transition-colors hover:bg-panel-raised hover:text-foreground disabled:pointer-events-none disabled:opacity-40'

/**
 * The same, with a face and an edge: beside fields
 *
 * @beta
 */
export const squareButton = `${button} grid size-7 flex-none place-content-center text-muted-foreground hover:text-foreground`

/**
 * A button with an icon before its words
 *
 * @beta
 */
export const labelButton = `${button} flex h-7 min-w-0 items-center gap-2 px-2 text-left text-[13px]`

/**
 * Buttons with icons and words, as many to a row as fit
 *
 * @beta
 */
export const labelButtons = 'grid grid-cols-[repeat(auto-fill,minmax(118px,1fr))] gap-1'

/**
 * A button that adds one more of something: a dashed edge
 *
 * @beta
 */
export const addButton =
	'flex h-7 items-center justify-center gap-1.5 rounded-panel border border-dashed border-border-strong px-3 text-[13px] text-muted-foreground transition-colors hover:border-accent-line hover:text-foreground disabled:pointer-events-none disabled:opacity-40'

/**
 * A button that takes something away: an icon, red under the pointer
 *
 * @beta
 */
export const removeButton = `${iconButton} hover:text-danger`

/**
 * A line of a list: lit under the pointer, marked with the accent at its left edge when it is the one picked
 *
 * @beta
 */
export const listRow =
	'flex h-7 w-full min-w-0 items-center gap-2 border-l-2 border-transparent px-3 text-left text-[14px] transition-colors hover:bg-panel-raised'
/**
 * The classes added to a line of a list for the one picked, over `listRow`
 *
 * @beta
 */
export const listRowPicked = 'border-accent! bg-accent-soft text-accent'

/**
 * A swatch of a colour or a picture, ringed in the accent when it is the one picked
 *
 * @beta
 */
export const swatch =
	'aspect-square min-w-[22px] rounded-panel border border-border-strong outline-2 outline-offset-1 outline-transparent transition-[outline-color,scale] active:scale-92'
/**
 * The classes added to a swatch for the one picked, over `swatch`: the accent ring
 *
 * @beta
 */
export const swatchPicked = 'outline-accent'

/**
 * Swatches, as many to a row as fit
 *
 * @beta
 */
export const swatches = 'grid grid-cols-[repeat(auto-fill,minmax(34px,1fr))] gap-1.5'

/**
 * Tiles of icons with their names, as many to a row as fit
 *
 * @beta
 */
export const tiles = 'grid grid-cols-[repeat(auto-fill,minmax(54px,1fr))] gap-1'

/**
 * A panel's section: its heading, and what is picked of it on the right
 *
 * @beta
 */
export const sectionHead = 'mt-4 mb-2 flex items-baseline gap-2 first:mt-1'

/**
 * What says there is nothing yet, and how to make some: a dashed box
 *
 * @beta
 */
export const emptyBox = 'rounded-md border border-dashed border-border-strong px-3.5 py-5 text-center text-[13px] text-faint-foreground'

/**
 * The classes of a panel that shows what is selected: it fills the dock and scrolls
 *
 * @beta
 */
export const selectionPanel = 'relative h-full overflow-y-auto bg-panel px-3 pt-1 pb-3 text-[13px] text-foreground'

/**
 * What a unit type is called, or what the map calls it when the game has no such type
 *
 * @beta
 */
export const typeName = (client: PanelClient, type: string) =>
	type.startsWith('@') ? `any ${type.slice(1)}` : client.registry.units.has(type) ? client.registry.unit(type).name : `Unknown type "${type}"`

/**
 * The editor, read again in Solid whenever one of these parts of it changes (`EditorChangeKind`): a panel says what it
 * shows, and runs again for that alone (`follow(editor, 'map', 'selection')`)
 *
 * @beta
 */
export const follow =
	<Client extends Pick<EditorClient, 'changes'>>(client: Client, ...kinds: [EditorChangeKind, ...EditorChangeKind[]]) =>
	(): Client => {
		client.changes.of(...kinds)
		return client
	}

/**
 * Every model there is to put down as scenery: the view's, the game's and the shared ones while developing, the map's own
 *
 * @beta
 */
export function createDoodadModels(client: () => PanelClient): () => string[] {
	const groups = createDoodadGroups(client)
	return () => [...new Set(groups().flatMap((group) => group.models))].sort()
}

/**
 * The models that can be put down as scenery, by where they are from and their category: the game's list, the map's
 * own, the game's folder's and the project's shared folder's by their categories (`EditorClient.assetCategoryOf`),
 * and each group of `@v12-engine/assets` (Nature first) or the category the game puts its files in
 *
 * @beta
 */
export function createDoodadGroups(client: () => PanelClient): () => { name: string; models: string[] }[] {
	const [found, setFound] = createSignal<ProjectAsset[]>([])
	const [own, setOwn] = createSignal<ProjectAsset[]>([])
	onMount(() => {
		if (!client().project.has()) return
		void client()
			.project.listAssets(client().assets.folder)
			.then(
				(listed) => {
					setOwn(listed.own.filter((asset) => asset.kind === 'model'))
					setFound(listed.shared.filter((asset) => asset.kind === 'model'))
				},
				() => undefined
			)
	})
	const path = (asset: ProjectAsset) => asset.path.slice('models/'.length)
	return () => {
		const packed = Object.keys(client().pack)
			.filter((file) => file.startsWith('models/') && !isAnimationFile(file))
			.map((file) => file.slice('models/'.length))
		const groups: { name: string; models: string[] }[] = [
			{ name: "The game's", models: [...(client().view.ground?.doodads ?? [])] },
			{ name: "The map's", models: packed }
		]
		/** Files by the category the game gives them (`EditorClient.assetCategoryOf`), in the order they come */
		const byCategory = (assets: ProjectAsset[], none: string) => {
			const named = new Map<string, string[]>()
			for (const asset of assets) {
				const category = categoryOfAsset(client(), asset)
				const name = category ? client().assetCategoryName(category, category === asset.group ? asset.groupName : undefined) : none
				named.set(name, [...(named.get(name) ?? []), path(asset)])
			}
			for (const [name, models] of named) groups.push({ name, models })
		}
		byCategory(own(), "The game's files")
		const shared = found()
		byCategory(
			shared.filter((asset) => !asset.group),
			'Shared'
		)
		byCategory(
			shared
				.filter((asset) => asset.group)
				.sort((a, b) => sharedGroupOrder(a.group!) - sharedGroupOrder(b.group!) || a.group!.localeCompare(b.group!)),
			'Shared'
		)
		// one group of a name (a category the game's files and the shared ones both have), each model once, in the first group that has it
		const merged = new Map<string, string[]>()
		for (const group of groups) merged.set(group.name, [...(merged.get(group.name) ?? []), ...group.models])
		const seen = new Set<string>()
		return [...merged]
			.map(([name, models]) => ({ name, models }))
			.map((group) => ({ name: group.name, models: [...new Set(group.models)].filter((model) => !seen.has(model) && seen.add(model)).sort() }))
			.filter((group) => group.models.length)
	}
}

/**
 * A colour of the map's as a CSS hex, for a colour input, and back
 *
 * @beta
 */
export const hex = (color: readonly number[]) =>
	`#${color
		.map((c) =>
			Math.round(c * 255)
				.toString(16)
				.padStart(2, '0')
		)
		.join('')}`

/**
 * Turns a CSS hex colour (`#rrggbb`) into a colour of the map: RGB, 0..1 each, rounded to two places
 *
 * @beta
 */
export const unhex = (value: string): [number, number, number] =>
	[1, 3, 5].map((i) => Math.round((parseInt(value.slice(i, i + 2), 16) / 255) * 100) / 100) as [number, number, number]

/**
 * A colour that may say how much of it is seen (`[r, g, b]` or `[r, g, b, a]`, 0..1 each) as a CSS hex with its alpha
 * (`#rrggbbaa`), whole (`ff`) where it says none: for a colour picker that shows it
 *
 * @beta
 */
export const hexa = (color: readonly number[]) => hex([color[0] ?? 0, color[1] ?? 0, color[2] ?? 0, color[3] ?? 1])

/**
 * Turns a CSS hex colour with its alpha (`#rrggbbaa`, or `#rrggbb`) into a colour: RGB where it is whole (as a colour
 * written before alpha was is), else RGBA, 0..1 each, rounded to two places
 *
 * @beta
 */
export const unhexa = (value: string): [number, number, number] | [number, number, number, number] => {
	const rgb = unhex(value)
	if (value.length < 9) return rgb
	const a = Math.round((parseInt(value.slice(7, 9), 16) / 255) * 100) / 100
	return a >= 1 ? rgb : [rgb[0], rgb[1], rgb[2], a]
}

/**
 * The key an action of the editor is on now (`editor.keys`), as it is shown: for words and tooltips that name a key,
 * so that none is said by hand. It follows the keys (`registries`): read in Solid, a key put elsewhere is said
 *
 * @beta
 */
export const keyOf = (client: PanelClient, id: string): string => (client.changes.of('registries'), client.keys.key(id) || 'no key')

/**
 * The textures there are to pick, by their path in `textures/`: the game's, the shared ones (while developing) and the
 * map's own. Read in Solid, it follows the map's files
 *
 * @beta
 */
export function useTextures(props: { client: PanelClient }): () => string[] {
	const client = follow(props.client, 'assets', 'map')
	const [files, setFiles] = createSignal<string[]>([])
	onMount(() => {
		if (!props.client.project.has()) return
		// the shared textures are only known by what is in their folder
		void props.client.project.listAssets(props.client.assets.folder).then(
			({ own, shared }) =>
				setFiles([...own, ...shared].filter((asset) => asset.kind === 'texture').map((asset) => asset.path.slice('textures/'.length))),
			() => undefined
		)
	})
	return () =>
		[
			...new Set([
				...files(),
				...props.client.assets.manifest.textures,
				...Object.keys(client().pack)
					.filter((path) => path.startsWith('textures/'))
					.map((path) => path.slice('textures/'.length))
			])
		].sort()
}

/**
 * A key a grid of a panel took is the grid's alone: the page does nothing with it and the editor's actions do not hear it
 * (Delete on a file is not Delete on what is selected on the map). The keys it does not take stay the editor's: a marker
 * of `data-own-keys` would take them all, the tools' letters and undo with them, from a tile that keeps the focus after a click
 *
 * @beta
 */
export function ownKey(event: KeyboardEvent): void {
	event.preventDefault()
	event.stopPropagation()
}
