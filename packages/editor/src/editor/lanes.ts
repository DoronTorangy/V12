import type { AnyLane, LaneDef } from '@v12-engine/client'
import { LaneRegistry } from '@v12-engine/client/common'
import { BUILT_IN_LANES } from '@v12-engine/client/common'
import type { EditorClient } from './EditorClient'

/*
 * The lanes of cinematics the editor knows (cinematic plan E5): the client's own (`BUILT_IN_LANES`), the game's view's
 * (`GameView.cinematics.lanes`, which the game plays too), and those an extension of the editor brings (`defineEditorExtension({
 * lanes })`) or code adds (`editor.lanes.add`). The Cinematic panel draws and edits every one of them the same way:
 * its colour, icon and fields from its `LaneEditor`, its items drawn in the scene (`draw`) and an Inspector part of its
 * own (`inspector`); the Problems panel checks them (`check`). A lane added under a kind there already is in that one's
 * place until it is taken away
 */

/**
 * The lanes the editor knows (`editor.lanes`): `add` one (gives back what takes it away), `registry()` all of them as
 * the panel and the checks read them
 *
 * @beta
 */
export class EditorLanes {
	private readonly added: AnyLane[] = []
	private made?: { version: number; registry: LaneRegistry }
	private version = 0

	constructor(private readonly editor: Pick<EditorClient, 'view' | 'changes'>) {}

	/** Adds a lane (a game's own, or one in a built-in's place by its kind). Gives back what takes it away */
	add(lane: AnyLane): () => void {
		this.added.push(lane)
		this.changed()
		return () => {
			const at = this.added.lastIndexOf(lane)
			if (at < 0) return
			this.added.splice(at, 1)
			this.changed()
		}
	}

	/** Every lane, the later in the place of the earlier of a kind: the client's, the view's, those added */
	registry(): LaneRegistry {
		// (the view's lanes are read each time: a game's view saved while the editor is open brings new ones)
		const view = this.editor.view.cinematics?.lanes ?? []
		const key = this.version * 1000 + view.length
		if (this.made?.version === key) return this.made.registry
		const registry = new LaneRegistry([...BUILT_IN_LANES, ...view, ...this.added])
		this.made = { version: key, registry }
		return registry
	}

	list(): LaneDef[] {
		return this.registry().list()
	}

	get(kind: string): LaneDef | undefined {
		return this.registry().get(kind)
	}

	private changed(): void {
		this.version++
		this.editor.changes.mark('registries')
	}
}
