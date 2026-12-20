import type { AssetKind } from '@v12-engine/client'
import { assetFieldValue, draggedAssetKind, droppedAsset } from '#editor/editor/assets/drop'

/**
 * What makes a row of a field that takes a file a place to drop one from the Assets panel: spread on the row, it takes
 * a file of a kind it accepts (outlined while one is over it, `data-dropping`) and hands on what the field keeps of it
 * (`assetFieldValue`: a model by its path in `models/`, a sound by its name), with the whole path besides. A file of
 * another kind is not taken: the row is no place to drop it
 *
 * @beta
 */
export function assetDrop(accepts: readonly AssetKind[], onValue: (value: string, path: string) => void) {
	const over = (event: DragEvent) => {
		const kind = event.dataTransfer && draggedAssetKind([...event.dataTransfer.types])
		return !!kind && accepts.includes(kind)
	}
	const leave = (event: DragEvent): void => {
		delete (event.currentTarget as HTMLElement).dataset.dropping
	}
	return {
		'data-asset-drop': accepts.join(' '),
		onDragOver: (event: DragEvent) => {
			if (!over(event)) return
			event.preventDefault()
			event.dataTransfer!.dropEffect = 'copy'
			const row = event.currentTarget as HTMLElement
			row.dataset.dropping = ''
		},
		onDragLeave: leave,
		onDrop: (event: DragEvent) => {
			leave(event)
			const dropped = event.dataTransfer && droppedAsset(event.dataTransfer, accepts)
			if (!dropped) return
			// taken here: not by the scene under the panels, nor by the Assets panel as files from outside
			event.preventDefault()
			event.stopPropagation()
			onValue(assetFieldValue(dropped.path), dropped.path)
		}
	}
}
