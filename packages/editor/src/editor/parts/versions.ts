import { type GameMap, mapText, parseMap } from '@v12-engine/engine'
import { errorFields } from '@v12-engine/engine'
import type { MapVersion } from '@v12-engine/client'
import { clientLog, deleteMapVersion, loadMapVersions, mapVersionText, saveMapVersion } from '@v12-engine/client/common'
import type { EditorClient } from '#editor/editor/EditorClient'
import { mapChanges } from '#editor/editor/mapChanges'

/**
 * What the versions part reaches of the editor: these, and nothing else of it
 *
 * @internal
 */
export type VersionsHost = Pick<
	EditorClient,
	'changes' | 'game' | 'map' | 'mapFiles' | 'mapId' | 'file' | 'mayDiscard' | 'open' | 'pack' | 'playing' | 'runtime' | 'say'
>

/**
 * The versions of the map open (campaign plan EQ15): a snapshot of its file kept in this browser at each save
 * (IndexedDB, gzipped; the last `MAP_VERSIONS`), what changed from one to the map as it is now in the words of
 * `map diff --text` (`mapChanges`), and one taken back as a change to save, over the map open but not over its file.
 * What the Versions panel shows, in code
 *
 * A part of the editor, as it gives it (`editor.versions`)
 *
 * @beta
 */
export class EditorVersions {
	/** The versions as last listed, the newest first, and of which map (`EditorMapFiles.draftKey`) */
	private known: MapVersion[] = []
	private listedFor?: string
	/** Which map's are being read now: asked once */
	private listing?: string

	/** @internal */
	constructor(private readonly host: VersionsHost) {}

	/** Which map the versions are of: its file in the project, or its place in the browser; none for a map kept nowhere yet */
	private get key(): string | undefined {
		return this.host.file || this.host.mapId ? this.host.mapFiles.draftKey : undefined
	}

	/** The versions of the map open as last listed (`list`), the newest first: listed again when another map is open */
	entries(): MapVersion[] {
		if (this.listedFor !== this.key && this.listing !== this.key) void this.list()
		return this.key === undefined || this.listedFor !== this.key ? [] : this.known
	}

	/** The versions kept of the map open, the newest first, read from the browser */
	async list(): Promise<MapVersion[]> {
		const key = this.key
		this.listing = key
		const versions = key === undefined ? [] : await loadMapVersions(this.host.game, key, this.host.runtime.storage)
		this.listing = undefined
		// another map opened while they were read: its own are listed
		if (key !== this.key) return this.list()
		this.known = versions
		this.listedFor = key
		this.host.changes.mark('map')
		return versions
	}

	/**
	 * Keeps the map as it is now as a version of it, as it was just saved (what the editor does at each save): nothing
	 * for a map kept nowhere, or one the same as its newest version. Gives back what was kept
	 */
	async keep(): Promise<MapVersion | undefined> {
		const key = this.key
		if (key === undefined) return undefined
		try {
			const kept = await saveMapVersion(this.host.game, { key, name: this.host.map.name, text: mapText(this.host.map) }, this.host.runtime.storage)
			await this.list()
			return kept
		} catch (error) {
			clientLog.warn('editor', 'a version of the map could not be kept in the browser', { error: errorFields(error) })
			return undefined
		}
	}

	/** A version's map, read from its file as it was saved */
	async read(version: MapVersion): Promise<GameMap> {
		return parseMap(JSON.parse(await mapVersionText(version)))
	}

	/** What changed from a version to the map as it is now, a line each (as `map diff --text` says it): none for the same */
	async diff(version: MapVersion): Promise<string[]> {
		return mapChanges(await this.read(version), this.host.map)
	}

	/**
	 * Takes a version back in the place of the map open, once that may be let go of: the same map, its file and the files
	 * it brings, as a change to save (its file is not written: Ctrl+S does). False when it was not
	 */
	async restore(version: MapVersion): Promise<boolean> {
		if (this.host.playing()) {
			this.host.say('Stop the game played here first')
			return false
		}
		const map = await this.read(version)
		if (!(await this.host.mayDiscard())) return false
		if (!this.host.open(map, this.host.mapId, this.host.file, this.host.pack)) return false
		this.host.mapFiles.changedUnrecorded()
		this.host.say(`The version of ${new Date(version.at).toLocaleString()} is back: save it to keep it`)
		return true
	}

	/** Forgets a version of the map open */
	async remove(version: MapVersion): Promise<void> {
		await deleteMapVersion(this.host.game, version, this.host.runtime.storage)
		await this.list()
	}
}
