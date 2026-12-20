import type { Cut } from '#client/client/cinematic'
import type { Own } from '#client/client/own'
import type { CinematicDef, LaneItem, ParamKind } from './def'

/**
 * A lane as a plugin. The cinematic's data (`CinematicDef`) is lanes of items by kind; what a kind means is a
 * `LaneDef`: how its items are read from the file, how it plays (sampled at a time, or run item by item), and how
 * the editor draws it. The client's own lanes (camera, dialog, units, the screen...) are such defs, registered the
 * same way a game registers its own (`GameView.cinematics.lanes`, `kit.lanes.add`), so a game's lane is as much a lane as the
 * camera's: it plays from a def, and the Cinematic panel draws it. A game may put its own in a built-in's place by
 * registering one of the same kind
 *
 * A lane either **samples** or **runs**. A sampled lane is a pure function of the time: asked what its value is at
 * 3.2 seconds, it sets it (the camera's pose between its keys), and asked again at 1.0 it sets that; so scrubbing
 * backwards costs nothing. A run lane starts each of its clips at its moment and ends it when it is over (a line
 * shown, an effect played); seeked into the middle of a clip, it starts it part way (`from`). A run lane that keeps
 * something between clips keeps it in the cut (`cut.lane(kind).state`), which is cleared when the cinematic stops
 */

/**
 * What ends something a lane started, early: a seek, a skip, the cinematic over
 *
 * @beta
 */
export type Stop = () => void

/**
 * What a run lane gives back for a clip it started, where it gives more than what ends it: what code may reach of the
 * clip while it plays (`handle`: a video's element, a sound's `CutSound`), and when what it plays ended by itself
 * (`ended`: a file played to its end). A clip that lasts as long as what it plays (`whole`), or says no `for`, is
 * over then
 *
 * @beta
 */
export interface LaneRun {
	stop: Stop
	handle?: unknown
	ended?: Promise<void>
}

/**
 * An item as the file has it, what every item has checked, the lane's own fields not yet: what a lane's `read` is given
 *
 * @beta
 */
export type RawItem = LaneItem & Record<string, unknown>

/**
 * What kind of thing a field of a lane's item is, for the editor to draw it: the params' kinds, and a few of the
 * lanes' own (seconds, a clip of a model, a speaker of the view, a colour, an effect of the game's, a sound, a music
 * track or a video of the game's files)
 *
 * @beta
 */
export type LaneFieldKind = ParamKind | 'seconds' | 'clip' | 'speaker' | 'color' | 'ease' | 'ref' | 'fx' | 'sound' | 'music' | 'video' | 'steps'

/**
 * A field of a lane's item, as the editor's Inspector draws it (E3): `key` names it on the item (`text`, or a field of
 * a field: `value.hour`), `kind` says how it is drawn. `unit` is a name the cinematic finds a unit by (one placed on the
 * map, one of its refs, a param of its); `ref` is that or a ref made on the spot (`{ query: { type: 'footman' } }`);
 * `ease` a curve by name, drawn; `camera` a shot, a view or a rail, with "Set from view"; `fx` an effect by name, one of the
 * game's or a ready-made one (`PRESET_FX`), or one named as the code will have it; `sound` a sound by its name (`hit`
 * of `sounds/hit_2.mp3`), `music` a track by its name in `sounds/music/`, `video` a video by its path in `videos/`:
 * picked from the game's files, or a file uploaded into them; `steps` a list of the units lane's sequence, each step
 * with the fields `fields` gives
 *
 * @beta
 */
export interface LaneField<Item extends LaneItem = LaneItem> {
	/** The item's field it edits (`text`, or `value.hour` for a field of a field) */
	key: string
	/** How the Inspector draws it (`LaneFieldKind`): number, text, choice, color, unit, ease, sound... */
	kind: LaneFieldKind
	/** The field's name in the Inspector; derived from the key when left out */
	label?: string
	/** A line of help under the field in the Inspector */
	hint?: string
	/**
	 * The fields it is laid out beside in the Inspector, by a name they share (`'Box'`): the consecutive fields of one
	 * group two a line, under its name. Alone when left out
	 */
	group?: string
	/** For `choice`: what it may be */
	options?: readonly string[]
	/** Left out of a new item (the lane's default stands for it) rather than given an empty value */
	optional?: boolean
	/** Whether an item has this field: the camera's keys have a view, its clips a unit to follow. Every item when left out */
	when?(item: Item): boolean
	/** For `fx`: the key of the item its knobs are kept under (`params`), drawn under it by the effect's own (`FxDef.knobs`) */
	knobs?: string
	/** For `color`: kept as `[r, g, b]` (0..1, as the kit's tints are) rather than as CSS words (`#ff8800`) */
	rgb?: boolean
	/** For `steps`: the fields of each step of the list */
	fields?(): readonly LaneField[]
	/** For `number`: the step its arrows and a drag go by, and its bounds */
	step?: number
	/** For `number`: the lowest value the field takes */
	min?: number
	/** For `number`: the highest value the field takes */
	max?: number
}

/**
 * A lane's fields with the groups they are laid out in by the Inspector (`LaneField.group`): each group's keys, which
 * are side by side two a line under its name where they follow one another in the list (`{ Box: ['x', 'y'] }`). A
 * field that says a group of its own keeps it
 *
 * @beta
 */
export function groupFields<Item extends LaneItem>(
	fields: readonly LaneField<Item>[],
	groups: Readonly<Record<string, readonly string[]>>
): LaneField<Item>[] {
	const of = new Map<string, string>()
	for (const [group, keys] of Object.entries(groups)) for (const key of keys) of.set(key, group)
	return fields.map((field) => (field.group || !of.has(field.key) ? field : { ...field, group: of.get(field.key) }))
}

/**
 * What a cinematic may name, as the map and the game have them now: what the editor checks a cinematic's names
 * against (cinematic plan E4), and a lane's own check is handed (`LaneEditor.check`)
 *
 * @beta
 */
export interface CinematicNames {
	/** Units named on the map */
	units: ReadonlySet<string>
	/** The names of the map's regions */
	regions: ReadonlySet<string>
	/** The map's views (its cameras) */
	cameras: ReadonlySet<string>
	/** The names of the map's paths */
	paths: ReadonlySet<string>
	/** The game's cinematics, by id */
	cinematics: ReadonlySet<string>
	/** The speakers of the view (`GameView.cinematics.speakers`) */
	speakers?: ReadonlySet<string>
	/** The game's effects (`GameView.fx.defs`): what an `fx` field may name and be played */
	effects?: ReadonlySet<string>
	/** The sounds of the game's files, by name (the map's, the game's, the shared ones), where they are known */
	sounds?: ReadonlySet<string>
	/** The videos of the game's files, by their path in `videos/` (the map's, the game's, the shared ones), where they are known */
	videos?: ReadonlySet<string>
}

/**
 * Lines in the world a few pixels wide, unlit and never picked, which a lane's or a panel's drawing in the editor's view
 * says once as it is made: points in world units, colours from 0 to 1
 *
 * @beta
 */
export interface WorldLines {
	/** A line from one point to another */
	line(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }, colour?: readonly number[], options?: WorldLineOptions): void
	/** A line through points, closed back to the first where asked */
	path(points: readonly { x: number; y: number; z: number }[], colour?: readonly number[], options?: WorldLineOptions & { closed?: boolean }): void
	/** A ring flat about a point */
	circle(middle: { x: number; y: number; z: number }, radius: number, colour?: readonly number[], options?: WorldLineOptions): void
}

/**
 * How a line of `WorldLines` is drawn: how wide in pixels, how opaque
 *
 * @beta
 */
export interface WorldLineOptions {
	/** How wide, in pixels: 2 when left out */
	width?: number
	/** How opaque, 0 to 1: 1 when left out */
	alpha?: number
}

/**
 * What a lane's `draw` is handed (`LaneEditor.draw`): lines to draw with in the editor's view, which the editor clears
 * and makes again as the item changes, whether the item is selected, the ground's height, and a point of the map by
 * its name (a point, a region's middle, a unit placed and named there)
 *
 * @beta
 */
export interface LaneDrawContext {
	/** What the lane draws with: lines in the world */
	lines: WorldLines
	/** Whether the item is selected in the editor */
	selected: boolean
	/** The ground's height at a point, in cells */
	heightAt(x: number, z: number): number
	/** A point of the map by name (a point, a region's middle, a named unit), or `undefined` for none */
	point(name: string): { x: number; z: number } | undefined
	/** The lane's colour, as CSS has it */
	color: string
}

/**
 * What a lane's own part of the Inspector is given (`LaneEditor.inspector`): the items selected, and a way to set a
 * field (a `LaneField.key`) of every one of them, one step of the history
 *
 * @beta
 */
export interface LaneInspectorProps<Item extends LaneItem = LaneItem> {
	/** The items selected in the editor */
	items: readonly Item[]
	/** Sets the field `key` to `value` on every selected item, as one step of the history */
	set(key: string, value: unknown): void
}

/**
 * A file an item of a lane plays (`LaneEditor.media`): a sound by its name (`hit`), a music track by its name in
 * `sounds/music/`, a video by its path in `videos/`, and how many seconds into it it starts
 *
 * @beta
 */
export interface LaneMedia {
	/** Whether the file is a sound, a music track or a video */
	kind: 'sound' | 'music' | 'video'
	/** The sound's or the track's name, or the video's path in `videos/` */
	name: string
	/** Seconds into the file the item begins at; the start when left out */
	from?: number
}

/**
 * How the editor draws a lane: its colour and icon on the timeline, the fields of its items, what a clip is called
 *
 * @beta
 */
export interface LaneEditor<Item extends LaneItem = LaneItem> {
	/** The lane's colour on the timeline, as CSS has it */
	color: string
	/** An icon of the editor's set (`editor.icons`), or none */
	icon?: string
	/**
	 * What the lane does, in a sentence or two, for someone who has not met it: the Cinematic panel's tooltip of it (by
	 * its name in the list of lanes, and in the menu that adds one)
	 */
	hint?: string
	/** The fields of an item, drawn by the inspector in this order */
	fields?: readonly LaneField<Item>[]
	/** What an item is called on the timeline: its text, its clip's name. The kind when left out */
	label?(item: Item): string
	/**
	 * What an item takes up of its lane, for the editor: two items of one slot are not at one time (two effects, two
	 * shots of the camera, two clips of one unit), and two at once go on two lanes; items of different slots may be (a
	 * shake while a follow lasts, two units). `null` lies over anything: what adds up (the screen's clips, a letterbox
	 * with a flash in it). The keys one slot and the clips another when left out
	 */
	slot?(item: Item): string | null
	/**
	 * The file an item plays, for the editor to draw it on the item's clip in the timeline (a sound's waveform), and to
	 * draw a clip that does not say how long it lasts as long as the file: a sound or a track by its name, `from` seconds
	 * into it. Nothing for an item that plays none
	 */
	media?(item: Item): LaneMedia | undefined
	/** How many rows high the lane is drawn, 1 when left out */
	height?: number
	/** Its items are moments, not stretches (a hook run, a wave called in): a new one is made with no `for` */
	moment?: boolean
	/**
	 * What is wrong with an item beyond the names its fields give (those are checked against the map by their kind):
	 * a sentence or sentences for the Problems panel, nothing when it is right. A wave lane says a wave the game has not
	 */
	check?(item: Item, names: CinematicNames, def: CinematicDef): string | string[] | undefined
	/**
	 * Draws an item in the editor's scene while the Inspector shows the cinematic, as the camera's paths are (E5): where
	 * a wave comes in, where an effect plays. Made again as the cinematic changes; what it puts under `at.root` is taken
	 * away with it
	 */
	draw?(item: Item, at: LaneDrawContext): void
	/**
	 * A part of its own in the Inspector, under the fields, while items of the lane are selected (a preview of a wave):
	 * a component or an element, given the items and a way to change a field of them (`set`, one step of the history)
	 */
	inspector?: Own<LaneInspectorProps<Item>>
}

/**
 * A lane: see the top of this file
 *
 * @beta
 */
export interface LaneDef<Item extends LaneItem = LaneItem> {
	/** Its kind, as a def's lane names it: `camera`, `dialog`, or a game's own (`melee.cheer`) */
	kind: string
	/** What the editor calls it */
	name: string
	/**
	 * Reads an item of the file: checks the lane's own fields and gives the item. What every item has (`at`, `for`,
	 * `ease`, `when`) is checked before it is called. Kept as it is when left out
	 */
	read?(item: RawItem, what: string): Item
	/** Called as the lane begins, or begins again after a seek: for what the lane sets up once (the camera let go of what it followed) */
	start?(cut: Cut, items: readonly Item[]): void
	/** Sampled: sets the lane's value at `t` seconds of the cinematic, pure in `t` */
	sample?(cut: Cut, items: readonly Item[], t: number): void
	/**
	 * The cinematic skipped while the lane's def plays (`end` its length in seconds): what of the lane outlives the
	 * cinematic left as its end would leave it, not as the skip found it. The screen lane's fade, met part way
	 */
	skipped?(cut: Cut, items: readonly Item[], end: number): void
	/**
	 * A key of the lane reached as the time goes on (not one a seek jumped past): for what a key means beyond its
	 * value, like the camera's `shot` hook. Every key reached is heard as `lane:<kind>:key` besides
	 */
	reached?(cut: Cut, key: Item): void
	/**
	 * Run: starts an item, `from` seconds into it when seeked there (0 as a rule). What it returns ends it early: a
	 * `Stop`, or a `LaneRun` with what code may reach of it (`cut.running`) and when it ended by itself
	 */
	run?(cut: Cut, item: Item, from: number): Stop | LaneRun | void
	/**
	 * What a run item does as its time is up, before it is ended: a promise stands the cinematic's clock still until
	 * it settles (`CutClock.hold`), and the item is ended then. A line of dialog that waits to be moved on holds the
	 * picture on it so. Not called for an item ended early (a seek, a skip)
	 */
	ending?(cut: Cut, item: Item): Promise<void> | void
	/**
	 * Seconds an item lasts where `for` leaves it out, so that a seek knows whether it lands inside it: a line's voice,
	 * or its reading time. Nothing for one whose length the lane cannot know (a clip of a model). `cut`, where there is
	 * one playing, knows how long its sounds are (`cut.soundSeconds`)
	 */
	length?(item: Item, cut?: Cut): number | undefined
	/** How the editor draws the lane and edits its items; the lane has no editor support when left out */
	editor?: LaneEditor<Item>
}

/**
 * Makes a lane def: the way to say one, with its item type carried through to its reader and runners
 *
 * @public
 */
export function defineLane<Item extends LaneItem = LaneItem>(def: LaneDef<Item>): LaneDef<Item> {
	return def
}

/**
 * A lane of any item type, as a list of lanes takes one: a game's `defineLane<WaveClip>(...)` among the client's
 * own, with no cast (the item type is the lane's own business)
 *
 * @beta
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyLane = LaneDef<any>

/**
 * The lanes known, by kind: the client's own and the game's (`kit.lanes`). One of a kind already there takes its
 * place, so a game may replace a built-in
 *
 * @beta
 */
export class LaneRegistry {
	private readonly lanes = new Map<string, LaneDef>()

	constructor(lanes: Iterable<AnyLane> = []) {
		for (const lane of lanes) this.add(lane)
	}

	/** Registers a lane under its kind, replacing one of that kind */
	add(lane: AnyLane): void {
		this.lanes.set(lane.kind, lane as LaneDef)
	}

	/** Returns the lane of a kind, or `undefined` when none is registered */
	get(kind: string): LaneDef | undefined {
		return this.lanes.get(kind)
	}

	/** Whether a lane of that kind is registered */
	has(kind: string): boolean {
		return this.lanes.has(kind)
	}

	/** Every lane, in the order they were added: how the editor lists them */
	list(): LaneDef[] {
		return [...this.lanes.values()]
	}

	/** Returns the kinds of every registered lane, in the order they were added */
	kinds(): string[] {
		return [...this.lanes.keys()]
	}
}
