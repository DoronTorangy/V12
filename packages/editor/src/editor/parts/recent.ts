import { number, object, optional, text } from '@v12-engine/engine'
import { loadMap } from '@v12-engine/client/common'
import type { MapFileEvent } from '#editor/editor/bus'
import type { EditorClient } from '#editor/editor/EditorClient'
import { keptRecord, listOf, recordOf } from '#editor/editor/kept'

/**
 * A map opened last (File › Open Recent): its file in the project, or where this browser keeps it, with its name as it
 * was then
 *
 * @beta
 */
export interface RecentMap {
	/** The map's name as it was when last opened */
	name: string
	/** The map's file in the project, where it has one */
	file?: string
	/** Where this browser keeps the map, where it has a place for it */
	id?: string
	/** Milliseconds since 1970, as it was last opened or saved */
	at: number
}

/** How many maps of a game are kept in the list */
export const RECENT_MOST = 10

/** The maps opened last, by game: kept in this browser for every map, as the settings are */
const RECENT_MAPS = keptRecord<Record<string, RecentMap[]> | undefined>(
	'editor-recent-maps',
	recordOf(listOf(object({ name: text, file: optional(text), id: optional(text), at: number }), RECENT_MOST)),
	() => undefined,
	'the maps opened last'
)

/** Whether two are the same map: the same file of the project, else the same place in the browser */
const same = (a: Pick<RecentMap, 'file' | 'id'>, b: Pick<RecentMap, 'file' | 'id'>) => (a.file ? a.file === b.file : !!a.id && a.id === b.id)

/**
 * What the list of the maps opened last reaches of the editor: these, and nothing else of it
 *
 * @beta
 */
export type RecentHost = Pick<EditorClient, 'changes' | 'file' | 'game' | 'map' | 'mapId' | 'mayDiscard' | 'open' | 'project' | 'runtime' | 'say'>

/**
 * The maps opened last, for this game (File › Open Recent, the search): each map opened or saved with a file in the
 * project or a place in the browser goes first, the list kept in this browser across sessions, the newest first,
 * `RECENT_MOST` of them. One opens as File › Open opens it, asked first whether what is not saved may go.
 *
 * A part of the editor, as it gives it (`editor.recent`)
 *
 * @beta
 */
export class EditorRecentMaps {
	constructor(private readonly host: RecentHost) {}

	/** The maps opened last, the newest first: the one open among them */
	list(): RecentMap[] {
		return RECENT_MAPS.read(this.host.runtime.storage)?.[this.host.game] ?? []
	}

	/** A map opened or saved (`file.opened`, `file.saved`): first in the list. One of neither a file nor a place is not one to open again */
	note(event: MapFileEvent, name = this.host.map.name): void {
		if (!event.file && !event.id) return
		const entry: RecentMap = { name, at: Date.now(), ...(event.file && { file: event.file }), ...(event.id && { id: event.id }) }
		const all = RECENT_MAPS.read(this.host.runtime.storage) ?? {}
		const kept = (all[this.host.game] ?? []).filter((other) => !same(other, entry) && !same(entry, other))
		RECENT_MAPS.write({ ...all, [this.host.game]: [entry, ...kept].slice(0, RECENT_MOST) }, this.host.runtime.storage)
		this.host.changes.mark('files')
	}

	/** Forgets the list, for this game */
	clear(): void {
		const { [this.host.game]: _, ...rest } = RECENT_MAPS.read(this.host.runtime.storage) ?? {}
		RECENT_MAPS.write(Object.keys(rest).length ? rest : undefined, this.host.runtime.storage)
		this.host.changes.mark('files')
	}

	/** Whether a map of the list is the one open */
	isOpen(entry: RecentMap): boolean {
		return same(entry, { file: this.host.file, id: this.host.mapId })
	}

	/** The map opened before the one open: the first of the list that is not it */
	previous(): RecentMap | undefined {
		return this.list().find((entry) => !this.isOpen(entry))
	}

	/**
	 * Opens a map of the list, as File › Open does: its file in the project (while there is one), else where the browser
	 * keeps it. One that is no longer there is said, and left out of the list. False when it was not opened
	 */
	async open(entry: RecentMap): Promise<boolean> {
		const { host } = this
		// (a project's file, or the browser's map with the file it was kept with, as the list of maps opens either)
		const file = entry.file && host.project.has() ? entry.file : undefined
		try {
			const map = file ? await host.project.loadMap(host.game, file) : entry.id ? await loadMap(entry.id, host.runtime.storage) : null
			if (!map) {
				this.forget(entry)
				host.say(`${entry.name} is no longer there: left out of the maps opened last`)
				return false
			}
			if (!(await host.mayDiscard())) return false
			return file ? host.open(map, undefined, file) : host.open(map, entry.id)
		} catch (error) {
			host.say(error instanceof Error ? error.message : String(error))
			return false
		}
	}

	/** Opens the map opened before the one open (`previous`). False when there is none, or it was not opened */
	async openPrevious(): Promise<boolean> {
		const entry = this.previous()
		if (!entry) {
			this.host.say('No map was opened before this one')
			return false
		}
		return this.open(entry)
	}

	/** Takes a map out of the list */
	private forget(entry: RecentMap): void {
		const all = RECENT_MAPS.read(this.host.runtime.storage) ?? {}
		RECENT_MAPS.write({ ...all, [this.host.game]: (all[this.host.game] ?? []).filter((other) => !same(other, entry)) }, this.host.runtime.storage)
		this.host.changes.mark('files')
	}
}

/** How many of the tiles painted with last a game keeps (`EditorRecentTiles`) */
export const RECENT_TILES = 8

/** The tiles painted with last, by game, by their ids: kept in this browser for every map, as the settings are */
const RECENT_TILE_IDS = keptRecord<Record<string, string[]> | undefined>(
	'editor-recent-tiles',
	recordOf(listOf(text, RECENT_TILES)),
	() => undefined,
	'the tiles painted with last'
)

/**
 * What the tiles painted with last reach of the editor: these, and nothing else of it
 *
 * @beta
 */
export type RecentTilesHost = Pick<EditorClient, 'changes' | 'game' | 'map' | 'runtime'>

/**
 * The tiles painted with last, for this game (the Terrain panel's Recent row, a quick pick): the tile of each stroke
 * of the paint or the fill brush goes first, `RECENT_TILES` of them, kept in this browser across sessions and maps by
 * the tile's id (a map lays its tiles in an order of its own). A tile the open map has not is left out of the list it
 * gives, and kept for the maps that have it.
 *
 * A part of the editor, as it gives it (`editor.recentTiles`)
 *
 * @beta
 */
export class EditorRecentTiles {
	constructor(private readonly host: RecentTilesHost) {}

	/** The ids of the tiles painted with last, the latest first, as they are kept */
	ids(): string[] {
		return RECENT_TILE_IDS.read(this.host.runtime.storage)?.[this.host.game] ?? []
	}

	/** The tiles painted with last that the open map has, the latest first: by their index in its paint (`brush.tile`) */
	list(): number[] {
		const { tileset } = this.host.map
		return this.ids()
			.map((id) => tileset.indexOf(id) + 1)
			.filter((index) => index > 0)
	}

	/** A tile painted with, by its index in the map's paint: first in the list. Nothing for no paint (Natural) */
	used(tile: number): void {
		const id = this.host.map.tileset[tile - 1]
		if (!id) return
		const was = this.ids()
		if (was[0] === id) return
		const all = RECENT_TILE_IDS.read(this.host.runtime.storage) ?? {}
		const now = [id, ...was.filter((other) => other !== id)].slice(0, RECENT_TILES)
		RECENT_TILE_IDS.write({ ...all, [this.host.game]: now }, this.host.runtime.storage)
		this.host.changes.mark('tool')
	}

	/** Forgets the list, for this game */
	clear(): void {
		const { [this.host.game]: _, ...rest } = RECENT_TILE_IDS.read(this.host.runtime.storage) ?? {}
		RECENT_TILE_IDS.write(Object.keys(rest).length ? rest : undefined, this.host.runtime.storage)
		this.host.changes.mark('tool')
	}
}
