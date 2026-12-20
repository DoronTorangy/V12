/**
 * The handles on a selection, drawn and dragged: lines of a stream that shows through
 * everything (`LineStream`, `onTop`), picked by a ray of the view (`gizmoMaths.ts`). They hold a place (`pose`) that
 * is nothing but a place; whoever owns them is told as a drag begins, at each of its moves (how far along an axis,
 * how far round one, by how much bigger) and as it ends, and does to the map what that means.
 */
import type { LiteWorldView, PickRay, Renderer } from './client'
import {
	type Axis,
	axisOf,
	axisOfHandle,
	axisScale,
	CUBE,
	dragValue,
	evenScale,
	type GizmoKind,
	type GizmoPose,
	handleAt,
	type HandleId,
	handlesOf,
	HEAD,
	RING,
	sizeAt,
	snapped,
	turnBetween
} from './gizmoMaths'
import { LineStream } from './lineStream'

const COLOURS: Record<Axis, readonly number[]> = { x: [0.95, 0.25, 0.25], y: [0.35, 0.85, 0.3], z: [0.3, 0.5, 1] }
const EVEN = [0.9, 0.9, 0.9]
const HOVERED = [1, 0.85, 0.2]
/** Segments a ring is drawn with */
const RING_STEPS = 48

/** How far a drag has gone since it began: along the handles' axes in cells, round them in radians, or by how much bigger */
export interface GizmoChange {
	move?: [number, number, number]
	turn?: { axis: Axis; angle: number }
	scale?: [number, number, number]
}

export class GizmoHandles {
	/** Which handles are shown: none, until a kind is set */
	kind: GizmoKind | 'none' = 'none'
	/** Whether the handles of the third dimension are shown too: up, the two other turns, a size an axis */
	threeD = false
	/** Where they sit, and how they are turned about the vertical */
	readonly pose: GizmoPose = { x: 0, y: 0, z: 0, yaw: 0 }
	/** What a drag steps by: cells, radians, a share of the size; 0 for none */
	readonly steps = { move: 0, turn: 0, size: 0 }
	onBegin?: (kind: GizmoKind) => void
	onDrag?: (change: GizmoChange) => void
	onEnd?: () => void

	private readonly lines: LineStream
	private readonly ray: PickRay = { origin: { x: 0, y: 0, z: 0 }, direction: { x: 0, y: 0, z: 1 } }
	private over?: HandleId
	private drag?: { handle: HandleId; pose: GizmoPose; from: number; x: number; y: number; pointer: number }
	private readonly listeners: [keyof HTMLElementEventMap, (event: PointerEvent) => void][]

	constructor(
		renderer: Renderer,
		private readonly canvas: HTMLCanvasElement,
		private readonly world: () => LiteWorldView
	) {
		this.lines = new LineStream(renderer, { name: 'editor handles', capacity: 512, onTop: true, order: 95 })
		// before the tools hear the pointer (they ask whether it is over a handle as a press comes)
		this.listeners = [
			['pointermove', (event) => this.moved(event)],
			['pointerdown', (event) => this.pressed(event)],
			['pointerup', (event) => this.released(event)],
			['pointercancel', (event) => this.released(event)]
		]
		for (const [type, heard] of this.listeners) canvas.addEventListener(type, heard as EventListener, true)
	}

	/** Whether the pointer is over a handle: a press is the handle's then */
	get hovered(): boolean {
		return this.over !== undefined || this.drag !== undefined
	}

	get dragging(): boolean {
		return this.drag !== undefined
	}

	/** How long the handles are where they sit, for the eye as the last frame had it */
	private size(pose = this.pose): number {
		return sizeAt(pose, this.world().maths.eye)
	}

	private rayAt(event: PointerEvent): PickRay {
		const bounds = this.canvas.getBoundingClientRect()
		return this.world().maths.rayTo(event.clientX - bounds.left, event.clientY - bounds.top, this.ray)
	}

	private moved(event: PointerEvent): void {
		if (this.kind === 'none') return
		const ray = this.rayAt(event)
		const { drag } = this
		if (!drag) {
			this.over = event.buttons ? undefined : handleAt(ray, this.pose, this.kind, this.threeD, this.size())
			return
		}
		if (event.pointerId !== drag.pointer) return
		const axis = axisOfHandle(drag.handle)
		if (!axis) {
			const by = snapped(evenScale(event.clientX - drag.x, event.clientY - drag.y), this.steps.size)
			this.onDrag?.({ scale: [by, by, by] })
			return
		}
		const value = dragValue(drag.handle, ray, drag.pose)
		if (value === undefined) return
		if (drag.handle.startsWith('move')) {
			const along = snapped(value - drag.from, this.steps.move)
			const d = axisOf(axis, axis === 'y' ? 0 : drag.pose.yaw)
			this.onDrag?.({ move: [d[0] * along, d[1] * along, d[2] * along] })
		} else if (drag.handle.startsWith('turn')) {
			this.onDrag?.({ turn: { axis, angle: snapped(turnBetween(drag.from, value), this.steps.turn) } })
		} else {
			const by = snapped(axisScale(drag.from, value), this.steps.size) || 0.05
			this.onDrag?.({ scale: [axis === 'x' ? by : 1, axis === 'y' ? by : 1, axis === 'z' ? by : 1] })
		}
	}

	private pressed(event: PointerEvent): void {
		if (this.kind === 'none' || event.button !== 0 || this.drag) return
		const ray = this.rayAt(event)
		const handle = (this.over = handleAt(ray, this.pose, this.kind, this.threeD, this.size()))
		if (!handle) return
		const pose = { ...this.pose }
		this.drag = { handle, pose, from: dragValue(handle, ray, pose) ?? 0, x: event.clientX, y: event.clientY, pointer: event.pointerId }
		this.canvas.setPointerCapture?.(event.pointerId)
		this.onBegin?.(this.kind)
	}

	private released(event: PointerEvent): void {
		if (!this.drag || event.pointerId !== this.drag.pointer) return
		this.drag = undefined
		this.canvas.releasePointerCapture?.(event.pointerId)
		this.onEnd?.()
	}

	/** Lets go of a drag with nobody told: its owner puts back what it moved */
	release(): void {
		this.drag = undefined
	}

	/** Draws the handles for the frame: none of a kind `none` */
	frame(): void {
		const { lines, pose, kind } = this
		lines.clear()
		if (kind !== 'none') {
			// while one is dragged the others are not shown, and the dragged one stays where the drag began
			const at = this.drag?.pose ?? pose
			const size = this.size(at)
			for (const handle of this.drag ? [this.drag.handle] : handlesOf(kind, this.threeD)) this.draw(handle, at, size, handle === (this.drag?.handle ?? this.over))
		}
		lines.flush(this.canvas.clientWidth || 1, this.canvas.clientHeight || 1)
	}

	private draw(handle: HandleId, pose: GizmoPose, size: number, lit: boolean): void {
		const { lines } = this
		const { x, y, z } = pose
		const axis = axisOfHandle(handle)
		const colour = lit ? HOVERED : axis ? COLOURS[axis] : EVEN
		if (!axis) {
			// the cube in the middle: a square of the screen
			const up = size * CUBE
			lines.line(x, y - up, z, x, y + up, z, 14, colour)
			return
		}
		if (handle.startsWith('turn')) {
			// a ring across its axis (the vertical one turned with the handles, which shows nothing of a circle)
			const [u, v] = axis === 'y' ? [axisOf('z', pose.yaw), axisOf('x', pose.yaw)] : axis === 'x' ? [axisOf('y'), axisOf('z')] : [axisOf('x'), axisOf('y')]
			const radius = size * RING
			const points: number[] = []
			for (let i = 0; i < RING_STEPS; i++) {
				const angle = (i / RING_STEPS) * Math.PI * 2
				const [c, s] = [Math.cos(angle) * radius, Math.sin(angle) * radius]
				points.push(x + u[0] * c + v[0] * s, y + u[1] * c + v[1] * s, z + u[2] * c + v[2] * s)
			}
			lines.path(points, lit ? 4 : 3, colour, 1, true)
			return
		}
		const d = axisOf(axis, axis === 'y' ? 0 : pose.yaw)
		const [tx, ty, tz] = [x + d[0] * size, y + d[1] * size, z + d[2] * size]
		lines.line(x, y, z, tx, ty, tz, lit ? 4 : 3, colour)
		if (handle.startsWith('size')) {
			// a cube at its end
			lines.line(tx - d[0] * size * CUBE, ty - d[1] * size * CUBE, tz - d[2] * size * CUBE, tx + d[0] * size * CUBE, ty + d[1] * size * CUBE, tz + d[2] * size * CUBE, 12, colour)
			return
		}
		// an arrow's head: a stub three times as thick, which the screen shows as a wedge's worth
		const back = size * HEAD
		lines.line(tx - d[0] * back, ty - d[1] * back, tz - d[2] * back, tx, ty, tz, lit ? 11 : 9, colour)
	}

	dispose(): void {
		for (const [type, heard] of this.listeners) this.canvas.removeEventListener(type, heard as EventListener, true)
		this.lines.dispose()
	}
}
