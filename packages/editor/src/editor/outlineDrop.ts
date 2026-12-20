import type { Named } from './map/types'
import { kindOf, type CollectionId } from './map/collections'
import { targetFromKey } from './map/editorData'
import { OUTLINE_DRAG } from './outlinerModel'

/*
 * A row of the Hierarchy dragged onto an Inspector field that takes a thing of the map (EDF7, as Unity's drag of an
 * object onto a reference field): the drag carries the things' keys (`OUTLINE_DRAG`) and, beside them, a type for each
 * kind of thing in it (`outlineKindDragType`), which is all a field can read while the row is over it, before the
 * browser lets it read the keys. With no page: what the fields do with a drag (`outlineDrop` of the Inspector's)
 */

/**
 * The type a drag from the Hierarchy says each kind of thing in it under, beside the things' keys: a field reads it
 * while the row is over it, to say whether it takes one (the browser lowercases it)
 *
 * @internal
 */
export const outlineKindDragType = (kind: CollectionId): string => `${OUTLINE_DRAG}-${kind}`.toLowerCase()

/**
 * Whether a drag from the Hierarchy has a thing of one of these kinds, as its types say it
 *
 * @internal
 */
export function draggedOutlineHas(types: readonly string[], accepts: readonly CollectionId[]): boolean {
	return accepts.some((kind) => types.includes(outlineKindDragType(kind)))
}

/**
 * The things dropped from the Hierarchy that are of the kinds a field takes, in the order dragged: nothing for a drop of
 * anything else
 *
 * @internal
 */
export function droppedOutline(transfer: Pick<DataTransfer, 'types' | 'getData'>, accepts: readonly CollectionId[]): Named[] {
	if (!transfer.types.includes(OUTLINE_DRAG)) return []
	try {
		const keys = JSON.parse(transfer.getData(OUTLINE_DRAG) || '[]') as string[]
		return keys.map(targetFromKey).filter((target): target is Named => !!target && accepts.includes(kindOf(target)))
	} catch {
		return []
	}
}
