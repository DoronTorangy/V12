import type { MapFieldDef, MapThing, Vec2 } from '@v12-engine/engine'
import type { BindingLike } from '@v12-engine/client'
import type { EditorClient } from './EditorClient'
import type { MapKind } from './map/types'

/*
 * Kinds of thing of a game's own (S33): what a game's editor puts down that the engine's own kinds do not say (a
 * spawner, a waypoint, ground kept clear). A kind is declared (`EditorOptions.kinds`) or added in code
 * (`editor.kinds.add`); its things are kept in the map's data under its name (`GameMap.data[id]`, a list of
 * `MapThing`), which the game's rules read (`world.map.things(id)`). The editor gives each kind what its own have: a
 * tool on the strip with a key, a look on the map, a group of the Hierarchy to hide and lock, the Inspector, the
 * selection (picked, boxed, dragged, turned, lined up), copy and paste, names, and the history.
 */

/**
 * A field of a kind's things (`MapKindDef.fields`): as a game's own field on a map is (`MapFieldDef`), of the thing.
 * What it is set to is kept with the thing (`MapThing.data`), without what is at its default
 *
 * @beta
 */
export type KindFieldDef = Omit<MapFieldDef, 'for'>

/**
 * Something a thing is drawn as, on the ground: a ring around a place, or a line through places (with an arrow at its
 * end, when said), in a colour of its own or the thing's
 *
 * @beta
 */
export type KindShape = { ring: Vec2 & { radius: number }; color?: string } | { line: Vec2[]; arrow?: boolean; color?: string }

/**
 * A kind of thing of a game's own, as its editor has it
 *
 * @beta
 */
export interface MapKindDef extends MapKind {
	/** A line more, for the pointer resting on its tool */
	hint?: string
	/** Its icon, on the strip of tools: by name in the editor's table of icons (`EditorOptions.icons`). A pin when left out */
	icon?: string
	/** The key that picks its tool, by its place on the keyboard: the user's to move (the action `tool.thing.<id>`) */
	key?: BindingLike
	/** The colour it is drawn in, each part 0 to 1. The editor's own for markers when left out */
	color?: [number, number, number]
	/** The game's own fields of one, set in the Inspector and kept with it (`MapThing.data`) */
	fields?: KindFieldDef[]
	/**
	 * How far it reaches on the ground, drawn as a ring around it: so many cells, or the id of the field of its own that
	 * says (a number). No ring when left out
	 */
	reach?: number | string
	/**
	 * What a new one starts with, beyond where it is put: a way it faces, a name, fields. Asked as its tool puts one
	 * down; `null` refuses the place (the editor says nothing: say why with `editor.say`)
	 */
	create?: (at: Vec2, editor: EditorClient) => Partial<Omit<MapThing, 'id' | 'x' | 'z'>> | null
	/**
	 * What one is drawn as on the ground, in the place of the editor's mark (a ring where it is, a tick the way it faces,
	 * and its reach): shapes in the map's own places, which the editor lays over the view
	 */
	draw?: (thing: MapThing, look: { selected: boolean; color: string }) => KindShape[]
}

/**
 * What a thing is called in a list: as its kind says, its own name, or the kind's with its id
 *
 * @internal
 */
export const thingLabel = (kind: MapKindDef, thing: MapThing): string => kind.label?.(thing) ?? thing.name ?? `${kind.name} ${thing.id}`

/**
 * How far a thing reaches on the ground, as its kind says: a number of its own, or of one of its fields. Nothing for a kind without
 *
 * @internal
 */
export function thingReach(kind: MapKindDef, thing: MapThing): number | undefined {
	if (kind.reach === undefined) return undefined
	if (typeof kind.reach === 'number') return kind.reach
	const field = kind.fields?.find((each) => each.id === kind.reach)
	const reach = Number(thing.data?.[kind.reach] ?? field?.default)
	return Number.isFinite(reach) && reach > 0 ? reach : undefined
}

/**
 * The kinds of thing of a game's own an editor has (`editor.kinds`): declared with it, and added and taken away in code
 *
 * @beta
 */
export class EditorKinds {
	private readonly kinds: MapKindDef[] = []

	constructor(private readonly changed: (kind: MapKindDef, there: boolean) => void = () => {}) {}

	/** Every kind there is, in the order they were added */
	list(): readonly MapKindDef[] {
		return this.kinds
	}

	/** The kind of thing of that id, or `undefined` when there is none */
	get(id: string): MapKindDef | undefined {
		return this.kinds.find((kind) => kind.id === id)
	}

	/** Adds a kind: its tool, its group of the Hierarchy and the rest come with it. One of the same id takes its place. Gives back what takes it away */
	add(kind: MapKindDef): () => void {
		const at = this.kinds.findIndex((each) => each.id === kind.id)
		if (at >= 0) this.kinds[at] = kind
		else this.kinds.push(kind)
		this.changed(kind, true)
		return () => {
			if (this.kinds.includes(kind)) this.remove(kind.id)
		}
	}

	/** Takes a kind away from the editor. Its things stay in the map, which keeps what it does not know */
	remove(id: string): void {
		const at = this.kinds.findIndex((each) => each.id === id)
		if (at < 0) return
		const [kind] = this.kinds.splice(at, 1)
		this.changed(kind, false)
	}
}
