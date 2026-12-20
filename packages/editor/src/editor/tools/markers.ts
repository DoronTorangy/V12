import { Path, type Vec2, walkBetween } from '@v12-engine/engine'
import type { Tool, ToolHost, ToolPointer } from './types'
import { type CollectionId, idIn } from '#editor/editor/map/collections'
import { countedAll } from '#editor/editor/map/helpers'
import type { Symmetry } from '#editor/editor/map/types'

/** How close to a point a press has to be to take hold of it, in cells */
const NEAR = 0.8
/** Less than this, a drag is taken for a click */
const DRAGGED = 0.3

/** Turns the point picked with the point tool, or, with none picked, the way the next one faces (the editor's keys for it) */
export function turnPoint(host: ToolHost, turn: number): void {
	const id = host.tool.marker?.point
	const point = id === undefined ? undefined : host.doc.markers.point(id)
	// the one picked, or what the next one faces
	if (point) {
		host.doc.markers.setPoint(point.id, { facing: point.facing + turn })
		host.changed()
	} else {
		host.tool.facing = (host.tool.facing + turn + Math.PI * 2) % (Math.PI * 2)
		host.changes.mark('tool')
	}
}

const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z)

/**
 * Puts one thing down (`add`, its id or nothing), and again where the map's symmetry says (`mirrorItems`), as one
 * step (RV100). Its id, as `add` gave it
 */
export function placeMirrored(host: ToolHost, kind: CollectionId, add: () => number | undefined): number | undefined {
	const { doc } = host
	if (doc.symmetry === 'none') return add()
	doc.begin('Put down')
	const made = add()
	if (made === undefined) {
		doc.cancel()
		return undefined
	}
	const mirrored = doc.batch.mirrorItems(kind, [made])
	doc.commit(`Put down ${countedAll([[doc.collections.get(kind), mirrored.length + 1]])}`)
	return made
}

/**
 * What a tool that puts one down with a click, picks one with a press and moves it with a drag works on (`PlacedTool`):
 * a kind of thing that stands at a place. The lights, the effects, the points and the sounds each say theirs
 *
 * @beta
 */
export interface PlacedSpec {
	/** Which kind of thing it is: what the map's symmetry puts down again with it (`mirrorItems`) */
	readonly kind: CollectionId
	/** The one a press is on, if any, by its id */
	at(pointer: ToolPointer, ground: Vec2): number | undefined
	/** Where one stands, by its id: what a drag moves it from */
	placeOf(id: number): Vec2 | undefined
	/** Puts a new one down at a place, as one step: its id, or nothing where none can go */
	add(ground: Vec2): number | undefined
	/** Selects one alone, by its id, or none */
	select(id: number | null): void
	/** The one picked, if any: what Escape lets go of, and what the keys turn */
	picked(): number | undefined
	/** Moves one to a place, as a part of the drag's step */
	move(id: number, to: Vec2): void
	/** What a drag of one is called in the history: "Move gate" */
	moved(id: number): string
	/** Turns one by `[` and `]` (a twelfth of a half turn), where its kind turns that way */
	turn?(id: number, by: number): void
	/** Whether `[` and `]` turn the way the next one faces (`ToolState.facing`) while none is picked */
	turnsNext?: boolean
}

/**
 * Puts things down one by one where it is clicked, picks one with a press on it and moves it with a drag: the lights,
 * the effects, the points and the sounds, each as its `PlacedSpec` says
 *
 * @beta
 */
export class PlacedTool implements Tool {
	/** The pointer over the map is a target */
	readonly cursor = 'target'
	private drag: { id: number; from: Vec2; at: Vec2; moved: boolean } | null = null

	constructor(
		private readonly host: ToolHost,
		private readonly spec: PlacedSpec
	) {}

	/** Whether a drag of one is going on: the pointer is the tool's until it ends */
	get busy(): boolean {
		return this.drag !== null
	}

	/** Picks and starts dragging the one under the press, or puts a new one down at the ground there */
	pointerDown(pointer: ToolPointer): void {
		const { host, spec } = this
		const { ground } = pointer
		if (!ground) return
		// a press on one: it is picked and dragged, not another put down by it
		const near = spec.at(pointer, ground)
		const at = near === undefined ? undefined : spec.placeOf(near)
		if (near !== undefined && at) {
			spec.select(near)
			this.drag = { id: near, from: ground, at: { x: at.x, z: at.z }, moved: false }
			return
		}
		const made = placeMirrored(host, spec.kind, () => spec.add(ground))
		if (made === undefined) return
		spec.select(made)
		host.changed()
	}

	/** Moves the one dragged with the pointer, once it has moved far enough to count as a drag; the move is one step in the history */
	pointerMove(pointer: ToolPointer): void {
		const { drag, host } = this
		const { ground } = pointer
		if (!drag || !ground) return
		if (!drag.moved) {
			if (distance(ground, drag.from) < DRAGGED) return
			drag.moved = true
			host.doc.begin('Move')
		}
		this.spec.move(drag.id, { x: drag.at.x + ground.x - drag.from.x, z: drag.at.z + ground.z - drag.from.z })
		host.changed()
	}

	/** Ends the drag: the move is committed to the history if the pointer moved */
	pointerUp(): void {
		const { drag, host } = this
		this.drag = null
		if (!drag?.moved) return
		if (host.doc.commit(this.spec.moved(drag.id))) host.changed()
	}

	/** Turns the one picked (or the next one's facing) by `[` and `]`; true when the key was one of those and took effect */
	key(event: KeyboardEvent): boolean {
		const { key } = event
		const picked = this.spec.picked()
		if (key !== '[' && key !== ']') return false
		const by = (key === '[' ? 1 : -1) * (Math.PI / 12)
		if (picked === undefined && this.spec.turnsNext) {
			this.host.tool.facing = (this.host.tool.facing + by + Math.PI * 2) % (Math.PI * 2)
			this.host.changes.mark('tool')
			return true
		}
		if (picked === undefined || !this.spec.turn) return false
		this.spec.turn(picked, by)
		this.host.changed()
		return true
	}

	/** Lets go of the one picked; true when there was one */
	escape(): boolean {
		if (this.spec.picked() === undefined) return false
		this.spec.select(null)
		return true
	}

	/** Cancels a drag in the middle: the one dragged goes back to where it was */
	cancel(): void {
		const { drag, host } = this
		this.drag = null
		if (!drag?.moved) return
		host.doc.cancel()
		host.changed()
	}
}

/** The one of a kind selected alone, if one is */
const alone = (ids: ReadonlySet<number>): number | undefined => (ids.size === 1 ? [...ids][0] : undefined)

/**
 * Lights standing on the map (`MapEnvironment.lights`): one is put down as the last one set was (its colour, reach,
 * when it is on: the light tool's own); a press on its mark picks it
 */
export const lightTool = (host: ToolHost): PlacedTool =>
	new PlacedTool(host, {
		kind: 'lights',
		at: (pointer) => idIn(host.screen.pickAt(pointer.x, pointer.y), 'lights'),
		placeOf: (id) => host.doc.look.item('lights', id),
		add: (ground) => host.doc.look.addLight(ground, host.tool.newLight).id,
		select: (id) => host.selection.pick(id === null ? null : { light: id }),
		picked: () => alone(host.selection.ids('lights')),
		move: (id, to) => host.doc.look.setLight(id, to),
		moved: (id) => `Move ${host.doc.look.item('lights', id)?.name ?? 'a light'}`
	})

/**
 * Effects playing at places of the map (`MapEnvironment.fx`): one is put down as the last one set was (what it
 * plays, its knobs: the effect tool's own), none while the game has no effects; `[` and `]` turn the one picked
 */
export const effectTool = (host: ToolHost): PlacedTool =>
	new PlacedTool(host, {
		kind: 'fx',
		at: (pointer) => idIn(host.screen.pickAt(pointer.x, pointer.y), 'fx'),
		placeOf: (id) => host.doc.look.item('fx', id),
		add: (ground) => {
			const { fx, ...rest } = host.tool.newEffect
			return fx ? host.doc.look.addFx(ground, { ...rest, fx }).id : undefined
		},
		select: (id) => host.selection.pick(id === null ? null : { effect: id }),
		picked: () => alone(host.selection.ids('fx')),
		move: (id, to) => host.doc.look.setFx(id, to),
		moved: (id) => {
			const effect = host.doc.look.item('fx', id)
			return `Move ${effect?.name ?? effect?.fx ?? 'an effect'}`
		},
		turn: (id, by) => host.doc.look.setFx(id, { turn: (host.doc.look.item('fx', id)?.turn ?? 0) + by }, 'Turn an effect')
	})

/** Points the rules know by name: one is put down facing as `[` and `]` turned the next one; a press near one picks it */
export const pointTool = (host: ToolHost): PlacedTool =>
	new PlacedTool(host, {
		kind: 'points',
		at: (_, ground) => host.doc.map.points.find((point) => distance(point, ground) <= NEAR)?.id,
		placeOf: (id) => host.doc.markers.point(id),
		add: (ground) => host.doc.markers.addPoint(ground, host.tool.facing)?.id,
		select: (id) => host.selection.pick(id === null ? null : { point: id }),
		picked: () => host.tool.marker?.point,
		move: (id, to) => host.doc.markers.setPoint(id, to),
		moved: (id) => `Move ${host.doc.markers.point(id)?.name ?? 'a point'}`
	})

/** Sounds that keep playing at places of the map (`MapEmitter`): one is put down playing the sound the tool was picked with; a press near one picks it */
export const soundTool = (host: ToolHost): PlacedTool =>
	new PlacedTool(host, {
		kind: 'sounds',
		at: (_, ground) => host.doc.look.items('sounds').find((sound) => distance(sound, ground) <= NEAR)?.id,
		placeOf: (id) => host.doc.look.item('sounds', id),
		add: (ground) => {
			if (host.tool.picked.kind !== 'sound') return undefined
			const { sound } = host.tool.picked
			// as far and as loud as the game's sounds.json says it is played, where it says; its own from then on
			const def = host.sounds?.defs()[sound]
			const reach = def?.reach ?? 8
			const volume = Math.min(def?.volume ?? 0.8, 1)
			return host.doc.look.add('sounds', { sound, x: ground.x, z: ground.z, reach, volume }).id
		},
		select: (id) => host.selection.pick(id === null ? null : { sound: id }),
		picked: () => host.tool.emitter ?? undefined,
		move: (id, to) => host.doc.look.set('sounds', id, to),
		moved: () => 'Move a sound'
	})

/**
 * Waterfalls put down by hand (`MapEnvironment.waterfalls`): one is put down at the edge clicked, falling the way `[` and
 * `]` turned the next one (`ToolState.facing`), two cells wide; a press near one's lip picks it, a drag moves it, and
 * `[` and `]` turn the one picked
 */
export const waterfallTool = (host: ToolHost): PlacedTool =>
	new PlacedTool(host, {
		kind: 'waterfalls',
		at: (_, ground) => {
			let best: { id: number; away: number } | undefined
			for (const fall of host.doc.look.items('waterfalls')) {
				const away = distance(fall, ground)
				if (away <= Math.max((fall.width ?? 2) / 2, NEAR) && (!best || away < best.away)) best = { id: fall.id, away }
			}
			return best?.id
		},
		placeOf: (id) => host.doc.look.item('waterfalls', id),
		add: (ground) => host.doc.look.add('waterfalls', { x: ground.x, z: ground.z, facing: host.tool.facing, width: 2 }).id,
		select: (id) => host.selection.pick(id === null ? null : { waterfall: id }),
		picked: () => alone(host.selection.ids('waterfalls')),
		move: (id, to) => host.doc.look.set('waterfalls', id, to),
		moved: (id) => `Move ${host.doc.look.item('waterfalls', id)?.name ?? 'a waterfall'}`,
		turn: (id, by) => host.doc.look.set('waterfalls', id, { facing: (host.doc.look.item('waterfalls', id)?.facing ?? 0) + by }, 'Turn a waterfall'),
		turnsNext: true
	})

/**
 * Marks laid on the ground (`MapEnvironment.decals`): one is laid of the look the tool was picked with, as big as the
 * look says and turned as `[` and `]` turned it (`ToolState.newDecal`); a press on one picks it, a drag moves it, and
 * `[` and `]` turn the one picked
 */
export const decalTool = (host: ToolHost): PlacedTool =>
	new PlacedTool(host, {
		kind: 'decals',
		// the one whose patch the press is in, the nearest middle of those
		at: (_, ground) => {
			let best: { id: number; away: number } | undefined
			for (const decal of host.doc.look.items('decals')) {
				const away = distance(decal, ground)
				if (away <= Math.max((decal.size ?? 2) / 2, NEAR) && (!best || away < best.away)) best = { id: decal.id, away }
			}
			return best?.id
		},
		placeOf: (id) => host.doc.look.item('decals', id),
		add: (ground) => (host.tool.picked.kind === 'decal' ? host.doc.look.addDecal(ground, host.tool.newDecal(host.tool.picked.look)).id : undefined),
		select: (id) => host.selection.pick(id === null ? null : { decal: id }),
		picked: () => host.tool.decal ?? undefined,
		move: (id, to) => host.doc.look.setDecal(id, to),
		moved: (id) => `Move ${host.doc.look.item('decals', id)?.name ?? 'a decal'}`,
		turn: (id, by) => host.doc.look.setDecal(id, { facing: (host.doc.look.item('decals', id)?.facing ?? 0) + by }, 'Turn a decal')
	})

/**
 * Draws paths the rules know by name. With none picked, a click on a path picks it, and a click elsewhere starts a
 * new one. With one picked, a click adds a point at its end, a click on its line puts one in between, and a press on
 * any of its points takes hold of it to move it. Escape lets go of the path, to start another
 */
export class PathTool implements Tool {
	readonly cursor = 'target'
	/** The point being dragged, by its index in the path, from where it was */
	private drag: { id: number; index: number; from: Vec2; at: Vec2; moved: boolean; name: string } | null = null
	/**
	 * The paths started here where the map's symmetry drew them again, by the one drawn: each copy, and the index of
	 * the symmetry's map it is at (`mirrorMoving`), under the symmetry then. Its points follow the one drawn as it is
	 * drawn (RV100)
	 */
	private readonly mirrored = new Map<number, { symmetry: Symmetry; copies: { id: number; index: number }[] }>()

	constructor(private readonly host: ToolHost) {}

	get busy(): boolean {
		return this.drag !== null
	}

	pointerDown(pointer: ToolPointer): void {
		const { host } = this
		const { doc } = host
		const { ground } = pointer
		if (!ground) return
		// a point of any path: take hold of it
		for (const path of doc.map.paths) {
			const index = path.points.findIndex((point) => distance(point, ground) <= NEAR)
			if (index < 0) continue
			this.hold(path.id, index, ground, `Move a point of ${path.name}`)
			return
		}
		const picked = host.tool.marker?.path === undefined ? undefined : doc.markers.path(host.tool.marker.path)
		if (picked) {
			const line = new Path(picked.points, picked.width)
			const nearest = line.nearest(ground)
			// on its line, between two of its points: one more there
			if (picked.points.length > 1 && nearest.distance <= Math.max(NEAR, picked.width / 2)) {
				const index = insertionIndex(picked.points, nearest.along)
				doc.begin(`Add a point to ${picked.name}`)
				this.setPoints(picked.id, [...picked.points.slice(0, index), nearest.at, ...picked.points.slice(index)])
				this.hold(picked.id, index, ground, `Add a point to ${picked.name}`, true)
				host.changed()
				return
			}
			// elsewhere: the path goes on to there
			doc.begin(`Add a point to ${picked.name}`)
			this.setPoints(picked.id, [...picked.points, ground])
			this.hold(picked.id, picked.points.length - 1, ground, `Add a point to ${picked.name}`, true)
			host.changed()
			return
		}
		// on the line of a path: pick it
		const under = doc.map.paths.find((path) => new Path(path.points, path.width).distanceTo(ground) <= Math.max(NEAR, path.width / 2))
		if (under) {
			host.selection.pick({ path: under.id })
			return
		}
		// a new one, and again where the map's symmetry says: one step, the copies following it from here
		doc.begin('Start a path')
		const path = doc.markers.addPath([ground])
		if (!path) {
			doc.cancel()
			return
		}
		const mirrored = doc.batch.mirrorItems('paths', [path.id])
		if (mirrored.length) this.mirrored.set(path.id, { symmetry: doc.symmetry, copies: mirrored })
		doc.commit(`Start ${path.name}`)
		host.selection.pick({ path: path.id }, 0)
		host.changed()
	}

	/** A path's points, as a part of the step being made, and those of its copies across the symmetry with them */
	private setPoints(id: number, points: Vec2[]): void {
		const { doc } = this.host
		doc.markers.setPath(id, { points })
		const mirrored = this.mirrored.get(id)
		// (another symmetry since: the copies are left where they are)
		if (!mirrored || mirrored.symmetry !== doc.symmetry) return
		for (const copy of mirrored.copies) {
			if (!doc.markers.path(copy.id)) continue
			const moving = doc.batch.mirrorMoving(copy.index)
			doc.markers.setPath(copy.id, { points: points.map((point) => moving.place(point)) })
		}
	}

	/** Takes hold of a point of a path, to drag it. `begun` when what made it is the start of the same step */
	private hold(id: number, index: number, from: Vec2, name: string, begun = false): void {
		const path = this.host.doc.markers.path(id)!
		this.host.selection.pick({ path: id }, index)
		this.drag = { id, index, from, at: { ...path.points[index] }, moved: begun, name }
	}

	pointerMove(pointer: ToolPointer): void {
		const { drag, host } = this
		const { ground } = pointer
		if (!drag || !ground) return
		if (!drag.moved) {
			if (distance(ground, drag.from) < DRAGGED) return
			drag.moved = true
			host.doc.begin(drag.name)
		}
		const path = host.doc.markers.path(drag.id)
		if (!path) return
		const points = [...path.points]
		points[drag.index] = { x: drag.at.x + ground.x - drag.from.x, z: drag.at.z + ground.z - drag.from.z }
		this.setPoints(drag.id, points)
		host.changed()
	}

	pointerUp(): void {
		const { drag, host } = this
		this.drag = null
		if (!drag?.moved) return
		if (host.doc.commit(drag.name)) host.changed()
	}

	escape(): boolean {
		if (!this.host.tool.marker) return false
		this.host.selection.pick(null)
		return true
	}

	cancel(): void {
		const { drag, host } = this
		this.drag = null
		if (!drag?.moved) return
		host.doc.cancel()
		host.changed()
	}
}

/** Where a point that is `along` the way through a line goes in its list: after the last of its points before it */
export function insertionIndex(points: readonly Vec2[], along: number): number {
	let travelled = 0
	for (let i = 1; i < points.length; i++) {
		travelled += distance(points[i], points[i - 1])
		if (travelled >= along) return i
	}
	return points.length
}

/**
 * Measures between two clicks: the straight distance, and the way on foot with what is in the way (`walkBetween`).
 * A third click starts again
 */
export class MeasureTool implements Tool {
	readonly cursor = 'target'

	constructor(private readonly host: ToolHost) {}

	pointerDown(pointer: ToolPointer): void {
		const { host } = this
		const { ground } = pointer
		if (!ground) return
		const now = host.tool.measurement
		if (!now || now.to) host.tool.measurement = { from: ground }
		else {
			const walk = walkBetween(host.doc.map, host.registry, now.from, ground)
			host.tool.measurement = { from: now.from, to: ground, ...(walk ? { walk } : { noWay: true }) }
		}
		host.changes.mark('tool')
	}

	escape(): boolean {
		if (!this.host.tool.measurement) return false
		this.host.tool.measurement = null
		this.host.changes.mark('tool')
		return true
	}

	cancel(): void {
		this.host.tool.measurement = null
	}
}
