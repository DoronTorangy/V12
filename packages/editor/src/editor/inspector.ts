import type { MapCamp, MapDoodad, MapObject, MapPath, MapPoint, MapRegion, MapThing } from '@v12-engine/engine'
import type { Own } from '@v12-engine/client'
import type { EditorClient } from './EditorClient'
import { type BuiltInCollectionId, type ByCollection, byCollectionEntries, type CollectionId, namedKey, thingKindOf } from './map/collections'
import type { MapDecal, MapFx, MapLightSource } from '@v12-engine/client'

/*
 * The Inspector is the game's to add to (S33): sections of its own for what is selected (what a tower costs, how long
 * the road is, what a spawner sends), among the editor's own, in the place of one of them, or with one of them left
 * out. Said as data, declared (`EditorOptions.inspector`) or in code (`editor.inspector.add`), and drawn four ways: by
 * the lines and buttons it declares, by a component, or into an element of its own.
 */

/**
 * What is selected, as the things themselves, by kind (`CollectionId`): copies of them as the map has them now, so
 * that what reads them sees what changed. Every kind of the editor's own is there, empty where none is selected; a
 * kind of the game's own (`MapKindDef`) is there, under `kind:` and its id, only where something of it is
 *
 * @beta
 */
export type EditorSelected = {
	objects: MapObject[]
	camps: MapCamp[]
	regions: MapRegion[]
	points: MapPoint[]
	paths: MapPath[]
	doodads: MapDoodad[]
	/** The map's lights (`MapEnvironment.lights`) */
	lights: MapLightSource[]
	/** The map's effects (`MapEnvironment.fx`) */
	effects: MapFx[]
	/** The map's decals (`MapEnvironment.decals`) */
	decals: MapDecal[]
} & {
	/** The things of a kind of the game's own, by `kind:` and the kind's id: `selected['kind:spawner']` */
	[kind: `kind:${string}`]: MapThing[] | undefined
}

/** What is selected, kind by kind: the editor's own kinds first, then the game's */
const selectedEntries = (selected: EditorSelected): [CollectionId, { id: number }[]][] =>
	byCollectionEntries(selected as ByCollection<{ id: number }[]>)

/**
 * A button of the Inspector's of a game's own (`editor.inspector.addActions`): what it says, what it does with what is
 * selected, its tooltip, and when it is shown
 *
 * @beta
 */
export interface InspectorAction {
	/** The button's text */
	label: string
	/** What the button does with what is selected */
	run: (selected: EditorSelected) => void
	/** The button's tooltip */
	tip?: string
	/** Whether the button is shown for what is selected; always when left out */
	when?: (selected: EditorSelected) => boolean
}

/** The kinds something is selected of, by the name the menus and the Inspector's actions go by @internal */
export function selectedKinds(selected: EditorSelected): Set<string> {
	const kinds = new Set<string>()
	for (const [kind, list] of selectedEntries(selected)) {
		if (!list.length) continue
		// the editor's own by what one is called (`object`), a kind of the game's own by its id
		const of = thingKindOf(kind)
		kinds.add(of ?? namedKey(kind as BuiltInCollectionId))
	}
	return kinds
}

/**
 * How many things are selected, of every kind
 *
 * @beta
 */
export const selectedCount = (selected: EditorSelected): number => selectedEntries(selected).reduce((sum, [, list]) => sum + list.length, 0)

/**
 * A line of a section: what it is of, and what that is
 *
 * @beta
 */
export interface InspectorRow {
	/** What the line is of */
	label: string
	/** The value shown for it */
	value: string
	/** A line more, shown when the pointer rests on it */
	hint?: string
	/** The rows it is laid out beside, by a name they share: the consecutive rows of one group two a line, under its name */
	group?: string
}

/**
 * What a section's component or element is given: the editor, and what is selected. A component reads `selected` as
 * it draws and follows it; an element's `mount` is handed it once, and reads it again (`client.selection.selected()`) when the
 * editor says something changed (`client.onChange`)
 *
 * @beta
 */
export interface InspectorSectionProps {
	/** The editor the section is drawn in */
	client: EditorClient
	/** What is selected in the map now */
	selected: EditorSelected
}

/**
 * A section of the Inspector of a game's own. With the id of one of the editor's own (`INSPECTOR_SECTIONS`) it is drawn
 * in that one's place; otherwise where it says (`before`), or after the game's fields.
 *
 * Drawn the way it says, the first of: an element of its own (`mount`), a component, or the lines (`rows`) and the
 * buttons (`actions`) it declares under its `title`
 *
 * @beta
 */
export interface InspectorSectionDef extends Own<InspectorSectionProps> {
	/** The id of the section: an id of the editor's own (`INSPECTOR_SECTIONS`) draws in its place */
	id: string
	/** Its heading: words, or worked out from what is selected */
	title?: string | ((selected: EditorSelected, client: EditorClient) => string)
	/**
	 * Whether it is shown for what is selected. When left out: whenever something is selected. One that says yes with
	 * nothing selected is shown then too, over the editor's words on how to begin
	 */
	when?: (selected: EditorSelected, client: EditorClient) => boolean
	/** The part of the editor's own it goes before (`INSPECTOR_SECTIONS`), or the section of the game's. After the game's fields when left out */
	before?: string
	/** Lines it says of what is selected, worked out as it is shown: the declared way, with nothing to draw */
	rows?: (selected: EditorSelected, client: EditorClient) => InspectorRow[]
	/** Actions of the editor's or the game's it has a button for each, by name (`editor.keys`): the button says the action's name and its key */
	actions?: string[]
}

/**
 * The parts of the Inspector that are the editor's own, in the order they are drawn, by the name a game leaves one
 * out by (`editor.inspector.remove`), goes before (`before`) or stands in for (a section of that id): what an object
 * is and where (`object`), what it starts as (`starts`), the camps, the regions, points and paths as chips
 * (`markers`), the one of them selected alone (`marker`), the doodads, the things of the game's own kinds (`things`),
 * what is drawn at random (`chances`), saving a
 * prefab, the game's fields (`fields`), selecting every one of a type (`same`), lining up (`arrange`), the buttons
 * (duplicate, copy, delete), and the words on how to begin, with nothing selected (`help`)
 *
 * @beta
 */
export const INSPECTOR_SECTIONS = [
	'object',
	'starts',
	'camps',
	'markers',
	'marker',
	'doodads',
	'things',
	'chances',
	'prefab',
	'fields',
	'same',
	'arrange',
	'buttons',
	'help'
] as const

/**
 * One of the editor's own Inspector sections, by its id
 *
 * @beta
 */
export type InspectorSection = (typeof INSPECTOR_SECTIONS)[number]

/** The part the game's sections go before when they do not say: just after the game's own fields */
export const INSPECTOR_DEFAULT_BEFORE: InspectorSection = 'same'

/**
 * The sections of the Inspector a game added, and the editor's own it left out (`editor.inspector`)
 *
 * @beta
 */
export class EditorInspector {
	private readonly sections: InspectorSectionDef[] = []
	private readonly gone = new Set<string>()

	constructor(private readonly changed: () => void = () => {}) {}

	/** The sections of the game's own, in the order they were added */
	list(): readonly InspectorSectionDef[] {
		return this.sections
	}

	/**
	 * Adds a section: before a part of the editor's or another section (`before`, or the section's own), or after the
	 * game's fields. One with the id of another takes its place, one with the id of a part of the editor's own
	 * (`INSPECTOR_SECTIONS`) is drawn in that part's place. Gives back what takes it out
	 */
	add(section: InspectorSectionDef, options: { before?: string } = {}): () => void {
		const placed = options.before === undefined ? section : { ...section, before: options.before }
		const at = this.sections.findIndex((each) => each.id === section.id)
		if (at >= 0) this.sections[at] = placed
		else this.sections.push(placed)
		// a part of the editor's that was left out is back, as the game's
		this.gone.delete(section.id)
		this.changed()
		return () => {
			if (this.sections.includes(placed)) this.remove(section.id)
		}
	}

	/** Takes a section of the game's out, or leaves out a part of the editor's own (`INSPECTOR_SECTIONS`): `restore` brings that one back */
	remove(id: string): void {
		const at = this.sections.findIndex((each) => each.id === id)
		if (at >= 0) this.sections.splice(at, 1)
		else if ((INSPECTOR_SECTIONS as readonly string[]).includes(id)) this.gone.add(id)
		else return
		this.changed()
	}

	/** Brings back a part of the editor's own that was left out */
	restore(id: string): void {
		if (this.gone.delete(id)) this.changed()
	}

	private readonly actions: { kinds: readonly string[]; actions: readonly (string | InspectorAction)[] }[] = []

	/**
	 * Buttons for what is selected of some kinds (`object`, `doodad`, `camp`, `region`, `point`, `path`, `light`,
	 * `effect`, a game's own kind's id), under the Inspector's own: an action of the editor's or the game's by its name
	 * (`editor.keys`: the button says its name and key), or one of its own (`InspectorAction`). Gives back what takes
	 * them away @beta
	 */
	addActions(kinds: string | readonly string[], actions: readonly (string | InspectorAction)[]): () => void {
		const entry = { kinds: typeof kinds === 'string' ? [kinds] : kinds, actions }
		this.actions.push(entry)
		this.changed()
		return () => {
			const index = this.actions.indexOf(entry)
			if (index < 0) return
			this.actions.splice(index, 1)
			this.changed()
		}
	}

	/** The buttons for what is selected (`addActions`): of every kind something is selected of, each once */
	actionsFor(selected: EditorSelected): (string | InspectorAction)[] {
		const kinds = selectedKinds(selected)
		const out: (string | InspectorAction)[] = []
		for (const entry of this.actions) {
			if (!entry.kinds.some((kind) => kinds.has(kind))) continue
			for (const action of entry.actions) {
				if (typeof action !== 'string' && action.when && !action.when(selected)) continue
				if (!out.includes(action)) out.push(action)
			}
		}
		return out
	}

	/** Whether a part of the editor's own is drawn: not left out, and no section of the game's stands in for it */
	shows(part: string): boolean {
		return !this.gone.has(part) && !this.sections.some((section) => section.id === part)
	}

	/** The section of the game's that stands in for a part of the editor's own, if one does */
	inPlaceOf(part: string): InspectorSectionDef | undefined {
		return this.sections.find((section) => section.id === part)
	}

	/**
	 * The sections of the game's that go before a part of the editor's own, in the order they are drawn: those that say
	 * so, each with those that go before it in turn; and, before the part they go to when they say nothing, the rest
	 */
	before(part: string): InspectorSectionDef[] {
		const parts = new Set<string>(INSPECTOR_SECTIONS)
		const own = this.sections.filter((section) => !parts.has(section.id))
		const ids = new Set(own.map((section) => section.id))
		// where each goes: the part it names, the part the section it names goes to, or where they go when nothing is said
		const target = (section: InspectorSectionDef, seen = new Set<string>()): string => {
			const before = section.before
			if (before === undefined || seen.has(section.id)) return INSPECTOR_DEFAULT_BEFORE
			if (parts.has(before)) return before
			if (!ids.has(before)) return INSPECTOR_DEFAULT_BEFORE
			return target(
				own.find((each) => each.id === before)!,
				seen.add(section.id)
			)
		}
		const here = own.filter((section) => target(section) === part)
		// one that names another section goes just before it
		const ordered: InspectorSectionDef[] = []
		const place = (section: InspectorSectionDef) => {
			if (ordered.includes(section)) return
			for (const other of here) if (other.before === section.id) place(other)
			ordered.push(section)
		}
		for (const section of here) if (section.before === undefined || parts.has(section.before) || !ids.has(section.before)) place(section)
		for (const section of here) place(section)
		return ordered
	}
}
