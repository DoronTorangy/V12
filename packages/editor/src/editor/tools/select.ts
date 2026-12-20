import type { ScreenRect } from '@v12-engine/client/common'
import type { Vec2 } from '@v12-engine/engine'
import { type CollectionId, countedAll, idOf, kindOf, type MarkerPoses } from '#editor/editor/MapEditor'
import type { SelectionGizmo } from './gizmo'
import { onGrid, snapsNow } from './snapping'
import type { Tool, ToolHost, ToolPointer } from './types'

/** Pixels the pointer moves before a press becomes a box */
const DRAG_THRESHOLD = 5
/** Pixels apart the corners of a lasso are taken, as the pointer draws it */
const LASSO_STEP = 4
/** How far over the ground before a press on something becomes a drag */
const MOVE_THRESHOLD = 0.3
/** How much a key turns what is selected, and by how much of its size a key makes it bigger or smaller */
export const TURN_STEP = Math.PI / 12
export const SCALE_STEP = 0.1

/**
 * How far an arrow moves what is selected (EQ5), in cells: a cell, a quarter with Shift, ten with Alt
 *
 * @internal
 */
export const NUDGE_STEPS = { plain: 1, shift: 0.25, alt: 10 } as const

/**
 * The way an arrow moves what is selected over the ground: along the map's side the view's up, down, left or right is
 * nearest to, as the view is turned (`yaw`, as the camera has it), so far
 *
 * @internal
 */
export function nudgeWay(arrow: 'left' | 'right' | 'up' | 'down', yaw: number, step: number): Vec2 {
	// the view's turn to the nearest quarter: its right is (cos, -sin), its up (sin, cos)
	const quarter = Math.round(yaw / (Math.PI / 2)) * (Math.PI / 2)
	const cos = Math.round(Math.cos(quarter))
	const sin = Math.round(Math.sin(quarter))
	const [right, up] = arrow === 'left' ? [-1, 0] : arrow === 'right' ? [1, 0] : arrow === 'up' ? [0, 1] : [0, -1]
	return { x: (right * cos + up * sin) * step || 0, z: (-right * sin + up * cos) * step || 0 }
}

/** Makes each selected object bigger or smaller by a step from its own size, all as one operation (the editor's keys for it) */
export function resizeSelection(host: ToolHost, step: number): void {
	const { doc } = host
	doc.run(`Resize ${countedAll([[doc.collections.get('objects'), host.selection.ids('objects').size]])}`, () => {
		for (const id of host.selection.ids('objects')) {
			const object = doc.objects.object(id)
			if (object) doc.objects.transform([id], { scale: Math.round((object.scale + step) * 100) / 100 })
		}
	})
	host.changed()
}

interface Drag {
	/** Ground under the pointer when it started */
	from: Vec2
	objects: { id: number; x: number; z: number }[]
	camps: { id: number; x: number; z: number }[]
	/** Regions, points and paths, as they were */
	markers: MarkerPoses
	/**
	 * What stands where the map's symmetry puts the selection again, moved mirrored with it ("move the mirrors too"):
	 * each as it was, and the index of the symmetry's map it is at
	 */
	mirrors: { kind: CollectionId; item: { id: number }; index: number }[]
	moved: boolean
}

/**
 * Picks what is on the map, one by one, with a box, or with a lasso drawn round it (Alt+Shift and a drag,
 * `select.lasso`), and drags it about: by itself over the ground, or by the handles on the selection (see
 * `SelectionGizmo`)
 */
export class SelectTool implements Tool {
	readonly cursor = 'arrow'
	private press: { x: number; y: number; shift: boolean } | null = null
	private box: ScreenRect | null = null
	/** The corners of the lasso drawn, while it is */
	private lasso: { x: number; y: number }[] | null = null
	private drag: Drag | null = null
	private readonly gizmo: SelectionGizmo

	constructor(private readonly host: ToolHost) {
		this.gizmo = host.stage.gizmo(host)
	}

	get busy(): boolean {
		return !!this.press || !!this.lasso || !!this.drag || this.gizmo.dragging
	}

	frame(): void {
		this.gizmo.update()
	}

	pointerDown(pointer: ToolPointer): void {
		const { host } = this
		const { ground } = pointer
		// a press on a handle is the handle's: the gizmo drags it
		if (!ground || this.gizmo.hovered) return
		// a lasso: drawn round what it takes, whatever is under the pointer as it starts
		if (pointer.lasso) {
			this.lasso = [{ x: pointer.x, y: pointer.y }]
			return
		}
		// grab what is under the pointer, or start a box
		// (Alt picks through a lock, and a prefab instance's part)
		const picked = host.screen.pickAt(pointer.x, pointer.y, { through: pointer.alt })
		if (!picked) {
			this.press = { x: pointer.x, y: pointer.y, shift: pointer.shift }
			return
		}
		const selected = host.selection.has(picked)
		// a part of a prefab's instance picks the whole instance, unless Alt asks for the part alone
		const instance = !pointer.alt && !pointer.shift && !selected ? host.doc.prefabs.instanceOf(picked) : undefined
		const one = { [kindOf(picked)]: [idOf(picked)] }
		if (instance) host.clipboard.selectPrefabInstance(instance.id)
		else if (!selected) {
			if (pointer.shift) host.selection.add(one)
			else host.selection.replace(one)
		} else if (pointer.shift) {
			host.selection.remove(one)
			return
		}
		const { doc } = host
		this.drag = {
			from: ground,
			// what the game has no type for stays where it is: nothing says how much room it takes
			objects: [...host.selection.ids('objects')].flatMap((id) => {
				const object = doc.objects.object(id)
				return object && host.registry.units.has(object.type) ? [{ id, x: object.x, z: object.z }] : []
			}),
			camps: [...host.selection.ids('camps')].flatMap((id) => {
				const camp = doc.objects.camp(id)
				return camp ? [{ id, x: camp.x, z: camp.z }] : []
			}),
			markers: doc.batch.markersOf(host.selection.selectedMarkers),
			mirrors: host.tool.moveMirrors ? doc.batch.counterpartsOf(host.selection.selectionIds()) : [],
			moved: false
		}
	}

	pointerMove(pointer: ToolPointer): void {
		const { host, drag, press, lasso } = this
		if (lasso) {
			const last = lasso[lasso.length - 1]
			if (Math.hypot(pointer.x - last.x, pointer.y - last.y) < LASSO_STEP) return
			lasso.push({ x: pointer.x, y: pointer.y })
			host.screen.showLasso(lasso)
			return
		}
		if (drag) {
			const { ground } = pointer
			if (!ground) return
			const { doc } = host
			let dx = ground.x - drag.from.x
			let dz = ground.z - drag.from.z
			if (!drag.moved) {
				if (Math.hypot(dx, dz) < MOVE_THRESHOLD) return
				drag.moved = true
				// the whole drag is one operation, however many moves it is made of
				doc.begin('Move')
				// moved by hand: its units stand as they go
				host.screen.placing(
					drag.objects.map((o) => o.id),
					drag.camps.map((camp) => camp.id)
				)
			}
			// in steps when the handles snap (Ctrl the other way round), as they do: what was grabbed on the grid's
			// crossings, the rest as far along with it
			const lead = drag.objects[0] ?? drag.camps[0]
			if (lead && snapsNow(host.tool.gizmo.snap, !!pointer.ctrl)) {
				const at = onGrid({ x: lead.x + dx, z: lead.z + dz }, host.prefs.grid)
				dx = at.x - lead.x
				dz = at.z - lead.z
			}
			const moved = doc.objects.moveObjects(drag.objects.map((o) => ({ id: o.id, x: o.x + dx, z: o.z + dz })))
			for (const camp of drag.camps) doc.objects.moveCamp(camp.id, { x: camp.x + dx, z: camp.z + dz })
			doc.batch.transformMarkers(drag.markers, drag.from, { dx, dz })
			// and the mirrors, each as far the way its mirror takes the drag
			for (const { kind, item, index } of drag.mirrors) {
				const { place } = doc.batch.mirrorMoving(index)
				const zero = place({ x: 0, z: 0 })
				const way = place({ x: dx, z: dz })
				const at = this.mirrorFrom(kind, item)
				if (kind === 'objects') doc.objects.moveObjects([{ id: item.id, x: at.x + way.x - zero.x, z: at.z + way.z - zero.z }])
				else if (kind === 'camps') doc.objects.moveCamp(item.id, { x: at.x + way.x - zero.x, z: at.z + way.z - zero.z })
				else doc.batch.transformMarkers([{ kind, item }], drag.from, { dx: way.x - zero.x, dz: way.z - zero.z })
			}
			host.changed()
			if (!moved && drag.objects.length) host.say('Something is in the way')
			return
		}
		if (!press) return
		const box = {
			x: Math.min(press.x, pointer.x),
			y: Math.min(press.y, pointer.y),
			width: Math.abs(pointer.x - press.x),
			height: Math.abs(pointer.y - press.y)
		}
		if (this.box || box.width > DRAG_THRESHOLD || box.height > DRAG_THRESHOLD) {
			this.box = box
			host.screen.showBox(box)
		}
	}

	/** Where a mirror moved with a drag stood as it began */
	private mirrorFrom(kind: CollectionId, item: { id: number }): Vec2 {
		return this.host.doc.collections.get(kind).placeOf(item as never) ?? { x: 0, z: 0 }
	}

	pointerUp(): void {
		const { host, drag, press, lasso } = this
		if (lasso) {
			// what is inside it, in the selection's place; a click with no lasso drawn lets go of everything
			this.lasso = null
			host.screen.showLasso(null)
			host.selection.replace(lasso.length > 2 ? host.screen.selectIn(lasso) : {})
			return
		}
		if (drag) {
			this.drag = null
			if (!drag.moved) return
			host.screen.placing([])
			// nothing, when it was dragged back to where it began
			const { collections } = host.doc
			host.doc.commit(
				`Move ${countedAll([
					[collections.get('objects'), drag.objects.length],
					[collections.get('camps'), drag.camps.length],
					...host.doc.batch.countsOf(drag.markers.map(({ kind }) => kind))
				])}`
			)
			host.changed()
			return
		}
		if (!press) return
		const boxed = this.box ? host.screen.selectIn(this.box) : {}
		if (press.shift) host.selection.add(boxed)
		else host.selection.replace(boxed)
		this.press = null
		this.box = null
		host.screen.showBox(null)
	}

	cancel(): void {
		const { host, drag } = this
		this.gizmo.cancel()
		this.gizmo.hide()
		this.drag = null
		this.press = null
		this.box = null
		this.lasso = null
		host.screen.showBox(null)
		host.screen.showLasso(null)
		if (!drag?.moved) return
		// back to where the drag began, with no trace of it in the history
		host.doc.cancel()
		host.changed()
	}

	dispose(): void {
		this.gizmo.dispose()
	}
}
