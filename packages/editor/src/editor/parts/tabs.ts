import type { GameMap } from '@v12-engine/engine'
import type { MapHistory } from '#editor/editor/history'
import type { MapPack } from '@v12-engine/client'
import { done, type EditorResult, refused } from '#editor/editor/result'
import type { EditorClient } from '#editor/editor/EditorClient'
import type { FilesMark } from './files'

/**
 * What the tabs ask of the editor
 *
 * @beta
 */
export type TabsHost = Pick<EditorClient, 'changes' | 'doc' | 'file' | 'map' | 'mapFiles' | 'mapId' | 'pack' | 'playing' | 'prefabEditing' | 'say'>

/** A map pinned as a tab, as it was left when another was opened in its place: to come back to as it was */
interface Kept {
	id: string | undefined
	file: string | undefined
	pack: MapPack
	history: MapHistory
	files: FilesMark
}

/**
 * A map pinned as a tab (`EditorClient.tabs`), as the strip shows it: its name, whether it is the one open, and
 * whether it has changes that are not saved
 *
 * @beta
 */
export interface MapTab {
	/** The map's name shown on the tab */
	name: string
	/** Whether it is the map open now */
	open: boolean
	/** Whether it has changes that are not saved */
	unsaved: boolean
}

/**
 * Several maps open, pinned as tabs: each kept with its history, its file and its files as it was left while another
 * is open, and taken up again as it was (its steps still to undo, its changes still not saved). The open map is pinned
 * (`pin`), a tab opened (`switchTo`), or let go of (`unpin`: the map stays open where it is the one open). Another map
 * opened in a pinned one's place (File › Open) keeps it in its tab.
 *
 * A part of the editor, as it gives it (`editor.tabs`)
 *
 * @beta
 */
export class EditorMapTabs {
	private readonly pinned: { map: GameMap; kept?: Kept }[] = []

	constructor(private readonly host: TabsHost) {}

	/** The maps pinned, in their order */
	get list(): MapTab[] {
		const { host } = this
		return this.pinned.map(({ map, kept }) => {
			const open = map === host.map
			return {
				name: map.name,
				open,
				unsaved: open ? host.mapFiles.dirty : !!kept && (kept.files.unrecorded || kept.history.position !== kept.files.savedAt)
			}
		})
	}

	/** Whether the open map is pinned: another opened in its place loses none of it */
	get keepsOpen(): boolean {
		return this.pinned.some((tab) => tab.map === this.host.map)
	}

	/** Pins the open map as a tab: what another opened in its place leaves it as, and what a click on it opens again */
	pin(): void {
		if (this.pinned.some((tab) => tab.map === this.host.map)) return
		this.pinned.push({ map: this.host.map })
		this.host.changes.mark('files')
	}

	/** Lets go of a tab: the map it keeps is gone with it, where it is not the one open */
	unpin(index: number): void {
		if (!this.pinned[index]) return
		this.pinned.splice(index, 1)
		this.host.changes.mark('files')
	}

	/** Opens a pinned map in the place of the one open, as it was left. Not while a game is played here, nor on a prefab's stage */
	switchTo(index: number): EditorResult {
		const { host } = this
		const tab = this.pinned[index]
		if (!tab) return refused('There is no such tab')
		if (tab.map === host.map) return done()
		if (host.playing()) return refused('Stop the game first: it is played on the map open')
		if (host.prefabEditing) return refused('Go back from the prefab first')
		const kept = tab.kept
		if (!kept) return refused(`${tab.map.name} was not kept`)
		// with the history it had: what was done on it can still be undone
		if (!host.mapFiles.open(tab.map, kept.id, kept.file, kept.pack, kept.history)) return refused(`${tab.map.name} could not be opened`)
		host.mapFiles.restore(kept.files)
		tab.kept = undefined
		host.changes.mark('map', 'files')
		return done()
	}

	/** Before another map is opened in the open one's place: a pinned one is kept as it is, for its tab */
	leaving(): void {
		const { host } = this
		const tab = this.pinned.find((each) => each.map === host.map)
		if (tab) tab.kept = { id: host.mapId, file: host.file, pack: host.pack, history: host.doc.history, files: host.mapFiles.mark() }
	}
}
