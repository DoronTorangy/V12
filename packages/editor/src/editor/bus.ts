import { errorFields } from '@v12-engine/engine'
import { clientLog } from '@v12-engine/client/common'
import type { GameClient } from '@v12-engine/client'
import type { LayerName, Operation, OperationHow, PatchKind, ValueKey } from './history'
import { BUILT_IN_COLLECTIONS } from './map/collections'
import type { EditorSelected } from './inspector'
import type { EditorTool } from './tools/types'

/*
 * The editor's bus (`editor.bus`): events with data, by name, that the editor's parts and a game's panels send
 * one another. The editor's own events are here too, each with what changed, so a panel need not read the whole
 * map again on every change of it (`editor.changes`).
 */

/**
 * A part of the map that an operation changed (`MapChange.parts`): the ground and the game's layers of cells
 * (`layers`); each list of things the history keeps by id (`PatchKind`: every kind of thing on the map by its
 * collection, a kind of the game's own as `kind:spawner`, the players, the cameras, the instances of prefabs); the look
 * of the map (`environment`: the rest of `MapEnvironment`), the fields of the game's own (`fields`: `GameMap.data`) and
 * what the map says about itself besides (`meta`: its name, its day, its bounds, its players' forces…). Which values of
 * the last three changed is `MapChange.values`
 *
 * @beta
 */
export type MapSection = 'layers' | PatchKind | 'environment' | 'fields' | 'meta'

/**
 * Every part there is of every map, in the order the history keeps them: a kind of the game's own is a part as well
 * (`kind:spawner`), on the maps of its game
 *
 * @internal
 */
export const MAP_SECTIONS: readonly MapSection[] = ['layers', ...BUILT_IN_COLLECTIONS, 'players', 'cameras', 'prefabs', 'environment', 'fields', 'meta']

/** The part a value of the map is in: what the map says of itself, its look, its data */
const VALUE_PARTS: Record<string, MapSection> = { map: 'meta', look: 'environment', data: 'fields' }

/**
 * What the editor says of the map having changed (`map.changed`): which parts are different, and the step of the
 * history that made them so
 *
 * @beta
 */
export interface MapChange {
	/** What was done, as the history names it: "Move 3 objects" */
	name: string
	/** How it came about: done, taken back, done again, or a change being made put back as it was */
	how: OperationHow
	/** The parts of the map that are different (`change.parts.has('objects')`) */
	parts: ReadonlySet<MapSection>
	/** The layers that are different, by name, where `layers` is among the parts */
	layers: readonly LayerName[]
	/** The values that are different (`map:bounds`, `look:sky`, `data:towers`), where `meta`, `environment` or `fields` is among the parts */
	values: readonly ValueKey[]
	/** All of the map at once (a resize, a heightmap of another size): every part is different */
	whole: boolean
	/** The step of the history itself: what each thing was and became */
	operation: Operation
}

/**
 * What the editor says of a map file opened or saved: its file in the project, and where this browser keeps it, where it has either
 *
 * @beta
 */
export interface MapFileEvent {
	/** The map's file in the project, where it has one */
	file?: string
	/** Where this browser keeps the map, where it has a place for it */
	id?: string
}

/**
 * What the editor says of a game played here going on (`play.tick`): its tick, and the game
 *
 * @beta
 */
export interface PlayTick {
	/** The tick the game has reached */
	tick: number
	/** The game that is playing */
	game: GameClient
}

/**
 * What the editor says of a panel opened or closed: its id
 *
 * @beta
 */
export interface PanelEvent {
	/** The id of the panel the event is about */
	id: string
}

/**
 * An instance of a prefab put down, or brought up to its prefab (updated, reverted, applied): the instance's id
 * (`editor.prefabs.prefabInstances()`) and the prefab's name
 *
 * @beta
 */
export interface PrefabEvent {
	/** The id of the instance of the prefab that was put down or brought up to it */
	instance: number
	/** The prefab's name */
	prefab: string
}

/**
 * The events of the editor's bus by name, each with what it comes with: the editor's own, and a game's. A game adds
 * its own by declaration merging, so `emit` and `on` know them:
 *
 * ```ts
 * declare module '@v12-engine/editor' {
 * 	interface EditorEvents {
 * 		'td.wave.picked': { wave: number }
 * 	}
 * }
 * ```
 *
 * The editor's own: `selection` (what is selected, as the things themselves), `map.changed` (which parts, from the
 * step of the history that changed them), `tool` (the tool picked), `file.opened` and `file.saved`, `undo` and
 * `redo` (the step), `play.started` and `play.stopped` (the game), `play.tick` (a few times a second, only while
 * something listens), `panel.opened` and `panel.closed` (its id)
 *
 * @beta
 */
export interface EditorEvents {
	/** The selection after it changed */
	selection: EditorSelected
	/** A change was made to the map, with the change's details */
	'map.changed': MapChange
	/** The tool the editor now holds */
	tool: EditorTool
	/** A map file was opened */
	'file.opened': MapFileEvent
	/** A map file was saved */
	'file.saved': MapFileEvent
	/** An operation was undone, with the operation */
	undo: Operation
	/** An operation was redone, with the operation */
	redo: Operation
	/** A test play started, with its game */
	'play.started': GameClient
	/** A test play ended, with its game */
	'play.stopped': GameClient
	/** A tick of the test play was stepped */
	'play.tick': PlayTick
	/** A panel was opened */
	'panel.opened': PanelEvent
	/** A panel was closed */
	'panel.closed': PanelEvent
	/** A prefab was placed in the map */
	'prefab.placed': PrefabEvent
	/** A placed prefab was updated from its file */
	'prefab.updated': PrefabEvent
}

/**
 * The name of an event of the bus: the editor's own, and a game's
 *
 * @beta
 */
export type EditorEventName = keyof EditorEvents & string

/**
 * What `emit` takes after the name: the event's data, or nothing for an event that has none (`void`)
 *
 * @beta
 */
export type EditorEventData<K extends EditorEventName> = EditorEvents[K] extends void ? [] : [data: EditorEvents[K]]

/** Who listens to an event, as the bus has it */
type Listener = (data: unknown) => void

/** Says an exception of a listener, for the Console, and goes on: a panel that fails is not a reason for the rest to */
export function reportListener(name: string, error: unknown, who = 'what listens'): void {
	clientLog.error('editor', `${who} to ${name} failed`, { event: name, error: errorFields(error) })
}

/**
 * The editor's bus (`editor.bus`): `on(name, listener)` hears of an event, `once` of the next one, `emit(name, data)`
 * sends one to whoever listens, in the order they came. A listener that throws is said in the Console and the rest
 * are still told. `listens(name)` says whether anything hears of an event, for what costs to work out, and
 * `whenListened` tells as the first listener of one comes and the last goes, for what is only made while someone
 * listens. What a panel registers through its handle (`panel.on`) goes with the panel
 *
 * @beta
 */
export class EditorBus {
	private readonly listeners = new Map<string, Set<Listener>>()
	private readonly watchers = new Map<string, Set<(listened: boolean) => void>>()

	/** Hears of every event of that name, from now on. Gives back what stops it */
	on<K extends EditorEventName>(name: K, listener: (data: EditorEvents[K]) => void): () => void
	/** `on` for an event name not in `EditorEvents`; listeners hear its data as `unknown` */
	on(name: string, listener: (data: unknown) => void): () => void
	on(name: string, listener: Listener): () => void {
		let set = this.listeners.get(name)
		if (!set) this.listeners.set(name, (set = new Set()))
		set.add(listener)
		if (set.size === 1) this.listenedChanged(name, true)
		return () => this.off(name, listener)
	}

	/** Hears of the next event of that name, once. Gives back what stops it before then */
	once<K extends EditorEventName>(name: K, listener: (data: EditorEvents[K]) => void): () => void
	/** `once` for an event name not in `EditorEvents`; listens one time */
	once(name: string, listener: (data: unknown) => void): () => void
	once(name: string, listener: Listener): () => void {
		const off = this.on(name, (data: unknown) => {
			off()
			listener(data)
		})
		return off
	}

	/** Stops a listener given to `on`: what `on` gives back does the same */
	off(name: string, listener: (data: never) => void): void {
		const set = this.listeners.get(name)
		if (!set?.delete(listener as Listener)) return
		if (set.size === 0) {
			this.listeners.delete(name)
			this.listenedChanged(name, false)
		}
	}

	/** Tells whoever listens to that name, in the order they came. Nothing happens for an event nothing listens to */
	emit<K extends EditorEventName>(name: K, ...data: EditorEventData<K>): void
	/** `emit` for an event name not in `EditorEvents`, with optional data */
	emit(name: string, data?: unknown): void
	emit(name: string, data?: unknown): void {
		const set = this.listeners.get(name)
		if (!set) return
		// (a copy: one that stops itself, or adds another, as it is told)
		for (const listener of [...set]) {
			if (!set.has(listener)) continue
			try {
				listener(data)
			} catch (error) {
				reportListener(name, error)
			}
		}
	}

	/** Whether anything hears of an event: for what would cost to work out for no one */
	listens(name: EditorEventName | (string & {})): boolean {
		return this.listeners.has(name)
	}

	/**
	 * Told as the first listener of an event comes (`true`) and as the last goes (`false`): for what is only worked
	 * out while someone listens (the editor's `play.tick`). Told at once when something listens already. Gives back
	 * what stops it
	 */
	whenListened(name: EditorEventName | (string & {}), watcher: (listened: boolean) => void): () => void {
		let set = this.watchers.get(name)
		if (!set) this.watchers.set(name, (set = new Set()))
		set.add(watcher)
		if (this.listeners.has(name)) watcher(true)
		return () => {
			set.delete(watcher)
			if (set.size === 0) this.watchers.delete(name)
		}
	}

	/** Takes every listener and watcher away: the editor is done with */
	clear(): void {
		this.listeners.clear()
		this.watchers.clear()
	}

	private listenedChanged(name: string, listened: boolean): void {
		const set = this.watchers.get(name)
		if (!set) return
		for (const watcher of [...set]) {
			try {
				watcher(listened)
			} catch (error) {
				reportListener(name, error, 'what waits for a listener')
			}
		}
	}
}

/**
 * The parts of the map an operation changed: the lists and the values the step of the history holds
 *
 * @beta
 */
export function mapChangeOf(operation: Operation, how: OperationHow): MapChange {
	const values = operation.values.map((change) => change.key)
	const parts = new Set<MapSection>(operation.whole ? MAP_SECTIONS : [])
	const layers = [...new Set(operation.layers.map((change) => change.layer))]
	if (layers.length) parts.add('layers')
	for (const kind of Object.keys(operation.items) as PatchKind[]) parts.add(kind)
	for (const key of values) parts.add(VALUE_PARTS[key.slice(0, key.indexOf(':'))])
	return { name: operation.name, how, parts, layers, values, whole: !!operation.whole, operation }
}
