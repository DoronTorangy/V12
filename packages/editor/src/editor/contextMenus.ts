import type { Vec2 } from '@v12-engine/engine'
import type { Named } from './map/types'
import { type BuiltInCollectionId, kindOf, namedKey, thingKindOf } from './map/collections'
import type { EditorMenuItem } from './options'

/*
 * The editor's right-click menu by what is clicked (master plan OC1): a provider of entries for a kind of thing (an
 * `object`, a `doodad`, a `camp`, a `region`, a `point`, a `path`, a `light`, an `effect`, a thing of a game's own
 * kind by its id), for the ground (`ground`, nothing under the pointer) or for all (`*`). The editor's own entries are
 * made through it as a game's are, so a game adds to them, puts its own before them (`order`) or takes one away
 */

/**
 * What a menu's provider is told: what was clicked (nothing for the ground), its kind, and where on the ground
 *
 * @beta
 */
export interface EditorMenuContext {
	/** What was right-clicked, or `null` for the ground */
	target: Named | null
	/** The kind of what was clicked (`object`, `doodad`, a game's own kind's id), or `ground` */
	kind: string
	/** Where on the ground the menu was opened, where it was on the ground */
	ground: Vec2 | null
}

/**
 * Makes lines of the menu for what was clicked: none (nothing, or an empty list) where it has nothing to say of it
 *
 * @beta
 */
export type EditorMenuProvider = (context: EditorMenuContext) => EditorMenuItem[] | undefined | null

/**
 * The kind of a target of the map, as the menu goes by it: the key it is named by, or a game's kind's id
 *
 * @internal
 */
export function kindOfTarget(target: Named | null): string {
	if (!target) return 'ground'
	const kind = kindOf(target)
	return thingKindOf(kind) ?? namedKey(kind as BuiltInCollectionId)
}

/**
 * The right-click menu's providers, by kind (`editor.contextMenus`): `for(kinds, provider, { order })` gives back what takes
 * it away. Providers are asked in `order` (0 for the editor's own, as they came when the same), and each one's lines
 * come under a line of their own
 *
 * @beta
 */
export class ContextMenus {
	private readonly providers: { kinds: readonly string[] | '*'; provider: EditorMenuProvider; order: number; at: number }[] = []
	private added = 0

	/** Lines for a kind, a few kinds, or all (`'*'`), from now on */
	for(kinds: string | readonly string[], provider: EditorMenuProvider, options: { order?: number } = {}): () => void {
		const entry = {
			kinds: kinds === '*' ? ('*' as const) : typeof kinds === 'string' ? [kinds] : kinds,
			provider,
			order: options.order ?? 0,
			at: this.added++
		}
		this.providers.push(entry)
		return () => {
			const index = this.providers.indexOf(entry)
			if (index >= 0) this.providers.splice(index, 1)
		}
	}

	/** The lines of the menu for what was clicked, each provider's after a line */
	itemsFor(context: EditorMenuContext): EditorMenuItem[] {
		const out: EditorMenuItem[] = []
		const asked = this.providers
			.filter((entry) => entry.kinds === '*' || entry.kinds.includes(context.kind))
			.sort((a, b) => a.order - b.order || a.at - b.at)
		for (const { provider } of asked) {
			const lines = provider(context)
			if (!lines?.length) continue
			out.push(...lines.map((line, index) => (index === 0 && out.length ? { ...line, separator: true } : line)))
		}
		return out
	}
}
