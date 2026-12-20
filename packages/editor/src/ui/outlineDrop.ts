import type { CollectionId } from '#editor/editor/map/collections'
import type { Named } from '#editor/editor/map/types'
import { draggedOutlineHas, droppedOutline } from '#editor/editor/outlineDrop'

/**
 * What makes a row of a field that takes a thing of the map a place to drop one from the Hierarchy: spread on the row,
 * it takes a row dragged from the Hierarchy that has a thing of a kind it accepts (outlined while one is over it,
 * `data-dropping`) and hands on the first such thing dropped, and all of them. A drag of anything else is not taken
 *
 * @beta
 */
export function outlineDrop(accepts: readonly CollectionId[], onDrop: (target: Named, all: Named[]) => void) {
	const leave = (event: DragEvent): void => {
		delete (event.currentTarget as HTMLElement).dataset.dropping
	}
	return {
		'data-outline-drop': accepts.join(' '),
		onDragOver: (event: DragEvent) => {
			if (!event.dataTransfer || !draggedOutlineHas([...event.dataTransfer.types], accepts)) return
			event.preventDefault()
			event.dataTransfer.dropEffect = 'copy'
			;(event.currentTarget as HTMLElement).dataset.dropping = ''
		},
		onDragLeave: leave,
		onDrop: (event: DragEvent) => {
			leave(event)
			const dropped = event.dataTransfer ? droppedOutline(event.dataTransfer, accepts) : []
			if (!dropped.length) return
			event.preventDefault()
			event.stopPropagation()
			onDrop(dropped[0], dropped)
		}
	}
}
