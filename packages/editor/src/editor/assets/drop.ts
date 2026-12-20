import type { AssetKind } from '@v12-engine/client'
import { kindOfPath } from './index'
import { ASSET_DRAG_TYPE } from './panel'

/*
 * A file of the Assets panel dragged onto a field that takes one (a model, a texture, a sound): the drag carries its
 * path (`ASSET_DRAG_TYPE`) and, beside it, its kind (`assetKindDragType`), which is all a field can read while the file
 * is over it; the path is read as it is dropped. With no page: what the fields' rows do with a drag (`assetDrop`)
 */

/**
 * The type a dragged file says its kind under, beside its path: a field reads it while the file is over it, before the
 * browser lets it read the path, to say whether it takes it
 *
 * @beta
 */
export const assetKindDragType = (kind: AssetKind): string => `${ASSET_DRAG_TYPE}-${kind}`

/**
 * The kind of the file of the Assets panel being dragged, as the drag's types say it: nothing for what is no such file
 *
 * @internal
 */
export function draggedAssetKind(types: readonly string[]): AssetKind | undefined {
	const prefix = `${ASSET_DRAG_TYPE}-`
	const type = types.find((each) => each.startsWith(prefix))
	return type ? (type.slice(prefix.length) as AssetKind) : undefined
}

/**
 * The file dropped on a field that takes the kinds `accepts` says: its path in its place (`models/trees/oak.glb`) and
 * its kind, or nothing where what was dropped is no file of the Assets panel or not of a kind the field takes
 *
 * @internal
 */
export function droppedAsset(
	transfer: Pick<DataTransfer, 'types' | 'getData'>,
	accepts: readonly AssetKind[]
): { path: string; kind: AssetKind } | undefined {
	if (!transfer.types.includes(ASSET_DRAG_TYPE)) return undefined
	const path = transfer.getData(ASSET_DRAG_TYPE)
	const kind = path ? kindOfPath(path) : undefined
	return kind && accepts.includes(kind) ? { path, kind } : undefined
}

/**
 * What a field keeps of a file's path, by what it takes: a model by its path in `models/`, a texture in `textures/`, an
 * icon in `icons/`, a picture in `images/`, a sound by its name (`hit` of `sounds/hit_2.mp3`: every take of it), a
 * track by its name in `sounds/music/`
 *
 * @internal
 */
export function assetFieldValue(path: string): string {
	const kind = kindOfPath(path)
	if (kind === 'sound') return path.slice('sounds/'.length, -'.mp3'.length).replace(/_\d+$/, '')
	if (kind === 'music') return path.slice('sounds/music/'.length, -'.mp3'.length)
	const slash = path.indexOf('/')
	return slash < 0 ? path : path.slice(slash + 1)
}
