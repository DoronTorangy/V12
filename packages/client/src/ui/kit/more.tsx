import { Collapsible as ArkCollapsible } from '@ark-ui/solid/collapsible'
import { createListCollection, createTreeCollection } from '@ark-ui/solid/collection'
import { ColorPicker as ArkColor, parseColor } from '@ark-ui/solid/color-picker'
import { Combobox as ArkCombobox } from '@ark-ui/solid/combobox'
import { Splitter as ArkSplitter } from '@ark-ui/solid/splitter'
import { Tour as ArkTour, useTour, type UseTourProps, type UseTourReturn } from '@ark-ui/solid/tour'
import { TreeView as ArkTree } from '@ark-ui/solid/tree-view'
import { For, type JSX, Show } from 'solid-js'
import { styled } from './ark'
import * as look from './classes'

/*
 * More of Ark's, with the kit's look, as parts to put together: what folds, a field that finds as it is typed in, a
 * colour picker, a tree, panes that share their room, and a tour of what is on the screen. Each is a set of Ark's
 * parts (see Ark's guide for how they go together), the ones that are seen dressed in the theme; what they pick from
 * is made with `createListCollection` and `createTreeCollection`, given here too. Each names the parts it has, not all
 * of Ark's (design review U8): what the kit promises is what is here, and a part it has not is `@ark-ui/solid`'s own.
 */

/**
 * What folds away under what is pressed: `Collapsible.Root`, `Collapsible.Trigger`, `Collapsible.Content`, `Collapsible.Indicator`
 *
 * @beta
 */
export const Collapsible = {
	Root: ArkCollapsible.Root,
	Trigger: styled(
		ArkCollapsible.Trigger,
		'flex w-full items-center gap-1.5 py-1 text-start text-[13px] text-foreground outline-none hover:text-accent focus-visible:text-accent'
	),
	Indicator: styled(ArkCollapsible.Indicator, 'text-[9px] text-muted-foreground transition-transform data-[state=open]:rotate-90'),
	Content: styled(ArkCollapsible.Content, 'overflow-hidden')
}

/**
 * A field that finds in a list as it is typed in: `Combobox.Root` (with a `collection`), `Combobox.Control`,
 * `Combobox.Input`, `Combobox.Trigger`, `Combobox.Positioner`, `Combobox.Content`, `Combobox.Item`, `Combobox.Empty`
 *
 * @beta
 */
export const Combobox = {
	Root: ArkCombobox.Root,
	Positioner: ArkCombobox.Positioner,
	ItemText: ArkCombobox.ItemText,
	ItemGroup: ArkCombobox.ItemGroup,
	Control: styled(ArkCombobox.Control, 'relative flex'),
	Input: styled(ArkCombobox.Input, () => look.field({ class: 'pe-7' })),
	Trigger: styled(
		ArkCombobox.Trigger,
		'absolute inset-y-0 end-0 grid w-7 place-content-center text-[10px] text-muted-foreground hover:text-foreground'
	),
	Content: styled(ArkCombobox.Content, () => look.floating({ kind: 'menu', class: 'max-h-72 overflow-auto outline-none' })),
	Item: styled(ArkCombobox.Item, look.option),
	ItemGroupLabel: styled(ArkCombobox.ItemGroupLabel, 'px-3 py-1 text-[12px] text-muted-foreground'),
	Empty: styled(ArkCombobox.Empty, 'px-3 py-1.5 text-[13px] text-muted-foreground'),
	createListCollection
}

/**
 * A colour, picked: `ColorPicker.Root`, `ColorPicker.Control`, `ColorPicker.ChannelInput`, `ColorPicker.Trigger`,
 * `ColorPicker.Positioner`, `ColorPicker.Content`, `ColorPicker.Area`, `ColorPicker.ChannelSlider`,
 * `ColorPicker.SwatchTrigger`... and `parseColor` for its value
 *
 * @beta
 */
export const ColorPicker = {
	Root: ArkColor.Root,
	Positioner: ArkColor.Positioner,
	HiddenInput: ArkColor.HiddenInput,
	Control: styled(ArkColor.Control, 'flex items-center gap-2'),
	ChannelInput: styled(ArkColor.ChannelInput, () => look.field({ size: 'sm', class: 'tabular-nums' })),
	Trigger: styled(ArkColor.Trigger, 'relative size-7 flex-none overflow-hidden rounded-panel border border-border outline-none hover:border-accent'),
	ValueSwatch: styled(ArkColor.ValueSwatch, 'size-full'),
	TransparencyGrid: styled(ArkColor.TransparencyGrid, 'rounded-[inherit]'),
	Content: styled(ArkColor.Content, () => look.floating({ kind: 'popover', class: 'grid w-60 gap-3 outline-none' })),
	Area: styled(ArkColor.Area, 'h-32 overflow-hidden rounded-panel border border-shade'),
	AreaBackground: styled(ArkColor.AreaBackground, 'size-full'),
	AreaThumb: styled(ArkColor.AreaThumb, 'size-3 rounded-full border-2 border-white shadow-[0_0_0_1px_#0008] outline-none'),
	ChannelSlider: styled(ArkColor.ChannelSlider, 'relative'),
	ChannelSliderTrack: styled(ArkColor.ChannelSliderTrack, 'h-3 rounded-full border border-shade'),
	ChannelSliderThumb: styled(
		ArkColor.ChannelSliderThumb,
		'top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_#0008] outline-none'
	),
	SwatchGroup: styled(ArkColor.SwatchGroup, 'flex flex-wrap gap-1.5'),
	SwatchTrigger: styled(ArkColor.SwatchTrigger, 'rounded-[3px] outline-none hover:shadow-[0_0_0_1px_var(--vg-accent)]'),
	Swatch: styled(ArkColor.Swatch, 'size-5 rounded-[3px] border border-shade'),
	parseColor
}

/**
 * A tree: `TreeView.Root` (with a `collection`, of `createTreeCollection`), `TreeView.Tree`, and `TreeView.Node` for
 * each of its nodes, which shows it and what is under it; or Ark's own parts, for a node drawn otherwise
 * (`TreeView.NodeProvider`, `TreeView.Branch`, `TreeView.BranchControl`, `TreeView.Item`...)
 *
 * @beta
 */
export const TreeView = {
	Root: ArkTree.Root,
	NodeProvider: ArkTree.NodeProvider,
	Branch: ArkTree.Branch,
	BranchText: ArkTree.BranchText,
	BranchContent: ArkTree.BranchContent,
	ItemText: ArkTree.ItemText,
	Tree: styled(ArkTree.Tree, 'grid gap-px outline-none'),
	BranchControl: styled(ArkTree.BranchControl, look.treeNode),
	BranchIndicator: styled(
		ArkTree.BranchIndicator,
		'w-3 text-center text-[9px] text-muted-foreground transition-transform data-[state=open]:rotate-90'
	),
	Item: styled(ArkTree.Item, look.treeNode),
	Node: TreeNode,
	createTreeCollection
}

/** A node of a tree as the kit shows one: its name, with what is under it folded under it */
function TreeNode<T extends { children?: T[] }>(props: {
	node: T
	/** Where it is in the tree: its place among its parent's, after its parent's own */
	indexPath: number[]
	/** What to show of it: a name, an icon and a name */
	label: (node: T) => JSX.Element
}) {
	return (
		<ArkTree.NodeProvider node={props.node} indexPath={props.indexPath}>
			<Show
				when={props.node.children}
				fallback={
					<TreeView.Item>
						<span class='w-3' />
						<ArkTree.ItemText>{props.label(props.node)}</ArkTree.ItemText>
					</TreeView.Item>
				}
			>
				{(children) => (
					<ArkTree.Branch>
						<TreeView.BranchControl>
							<TreeView.BranchIndicator>▸</TreeView.BranchIndicator>
							<ArkTree.BranchText>{props.label(props.node)}</ArkTree.BranchText>
						</TreeView.BranchControl>
						<ArkTree.BranchContent>
							<For each={children()}>{(child, index) => <TreeNode node={child} indexPath={[...props.indexPath, index()]} label={props.label} />}</For>
						</ArkTree.BranchContent>
					</ArkTree.Branch>
				)}
			</Show>
		</ArkTree.NodeProvider>
	)
}

/**
 * Panes that share their room, with a bar between two to drag: `Splitter.Root`, `Splitter.Panel`, `Splitter.ResizeTrigger`
 *
 * @beta
 */
export const Splitter = {
	Root: styled(ArkSplitter.Root, 'flex data-[orientation=vertical]:flex-col'),
	Panel: styled(ArkSplitter.Panel, 'min-h-0 min-w-0 overflow-auto'),
	ResizeTrigger: styled(ArkSplitter.ResizeTrigger, look.splitBar)
}

/**
 * A tour of what is on the screen, a step at a time (`useTour` makes one, of its steps): `Tour.Root`, `Tour.Backdrop`,
 * `Tour.Spotlight`, `Tour.Positioner`, `Tour.Content`, `Tour.Title`, `Tour.Description`, `Tour.Actions`,
 * `Tour.ActionTrigger`, `Tour.CloseTrigger`, `Tour.ProgressText`
 *
 * @beta
 */
export const Tour = {
	Root: ArkTour.Root,
	Actions: ArkTour.Actions,
	// Ark puts the tour's layers over each other itself, from one number it is given in a variable
	Backdrop: styled(ArkTour.Backdrop, 'bg-[color-mix(in_srgb,var(--vg-shade)_55%,transparent)] [--tour-z-index:900]'),
	Spotlight: styled(ArkTour.Spotlight, 'rounded-panel shadow-[0_0_0_2px_var(--vg-accent)] [--tour-z-index:900]'),
	Positioner: styled(ArkTour.Positioner, '[--tour-z-index:900]'),
	Content: styled(ArkTour.Content, () => look.floating({ kind: 'popover', class: 'grid max-w-80 gap-2 outline-none' })),
	Title: styled(ArkTour.Title, () => look.text({ kind: 'heading' })),
	Description: styled(ArkTour.Description, () => look.text({ kind: 'body', class: 'text-[14px]' })),
	ProgressText: styled(ArkTour.ProgressText, () => look.text({ kind: 'note' })),
	Control: styled(ArkTour.Control, 'flex items-center justify-end gap-2'),
	ActionTrigger: styled(ArkTour.ActionTrigger, () => look.button({ size: 'sm' })),
	CloseTrigger: styled(ArkTour.CloseTrigger, 'absolute top-1.5 end-2 text-[12px] text-muted-foreground hover:text-foreground'),
	/** Makes a tour, of its steps: what `Tour.Root` is given */
	useTour: useTour as (props?: UseTourProps | (() => UseTourProps)) => UseTourReturn
}
