/**
 * The handles on the selection (`SelectionGizmo`, `tools/gizmo.ts`), on handles of our own (`handles.ts`). What a drag
 * does to the map: the selection it acts on, a whole drag one operation, the doodads' third dimension, the steps; what
 * the handles hold is three plain records, written as the handles say how far a drag went.
 */
import type { MapDoodad, Vec2 } from '@v12-engine/engine'
import { countedAll, type MarkerPoses, type ObjectPose } from '#editor/editor/MapEditor'
import type { SelectionGizmo } from '#editor/editor/tools/gizmo'
import { snapsNow } from '#editor/editor/tools/snapping'
import type { GizmoMode, ToolHost } from '#editor/editor/tools/types'
import type { LiteWorldView, Renderer } from './client'
import { GizmoHandles } from './handles'

/** Places are kept to a hundredth of a cell: what a drag gives is finer than anyone means */
const fine = (value: number) => Math.round(value * 100) / 100
/** The page's events that say whether Ctrl is down: a key, or the pointer that is about to drag a handle */
const HELD_EVENTS = ['keydown', 'keyup', 'pointerdown', 'pointermove'] as const
const NAMES: Record<Exclude<GizmoMode, 'none'>, string> = { move: 'Move', turn: 'Turn', size: 'Resize' }

/** What is being dragged by a handle, as it was when the drag began */
interface GizmoDrag {
	mode: Exclude<GizmoMode, 'none'>
	/** The middle of the selection: what the handles sit on, and what it turns and grows around */
	pivot: Vec2
	objects: ObjectPose[]
	camps: { id: number; x: number; z: number }[]
	/** Regions, points and paths: they move, turn and grow with the rest */
	markers: MarkerPoses
	/**
	 * The doodads as they were, where only doodads are selected: they have a height, three turns and a size by axis,
	 * which the handles then give too (S28). Units stand on the ground, and only turn about the vertical
	 */
	doodads?: MapDoodad[]
	/** How high the handles stood, for how far up or down they were dragged */
	height: number
}

/** A place and nothing else: what the handles hold, in the middle of the selection */
interface Proxy {
	position: { x: number; y: number; z: number }
	rotation: { x: number; y: number; z: number }
	scaling: { x: number; y: number; z: number }
}

/**
 * Handles on the selection, as in Unity: arrows to move it, a ring to turn it, a cube to resize it, drawn over the
 * view and dragged by rays of it (`GizmoHandles`).
 *
 * What is selected is drawn in batches, so there is no thing of its own for a handle to hold. The handles hold a
 * place (the `proxy`), in the middle of the selection; as a handle is dragged, how far it went is written there and
 * applied to the map through the `MapEditor`, which says where things fit. A whole drag is one operation.
 *
 * Only the handles that mean something here are shown: what is on a map moves along x and z, turns around the
 * vertical and grows evenly; with nothing but doodads selected, the handles also lift them, tip them forward and to
 * the side, and size them along each axis (S28)
 */
export class LiteSelectionGizmo {
	private readonly handles: GizmoHandles
	private readonly proxy: Proxy = { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scaling: { x: 1, y: 1, z: 1 } }
	/** The place as the drag being made began at */
	private from: Proxy = structuredClone(this.proxy)
	private drag: GizmoDrag | null = null
	/** The state of the editor the handles were last put in line with */
	private seen = -1
	/** Whether Ctrl (or ⌘) is held: a drag carries no keys, so it is read from the page's own events */
	private ctrl = false
	private readonly keys = (event: KeyboardEvent | PointerEvent) => this.holding(event.ctrlKey || event.metaKey)
	/** The window lost the focus with Ctrl down: the key up goes to whatever has it now */
	private readonly letGo = () => this.holding(false)

	constructor(
		private readonly host: ToolHost,
		renderer: Renderer,
		canvas: HTMLCanvasElement,
		world: () => LiteWorldView
	) {
		const handles = (this.handles = new GizmoHandles(renderer, canvas, world))
		handles.onBegin = (kind) => {
			this.from = structuredClone(this.proxy)
			this.begin(kind)
		}
		handles.onDrag = (change) => {
			const { proxy, from } = this
			if (change.move) Object.assign(proxy.position, { x: from.position.x + change.move[0], y: from.position.y + change.move[1], z: from.position.z + change.move[2] })
			if (change.turn) proxy.rotation[change.turn.axis] = from.rotation[change.turn.axis] + change.turn.angle
			if (change.scale) Object.assign(proxy.scaling, { x: change.scale[0], y: change.scale[1], z: change.scale[2] })
			this.apply()
		}
		handles.onEnd = () => this.end()
		// the capture phase, so that nothing stopping an event on the way down hides a key from the handles
		for (const type of HELD_EVENTS) globalThis.addEventListener?.(type, this.keys, true)
		globalThis.addEventListener?.('blur', this.letGo)
	}

	/** Ctrl went down or up: a drag in progress steps by the other setting from its next move on */
	private holding(ctrl: boolean): void {
		if (ctrl === this.ctrl) return
		this.ctrl = ctrl
		this.steps()
	}

	/** What the handles step by: as the settings say (Settings › Editing) when snapping is on, free when it is off */
	private steps(): void {
		const { grid, angleStep, scaleStep } = this.host.prefs
		const snap = snapsNow(this.host.tool.gizmo.snap, this.ctrl)
		Object.assign(this.handles.steps, { move: snap ? grid : 0, turn: snap ? (angleStep * Math.PI) / 180 : 0, size: snap ? scaleStep : 0 })
	}

	/** Whether the pointer is over a handle: a press is the handle's then, not the selection's */
	get hovered(): boolean {
		return this.handles.hovered
	}

	get dragging(): boolean {
		return this.drag !== null
	}

	/** Every frame: puts the handles where the selection is, when something changed since they were last put there, and draws them */
	update(): void {
		if (!this.drag) {
			const revision = this.host.changes.of('map', 'selection', 'tool')
			if (revision !== this.seen) {
				this.seen = revision
				this.place()
			}
		}
		this.handles.frame()
	}

	/** Takes the handles away, until the next `update` */
	hide(): void {
		this.show('none')
		this.seen = -1
		this.handles.frame()
	}

	/** Lets go of a drag and puts everything back where it was when it began */
	cancel(): void {
		if (!this.drag) return
		this.drag = null
		this.handles.release()
		this.host.doc.cancel()
		this.host.changed()
		this.seen = -1
	}

	dispose(): void {
		for (const type of HELD_EVENTS) globalThis.removeEventListener?.(type, this.keys, true)
		globalThis.removeEventListener?.('blur', this.letGo)
		this.handles.dispose()
	}

	/** What of the selection the handles act on: what the game has no type for stays where it is */
	private selection(): Pick<GizmoDrag, 'objects' | 'camps' | 'markers'> {
		const { host } = this
		const { map } = host.doc
		const objects = host.selection.ids('objects').size
			? map.objects.filter((object) => host.selection.ids('objects').has(object.id) && host.registry.units.has(object.type))
			: []
		const camps = host.selection.ids('camps').size ? map.camps.filter((camp) => host.selection.ids('camps').has(camp.id)) : []
		return {
			objects: objects.map(({ id, x, z, facing, scale }) => ({ id, x, z, facing, scale })),
			camps: camps.map(({ id, x, z }) => ({ id, x, z })),
			// every kind but the lights, which the handles have never moved
			markers: host.doc.batch.markersOf({ ...host.selection.selectedMarkers, lights: undefined })
		}
	}

	/** The doodads selected, where nothing but doodads is: what the handles lift, tip and size by axis */
	private doodadsAlone(): MapDoodad[] | undefined {
		const { host } = this
		let others = host.selection.ids('objects').size + host.selection.ids('camps').size
		for (const [kind, ids] of Object.entries(host.selection.selectedMarkers)) if (kind !== 'doodads') others += ids?.size ?? 0
		if (others || !host.selection.ids('doodads').size) return undefined
		return host.doc.map.doodads.filter((doodad) => host.selection.ids('doodads').has(doodad.id)).map((doodad) => structuredClone(doodad))
	}

	/** Whether the handles of the third dimension are shown: of height, of the two other turns, of size by axis */
	private threeD(on: boolean): void {
		this.handles.threeD = on
	}

	private place(): void {
		const { host, proxy } = this
		const { mode, local } = host.tool.gizmo
		const { objects, camps, markers } = this.selection()
		const doodads = this.doodadsAlone()
		this.threeD(!!doodads)
		// camps only move: they have no facing or size of their own
		const places = host.doc.batch.placesOf(markers)
		const count = (mode === 'move' ? objects.length + camps.length : objects.length) + places.length
		if (mode === 'none' || !count) {
			this.show('none')
			return
		}
		const all = [...(mode === 'move' ? [...objects, ...camps] : objects), ...places]
		const x = all.reduce((sum, item) => sum + item.x, 0) / all.length
		const z = all.reduce((sum, item) => sum + item.z, 0) / all.length
		// a doodad off the ground (`y`) has its handles where it is
		const lift = doodads ? doodads.reduce((sum, doodad) => sum + (doodad.y ?? 0), 0) / doodads.length : 0
		Object.assign(proxy.position, { x, y: host.doc.terrain.heightAt(x, z) + lift, z })
		// along the way the object faces, when it is one and that was asked for; along the map otherwise
		Object.assign(proxy.rotation, { x: 0, y: local && objects.length === 1 ? objects[0].facing : 0, z: 0 })
		Object.assign(proxy.scaling, { x: 1, y: 1, z: 1 })
		this.steps()
		this.show(mode)
	}

	private show(mode: GizmoMode): void {
		const { handles, proxy } = this
		handles.kind = mode
		Object.assign(handles.pose, { x: proxy.position.x, y: proxy.position.y, z: proxy.position.z, yaw: proxy.rotation.y })
	}

	// ---- a drag of a handle

	private begin(mode: GizmoDrag['mode']): void {
		const { x, y, z } = this.proxy.position
		this.drag = { mode, pivot: { x, z }, height: y, ...this.selection(), doodads: this.doodadsAlone() }
		// one operation, however many moves it is made of
		this.host.doc.begin(NAMES[mode])
		// moved by hand: they stand as they go
		this.host.screen.placing(
			this.drag.objects.map((o) => o.id),
			this.drag.camps.map((camp) => camp.id)
		)
	}

	/** Brings the map in line with how far the handle was dragged, as far as things fit */
	private apply(): void {
		const { drag, host, proxy } = this
		if (!drag) return
		const { doc } = host
		const { pivot, objects, camps, markers } = drag
		if (drag.mode === 'move') {
			const dx = fine(proxy.position.x - pivot.x)
			const dz = fine(proxy.position.z - pivot.z)
			const moved = doc.objects.moveObjects(objects.map((o) => ({ id: o.id, x: o.x + dx, z: o.z + dz })))
			for (const camp of camps) doc.objects.moveCamp(camp.id, { x: camp.x + dx, z: camp.z + dz })
			doc.batch.transformMarkers(markers, pivot, { dx, dz })
			// up and down: what is lifted is a doodad off the ground, never below it
			const dy = fine(proxy.position.y - drag.height)
			if (drag.doodads && dy) for (const doodad of drag.doodads) doc.markers.setDoodad(doodad.id, { y: Math.max(0, fine((doodad.y ?? 0) + dy)) })
			host.changed()
			if (!moved && objects.length) host.say('Something is in the way')
			return
		}
		// around the middle of the selection: each turns or grows, and they keep their places to each other
		if (drag.mode === 'turn') {
			const start = host.tool.gizmo.local && objects.length === 1 ? objects[0].facing : 0
			const turn = proxy.rotation.y - start
			const withOthers = host.doc.batch.placesOf(markers).length > 0
			if (objects.length) doc.objects.transformAround(objects, pivot, { turn }, withOthers)
			doc.batch.transformMarkers(markers, pivot, { turn })
			// tipped forward (about x) and to the side (about z): doodads alone
			for (const doodad of drag.doodads ?? []) {
				const pitch = fine((doodad.pitch ?? 0) + proxy.rotation.x)
				const roll = fine((doodad.roll ?? 0) + proxy.rotation.z)
				if (pitch !== (doodad.pitch ?? 0) || roll !== (doodad.roll ?? 0)) doc.markers.setDoodad(doodad.id, { pitch, roll })
			}
		} else if (drag.doodads) {
			// along each axis, each from its own size: doodads alone
			const { x, y, z } = proxy.scaling
			for (const doodad of drag.doodads) {
				const [sx, sy, sz] = doodad.scale
				doc.markers.setDoodad(doodad.id, { scale: [fine(sx * x), fine(sy * y), fine(sz * z)] })
			}
		} else {
			if (objects.length) doc.objects.transformAround(objects, pivot, { scale: proxy.scaling.x }, host.doc.batch.placesOf(markers).length > 0)
			doc.batch.transformMarkers(markers, pivot, { scale: proxy.scaling.x })
		}
		host.changed()
	}

	private end(): void {
		const { drag, host } = this
		if (!drag) return
		this.drag = null
		this.host.screen.placing([])
		const camps = drag.mode === 'move' ? drag.camps.length : 0
		const { collections } = host.doc
		const count = countedAll([
			[collections.get('objects'), drag.objects.length],
			[collections.get('camps'), camps],
			...host.doc.batch.countsOf(drag.markers.map(({ kind }) => kind))
		])
		host.doc.commit(`${NAMES[drag.mode]} ${count}`)
		host.changed()
		// back onto the selection, where it ended up: on whole cells, or where it was when it did not fit
		this.seen = -1
	}
}

/** A lite gizmo under the type the select tool holds its handles by */
export const asGizmo = (gizmo: LiteSelectionGizmo): SelectionGizmo => gizmo as unknown as SelectionGizmo
