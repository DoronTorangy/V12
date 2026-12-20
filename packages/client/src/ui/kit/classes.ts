import { variants } from './cn'

/*
 * The kit's looks, as functions that give Tailwind classes: what its components use, and what code that builds the
 * page itself (a game's panel given an element) uses to look the same (`kit.classes`). Every colour is a theme
 * variable (see `packages/client/src/client/theme.ts`), so all of it follows the theme.
 *
 * Tailwind finds classes by reading the source: they are whole words here, never put together from pieces.
 */

/**
 * The classes of motion (UX1), for a screen of a game's own as for the kit's (`Presence`, `Stagger`, `ScreenTransition`),
 * each as long as the theme's `--vg-motion` says: `presence` comes in and goes by Ark's `data-state` (`open`, `closed`),
 * faded from a little below; `slide` the same, sliding; `stagger` has what is in it come in one after another
 * (`--vg-stagger` apart, 45ms when left out); `leaves` slides off as the scene it is in goes
 *
 * @beta
 */
export const motion = { presence: 'vg-presence', slide: 'vg-slide', stagger: 'vg-stagger', leaves: 'vg-leaves' } as const

/**
 * A button: `default` stone, `primary` for the one thing to do, `ghost` with no face, `danger`, and `chosen` for what is picked
 *
 * @beta
 */
export const button = variants({
	base: 'inline-flex items-center justify-center gap-1.5 rounded-panel border font-text leading-none whitespace-nowrap transition-colors select-none disabled:pointer-events-none disabled:opacity-40',
	variants: {
		variant: {
			default: 'border-border bg-panel-deep text-foreground hover:border-accent',
			primary:
				'border-accent-dim bg-[color-mix(in_srgb,var(--vg-accent)_16%,var(--vg-panel-deep))] text-accent hover:border-accent hover:text-foreground',
			ghost: 'border-transparent bg-transparent text-foreground hover:bg-panel-raised',
			danger: 'border-[color-mix(in_srgb,var(--vg-danger)_55%,transparent)] bg-panel-deep text-danger hover:border-danger',
			chosen: 'border-accent bg-panel-deep text-accent shadow-[inset_0_0_0_1px_var(--vg-accent)]'
		},
		size: {
			sm: 'h-7 px-2.5 text-[13px]',
			md: 'h-9 px-3.5 text-[15px]',
			lg: 'h-11 min-w-56 px-6 font-display text-[20px]',
			icon: 'size-9 p-0 text-[16px]',
			'icon-sm': 'size-7 p-0 text-[13px]',
			unsized: ''
		}
	},
	defaults: { variant: 'default', size: 'md' }
})

/**
 * A small plate to press, set in the skin's metal as the HUD has them (`.vg-plate`): the top bar's buttons, the
 * minimap's, the tray's (`Button`'s `variant: 'face'`). `pressed` lit (`aria-pressed`), `size`: sm, md, square, square-sm, or unsized for one laid out by itself
 *
 * @beta
 */
export const faceButton = variants({
	base: 'vg-plate pointer-events-auto inline-flex items-center justify-center gap-1.5 transition-[color,box-shadow] select-none disabled:pointer-events-none disabled:opacity-40',
	variants: {
		pressed: { true: '', false: '' },
		size: {
			sm: 'h-[27px] min-w-[27px] px-2 text-[12px]',
			md: 'h-[30px] min-w-[30px] px-2.5 text-[13px]',
			square: 'size-[30px] p-0',
			'square-sm': 'size-[27px] p-0',
			unsized: ''
		}
	},
	defaults: { pressed: false, size: 'md' }
})

/**
 * A panel of the HUD or a menu: stone with an edge, `raised` lighter, `flat` with no shadow; `selected` with the selection's edge
 *
 * @beta
 */
export const panel = variants({
	base: 'panel text-foreground',
	variants: {
		tone: {
			default: '',
			raised: 'bg-none bg-panel-raised',
			flat: 'bg-none bg-panel-deep shadow-none'
		},
		selected: { true: 'panel-selected', false: '' },
		padding: { none: '', sm: 'p-2', md: 'p-3', lg: 'p-5' }
	},
	defaults: { tone: 'default', padding: 'none' }
})

/**
 * Text fields, numbers and lists to pick from
 *
 * @beta
 */
export const field = variants({
	base: 'rounded-panel border bg-panel-deep px-2 text-foreground outline-none select-text placeholder:text-muted-foreground focus:border-accent disabled:opacity-40',
	variants: {
		size: { sm: 'h-7 text-[13px]', md: 'h-8 text-[14px]' },
		invalid: { true: 'border-danger', false: 'border-border' },
		/** As wide as where it is, or as wide as its own `class` says */
		wide: { true: 'w-full', false: '' }
	},
	defaults: { size: 'md', wide: true, invalid: false }
})

/**
 * Words: a `title` of a page, a `heading` of a section, a `label` of a field, a `note` that explains
 *
 * @beta
 */
export const text = variants({
	base: '',
	variants: {
		kind: {
			title: 'font-display text-[28px] leading-[normal] font-bold text-accent',
			heading: 'font-display text-sm leading-[normal] font-bold tracking-[0.02em] text-accent',
			label: 'text-[13px] text-foreground',
			note: 'text-[12px] text-muted-foreground',
			body: 'text-[15px] text-foreground'
		}
	},
	defaults: { kind: 'body' }
})

/**
 * A key on the keyboard, as a hint: `Q`, `Ctrl`
 *
 * @beta
 */
export const kbd = variants({
	base: 'inline-grid min-w-5 place-content-center rounded-[3px] border bg-panel-deep px-1 font-text text-[11px] leading-4',
	variants: { tone: { default: 'border-border text-muted-foreground', accent: 'border-accent-dim text-accent' } },
	defaults: { tone: 'default' }
})

/**
 * A bar that fills: its track...
 *
 * @beta
 */
export const meterTrack = variants({
	base: 'relative w-full overflow-hidden rounded-panel border border-shade bg-panel-deep',
	variants: { size: { xs: 'h-1', sm: 'h-1.5', md: 'h-3', lg: 'h-4' } },
	defaults: { size: 'md' }
})

/**
 * ...and what fills it, coloured by what it measures
 *
 * @beta
 */
export const meterFill = variants({
	base: 'absolute inset-y-0 start-0 transition-[width] duration-150',
	variants: {
		kind: {
			health: 'bg-health-high',
			'health-mid': 'bg-health-mid',
			'health-low': 'bg-health-low',
			mana: 'bg-mana',
			xp: 'bg-xp',
			progress: 'bg-progress',
			accent: 'bg-accent',
			danger: 'bg-danger'
		}
	},
	defaults: { kind: 'progress' }
})

/**
 * The row of tabs, and each tab
 *
 * @beta
 */
export const tabList = variants({ base: 'flex gap-0.5 border-b border-border', variants: {} })
/**
 * The classes of one tab, by whether it is selected (`selected`, false when left out)
 *
 * @beta
 */
export const tab = variants({
	base: '-mb-px border px-3 py-1.5 text-[13px] transition-colors',
	variants: {
		selected: {
			true: 'rounded-t-panel border-border border-b-panel bg-panel text-accent',
			false: 'border-transparent text-muted-foreground hover:text-foreground'
		}
	},
	defaults: { selected: false }
})

/**
 * What floats over the page: a tooltip, a menu, a popover
 *
 * @beta
 */
export const floating = variants({
	base: 'z-[1000] rounded-panel border border-shade bg-panel-deep text-foreground shadow-[inset_0_0_0_1px_var(--vg-edge),0_8px_24px_color-mix(in_srgb,var(--vg-shade)_70%,transparent)]',
	variants: {
		kind: {
			tooltip: 'pointer-events-none max-w-80 px-2.5 py-1.5 text-[13px] leading-snug',
			menu: 'min-w-44 py-1 text-[14px]',
			popover: 'p-3 text-[14px]'
		}
	},
	defaults: { kind: 'popover' }
})

/**
 * A dialog: what darkens the page behind it, where it is put, and its panel. The backdrop takes every press on it,
 * so that nothing under it does: the HUD's own panels take presses whatever the page says (`pointer-events: auto`),
 * which a modal dialog's turning the page off would otherwise not reach
 *
 * @beta
 */
export const dialogBackdrop = variants({
	base: 'pointer-events-auto fixed inset-0 z-[900] bg-[color-mix(in_srgb,var(--vg-shade)_55%,transparent)] data-[state=open]:animate-scene-in data-[state=closed]:animate-fade-out',
	variants: {}
})
/**
 * The classes of the box a dialog is centred in, fixed over the whole window
 *
 * @beta
 */
export const dialogPositioner = variants({ base: 'fixed inset-0 z-[900] grid place-items-center p-4', variants: {} })
/**
 * A dialog's panel: as wide as a form (`md`), or wide enough for a list with a few columns (`lg`), the screen's width short of that
 *
 * @beta
 */
export const dialogContent = variants({
	// as tall as the window at most: its title and buttons stay, what is between them scrolls (`Dialog`)
	// in a little smaller, out the same way: kept until it is gone (Ark's own presence), none of it at `--vg-motion` 0
	base: 'panel flex max-h-[calc(100dvh-2rem)] w-full flex-col gap-4 p-5 text-foreground outline-none data-[state=open]:animate-pop-in data-[state=closed]:animate-pop-out',
	variants: { size: { md: 'max-w-md', lg: 'max-w-[min(92vw,680px)]', xl: 'max-w-[min(96vw,1100px)]' } },
	defaults: { size: 'md' }
})

/**
 * A line of a menu: lit while the pointer or the keyboard is on it (Ark's `data-highlighted`)
 *
 * @beta
 */
export const menuItem = variants({
	base: 'flex w-full cursor-default items-center gap-2 px-3 py-1.5 text-start outline-none select-none hover:bg-panel-raised focus-visible:bg-panel-raised disabled:pointer-events-none disabled:opacity-40 data-[disabled]:pointer-events-none data-[disabled]:opacity-40 data-[highlighted]:bg-panel-raised',
	variants: { tone: { default: 'text-foreground', danger: 'text-danger' } },
	defaults: { tone: 'default' }
})

/**
 * A switch: its track, lit when on
 *
 * @beta
 */
export const toggleTrack = variants({
	base: 'relative inline-flex h-5 w-9 flex-none items-center rounded-full border transition-colors',
	variants: {
		on: { true: 'border-accent-dim bg-[color-mix(in_srgb,var(--vg-accent)_35%,var(--vg-panel-deep))]', false: 'border-border bg-panel-deep' }
	},
	defaults: { on: false }
})
/**
 * Its knob: light on the lit track, dim on the dark one, with a shadow that keeps it apart from either
 *
 * @beta
 */
export const toggleThumb = variants({
	base: 'absolute top-0.5 size-3.5 rounded-full shadow-[0_1px_2px_var(--vg-shade)] transition-[left,background-color]',
	variants: { on: { true: 'start-[18px] bg-foreground', false: 'start-0.5 bg-muted-foreground' } },
	defaults: { on: false }
})

/**
 * A box to tick: lit when it is, with a line through it when it is neither
 *
 * @beta
 */
export const checkBox = variants({
	base: 'grid size-4 flex-none cursor-pointer place-content-center rounded-[3px] border border-border bg-panel-deep text-[11px] leading-none text-panel-deep transition-colors data-[disabled]:opacity-40 data-[focus-visible]:border-accent data-[state=checked]:border-accent-dim data-[state=checked]:bg-accent data-[state=indeterminate]:border-accent-dim data-[state=indeterminate]:bg-accent',
	variants: {}
})

/**
 * A slider: what it slides in, its track, what is filled of it, and what is dragged
 *
 * @beta
 */
export const sliderControl = variants({
	base: 'relative flex h-4 min-w-0 flex-1 cursor-pointer items-center data-[disabled]:opacity-40',
	variants: {}
})
/**
 * The classes of a slider's track, the rail the thumb slides on
 *
 * @beta
 */
export const sliderTrack = variants({ base: 'h-1.5 w-full overflow-hidden rounded-full border border-shade bg-panel-deep', variants: {} })
/**
 * The classes of the filled part of a slider's track
 *
 * @beta
 */
export const sliderRange = variants({ base: 'h-full bg-accent', variants: {} })
/**
 * The classes of a slider's thumb, the knob that is dragged
 *
 * @beta
 */
export const sliderThumb = variants({
	base: 'size-3.5 rounded-full border border-shade bg-accent outline-none focus-visible:shadow-[0_0_0_2px_var(--vg-accent-dim)]',
	variants: {}
})

/**
 * A number to type: the two small buttons that step it
 *
 * @beta
 */
export const stepper = variants({
	base: 'grid h-1/2 w-5 place-content-center text-[8px] leading-none text-muted-foreground hover:text-foreground disabled:opacity-40',
	variants: {}
})

/**
 * A line of a list to pick from: lit under the pointer or the keyboard, marked when it is the one picked
 *
 * @beta
 */
export const option = variants({
	base: 'flex w-full cursor-default items-center gap-2 px-3 py-1.5 text-start outline-none select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-40 data-[highlighted]:bg-panel-raised data-[state=checked]:text-accent',
	variants: {}
})

/**
 * A line of a tree: indented by how deep it is (Ark's `--depth`), lit under the keyboard, marked when picked
 *
 * @beta
 */
export const treeNode = variants({
	base: 'flex cursor-default items-center gap-1.5 rounded-[3px] py-1 pe-1.5 ps-[calc(var(--depth)*14px-8px)] text-[13px] outline-none select-none hover:bg-panel-raised data-[focus]:bg-panel-raised data-[selected]:text-accent data-[disabled]:opacity-40',
	variants: {}
})

/**
 * The bar between two panes, dragged to share the room between them
 *
 * @beta
 */
export const splitBar = variants({
	base: 'shrink-0 bg-border outline-none transition-colors hover:bg-accent-dim data-[focus]:bg-accent data-[orientation=horizontal]:w-1 data-[orientation=horizontal]:cursor-col-resize data-[orientation=vertical]:h-1 data-[orientation=vertical]:cursor-row-resize',
	variants: {}
})

/**
 * Where a toast is among the others, and how far in or out, with no look: for a toast of a game's own
 *
 * @beta
 */
export const toastMotion = variants({
	base: 'pointer-events-auto translate-x-(--x) translate-y-(--y) scale-(--scale) z-(--z-index) h-(--height) opacity-(--opacity) transition-[translate,scale,opacity] duration-300 will-change-[translate,opacity,scale]',
	variants: {}
})

/**
 * A list that can grow long, with thin scroll bars
 *
 * @beta
 */
export const scrollArea = variants({ base: 'scroll-thin overflow-auto', variants: {} })

/**
 * A message that comes and goes. Where it is among the others, and how far in or out, are Ark's to say, in variables
 * (`--x`, `--y`, `--scale`, `--opacity`, `--height`, `--z-index`): the classes at the end put them to use
 *
 * @beta
 */
export const toast = variants({
	base: 'pointer-events-auto flex min-w-64 max-w-96 items-start gap-2 rounded-panel border border-shade bg-panel-deep px-3 py-2 text-[14px] text-foreground shadow-[inset_0_0_0_1px_var(--vg-edge),0_8px_24px_color-mix(in_srgb,var(--vg-shade)_70%,transparent)] translate-x-(--x) translate-y-(--y) scale-(--scale) z-(--z-index) h-(--height) opacity-(--opacity) transition-[translate,scale,opacity] duration-300 will-change-[translate,opacity,scale]',
	variants: { tone: { default: '', success: 'border-s-4 border-s-success', danger: 'border-s-4 border-s-danger' } },
	defaults: { tone: 'default' }
})

/**
 * The page a game or the editor draws in: what holds its two canvases, the 3D view (`pageView`) and the one for bars
 * and boxes over it (`pageOverlay`)
 *
 * @beta
 */
export const page = variants({ base: 'relative h-full', variants: {} })

/**
 * The classes of the page's 3D view canvas, which fills the page and takes the pointer. Its picture is cropped to the
 * page while the two differ in size (a panel sliding, before the editor follows the new size: `resizeSoon`), not
 * stretched
 *
 * @beta
 */
export const pageView = variants({ base: 'absolute inset-0 block size-full object-cover outline-none touch-none', variants: {} })

/**
 * The classes of the page's overlay canvas, which fills the page and lets the pointer through, cropped as the view is
 *
 * @beta
 */
export const pageOverlay = variants({ base: 'pointer-events-none absolute inset-0 block size-full object-cover', variants: {} })

/**
 * The whole page, for what is shown while a game or the editor loads, or what stopped it
 *
 * @beta
 */
export const loading = variants({
	base: 'absolute inset-0 grid place-content-center text-center font-display text-[22px] leading-[normal] font-medium',
	variants: {}
})

/**
 * The title of a menu screen: the game's name over its buttons
 *
 * @beta
 */
export const menuTitle = 'font-display text-[44px] leading-[normal] font-bold text-accent'

/**
 * A line of a menu screen to press: its name, and what it does under it
 *
 * @beta
 */
export const menuEntry =
	'grid gap-0.5 rounded-panel border border-border bg-panel-deep px-5 py-2.5 text-start text-foreground transition-colors select-none hover:border-accent disabled:pointer-events-none disabled:opacity-40'
