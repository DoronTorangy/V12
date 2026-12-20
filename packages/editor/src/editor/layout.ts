import { type Check, Invalid, isObject, object, oneOf, optional, text } from '@v12-engine/engine'
import { type KeptRecord, keptRecord, listOf, orElse, parseKept, recordOf } from './kept'
/*
 * The editor's layout, as it is kept (S22): where the dock has its panels (`dockview-core`'s own record), and what the
 * editor adds to that: which rail each panel is on, whether it opens docked into the layout or over the scene, and how
 * big the panels that open over the scene are. Plain data, read and written with no page.
 */

/**
 * A rail of the editor: where a panel's icon is, and the side its panel opens on
 *
 * @beta
 */
export type DockSide = 'left' | 'right' | 'bottom'

export const DOCK_SIDES: readonly DockSide[] = ['left', 'right', 'bottom']

/**
 * How a panel opens: docked into the layout, taking its room from the scene, or over the scene, until one goes back to it
 *
 * @beta
 */
export type DockMode = 'docked' | 'over'

/**
 * A layout as it is kept: for the next time, or under a name
 *
 * @beta
 */
export interface KeptLayout {
	/** The dock's own record: its panels, where each is, how big, which float */
	dock: unknown
	/** The panels whose rail is not the one they come with, by id */
	sides: Record<string, DockSide>
	/** The panels that open another way than they come with, by id */
	modes: Record<string, DockMode>
	/** How big what opens over the scene is, by side: pixels wide, or high for the bottom */
	sizes: Partial<Record<DockSide, number>>
	/** The panels' icons in the order they were dragged into on their rails, by id: as they come where left out */
	order?: string[]
}

/**
 * A layout said in a few words, which the editor puts together: the panels docked open, each on its own rail, around
 * the scene. What the editor's own layouts are, and what a game gives as the layout its editor starts with
 * (`EditorOptions.layout`)
 *
 * @beta
 */
export interface EditorLayoutPreset {
	/** The preset's id, which `EditorOptions.layout` and the layouts menu name it by */
	id: string
	/** What the Window menu calls it */
	name: string
	/** The panels docked open, by id, in the order they are opened */
	docked: string[]
}

/**
 * The editor's own layouts: the scene alone, one for shaping the ground, one for putting things down
 *
 * @internal
 */
export const LAYOUT_PRESETS: readonly EditorLayoutPreset[] = [
	{ id: 'scene', name: 'Scene first', docked: [] },
	{ id: 'terrain', name: 'Terrain', docked: ['terrain', 'look'] },
	{ id: 'objects', name: 'Objects', docked: ['hierarchy', 'inspector', 'content'] }
]

const isSide = (name: string): name is DockSide => (DOCK_SIDES as readonly string[]).includes(name)
const fail = (path: string): never => {
	throw new Invalid(`${path} is not one a layout has`)
}

/** A layout's shape: a dock's record, and of the rest what is a rail, a way of opening, a size or a panel's id */
const LAYOUT: Check<KeptLayout> = object({
	dock: (value, path) => (isObject(value) ? value : fail(path)),
	sides: orElse(recordOf(oneOf(...DOCK_SIDES)), {}),
	modes: orElse(recordOf(oneOf('docked', 'over')), {}),
	sizes: orElse(
		recordOf((value, path) => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fail(path)), isSide),
		{}
	),
	order: optional(orElse(listOf(text), []))
})

/** Reads a layout that was kept. Undefined for nothing kept, or what cannot be read: the editor starts from its own then */
export const parseLayout = (text: string | null | undefined): KeptLayout | undefined =>
	parseKept<KeptLayout | undefined>(text, LAYOUT, () => undefined, 'a layout')

/** The layouts kept under names, as they are read: those that cannot be read are left out */
export const parseLayouts = (text: string | null | undefined): Record<string, KeptLayout> =>
	parseKept(text, recordOf(LAYOUT), () => ({}), 'the layouts kept under names')

/** The layout kept for the next time, under its name (`editor-layout:<id>`) @internal */
export const keptLayout = (name: string): KeptRecord<KeptLayout | undefined> =>
	keptRecord<KeptLayout | undefined>(name, LAYOUT, () => undefined, 'a layout')

/** The layouts kept under names (`editor-layouts:<id>`) @internal */
export const keptLayouts = (name: string): KeptRecord<Record<string, KeptLayout>> =>
	keptRecord(name, recordOf(LAYOUT), () => ({}), 'the layouts kept under names')

/**
 * The layouts a game or an extension adds to the editor's (`editor.layouts`): in Window › Layouts after the editor's
 * own, used by id (`editor.dock.layouts.use(id)`, `EditorOptions.layout`)
 *
 * @beta
 */
export class EditorLayouts {
	private readonly presets: EditorLayoutPreset[] = []

	constructor(private readonly changed: () => void = () => {}) {}

	/** Adds a layout, or one in the place of the layout of its id. Gives back what takes it away */
	add(preset: EditorLayoutPreset): () => void {
		const at = this.presets.findIndex((each) => each.id === preset.id)
		if (at >= 0) this.presets[at] = preset
		else this.presets.push(preset)
		this.changed()
		return () => {
			if (this.presets.includes(preset)) this.remove(preset.id)
		}
	}
	/** Takes the preset of that id away; does nothing for an id not there */
	remove(id: string): void {
		const at = this.presets.findIndex((each) => each.id === id)
		if (at < 0) return
		this.presets.splice(at, 1)
		this.changed()
	}
	/** The preset of that id, or `undefined` when there is none */
	get(id: string): EditorLayoutPreset | undefined {
		return this.presets.find((each) => each.id === id)
	}
	/** Every preset there is, in the order they were added */
	list(): readonly EditorLayoutPreset[] {
		return this.presets
	}
}
