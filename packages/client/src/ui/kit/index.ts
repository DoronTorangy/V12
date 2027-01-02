import * as classes from './classes'

/*
 * The interface's kit: components with the theme's look (`components.tsx`), their looks as classes (`classes.ts`),
 * and what floats over everything (`overlays.ts`). Solid code imports the components; code that builds the page itself
 * (a game's panel, given an element) uses `kit`, which needs no Solid at all.
 */

export * from './components'
export * from './keyText'
export { Dialog, DialogButtons, type DialogProps } from './dialog'
export {
	Checkbox,
	type CheckboxProps,
	ColorField,
	type ColorFieldProps,
	evaluateNumber,
	NUMBER_DRAG_EVENT,
	NumberField,
	type NumberFieldProps,
	SEARCHABLE_PAST,
	SearchSelect,
	type SearchSelectProps,
	type SearchOption,
	Select,
	type SelectProps,
	Slider,
	type SliderProps,
	Tabs,
	type TabsProps,
	Toggle,
	type ToggleProps
} from './fields'
export { styled } from './ark'
export { drawPiece, hasOwn, Mounted, OwnPiece } from './Own'
export { ContextMenu, Menu, MenuAt, MenuButton, MenuItems, type MenuOptions } from './menu'
export { Collapsible, ColorPicker, Combobox, Splitter, Tour, TreeView } from './more'
export { Floating, Popover, type PopoverProps, TipBox, Tooltip, type TooltipProps } from './popover'
export { OverlayRoot } from './OverlayRoot'
export { cn, type ClassValue, variants } from './cn'
// the themes' own (`client/theme.ts`), for a page that dresses its screens before any game is fetched
export { applyTokens, registerTheme, skins, themeNamed } from '#client/client/theme'
export { type TipPlacement, pointAt } from './floating'
export {
	createOverlays,
	type DialogButton,
	type MenuItem,
	type Overlays,
	type ShownTip,
	type TipContent,
	type TipOptions,
	tip,
	tooltip
} from './overlays'
export { type OverlayPlace, OverlayPlaceContext, useOverlayMount, useOverlays } from './place'
export { classes }
export {
	createSearch,
	filterBy,
	fuzzyBy,
	fuzzyRank,
	type MatchRange,
	matchWords,
	mergeRanges,
	rankBy,
	rankWords,
	type Search,
	type SearchHit,
	type SearchKey,
	type SearchMatch,
	type SearchOptions,
	type SearchValue,
	wordsOf
} from './search'
export { Highlight, type HighlightProps } from './highlight'
export { type ItemSearchOptions, type ItemsSource, searchItems, splitTags, type TaggedQuery } from './searchItems'
export { createWindow, type ListWindow } from './window'
export { WindowMore } from './windowMore'
export { ListPanel, type ListPanelProps } from './list'
export { createReorder, moved, type Reorder, type ReorderHandle, reorderLine, type ReorderTarget } from './reorder'

export {
	Timeline,
	TimelineClip,
	TimelineEdge,
	type TimelineInOut,
	type TimelineItem,
	TimelineKeyframe,
	type TimelineLane,
	type TimelineMarker,
	type TimelineProps,
	TimelineRow
} from './timeline'
export {
	createTimelineDrag,
	type TimelineAction,
	timelineActionEdit,
	timelineActions,
	type TimelineDrag,
	type TimelineDragMachine,
	type TimelineDragOptions,
	type TimelineEdit,
	type TimelineEditPhase,
	type TimelineItems,
	type TimelinePointer,
	type TimelinePress,
	type TimelineRowLayout
} from './timelineDrag'

export {
	Presence,
	type PresenceProps,
	ScreenTransition,
	type ScreenTransitionProps,
	movement,
	Stagger,
	type StaggerProps,
	UiSoundContext,
	useUiSound
} from './motion'
export { kit, render } from './plain'
export { TitleCard } from './titleCard'
