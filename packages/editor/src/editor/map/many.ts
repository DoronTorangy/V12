import { type MapDoodad, type MapObject, Path, type PlayerId, type Vec2, wallLine } from '@v12-engine/engine'
import type { MapDocument } from './document'
import type { Arrangement, Around, MapClip, CollectionWriter, Facing, SpreadShape } from './types'
import type { MarkersArea } from './markers'
import type { NamesArea } from './names'
import type { ObjectsArea } from './objects'
import {
	BUILT_IN_COLLECTIONS,
	type BuiltInCollectionId,
	byCollectionEntries,
	type ByCollection,
	type CollectionId,
	keepIn,
	keptEntries,
	type KeptByKind,
	type MapCollection,
	type MarkerPoses,
	type Moving,
	type SelectionIds
} from './collections'
import { countedAll, fine, FULL_TURN, some } from './helpers'

/**
 * Told of each thing a paste made: of what kind, the copied one's id and the new one's
 *
 * @beta
 */
export type PasteTold = (kind: CollectionId, from: number, to: number) => void

/**
 * What a paste put down: the ids of each kind's new things. Every kind of the editor's own is there, empty where none
 * was made; a kind of the game's own is there, under `kind:` and its id, only where something of it was
 *
 * @beta
 */
export type Pasted = { [kind in BuiltInCollectionId]: number[] } & { [kind: `kind:${string}`]: number[] | undefined }

/** What a paste put down, before it is put down: nothing of any kind */
const nothingPasted = (): Pasted => Object.fromEntries(BUILT_IN_COLLECTIONS.map((kind) => [kind, []])) as unknown as Pasted

/** A clip's lists by collection, as the file keeps them */
const clipKept = (clip: MapClip) => clip as KeptByKind<{ id: number }[]>

/**
 * How many things a copy holds, of every kind
 *
 * @beta
 */
export const clipCount = (clip: MapClip): number => keptEntries(clipKept(clip)).reduce((sum, [, list]) => sum + list.length, 0)

/** A thing of a selection as the arrangements see it: of which kind, where it stands, and which way it faces where it does */
interface Arranged {
	kind: CollectionId
	id: number
	x: number
	z: number
	facing?: number
}

/**
 * Many things at once, of any kind: what the map's symmetry does again, copying and pasting, lining up, and moving
 * markers together. Made with the document, how each kind is written, and the areas whose things it puts down
 *
 * @beta
 */
export class BatchArea {
	constructor(
		/** The map document the area works on */
		readonly doc: MapDocument,
		private readonly writerOf: (kind: CollectionId) => CollectionWriter,
		private readonly objects: ObjectsArea,
		private readonly markers: MarkersArea,
		private readonly names: NamesArea
	) {}

	// ---- symmetry

	/**
	 * A place, and the places it is mirrored or turned to as the map's symmetry says (`symmetry`), each facing as it
	 * would there: the first is the place itself. Places that come out the same, at the middle, are one
	 */
	mirrors(at: Facing): Facing[] {
		const out: Facing[] = [at]
		for (const map of this.mirrorMaps()) {
			const there = map(at)
			if (out.some((other) => Math.hypot(other.x - there.x, other.z - there.z) < 0.01)) continue
			out.push(there)
		}
		return out
	}

	/**
	 * What the map's symmetry does to a place and the way it faces, a function for each place it is done again at (one
	 * for a mirror, three for the quarter turns): the place itself is not among them, nor are places made one
	 */
	mirrorMaps(): ((at: Facing) => Facing)[] {
		const { width, depth } = this.doc.map
		const cx = width / 2
		const cz = depth / 2
		const turned = (x: number, z: number, facing: number): Facing => ({ x, z, facing: (facing + Math.PI * 4) % (Math.PI * 2) })
		const flipX = ({ x, z, facing }: Facing) => turned(width - x, z, -facing)
		const flipZ = ({ x, z, facing }: Facing) => turned(x, depth - z, Math.PI - facing)
		const half = ({ x, z, facing }: Facing) => turned(width - x, depth - z, facing + Math.PI)
		// a quarter turn at a time around the middle: the way it faces turns with it
		const quarter =
			(k: number) =>
			({ x, z, facing }: Facing) => {
				let px = x - cx
				let pz = z - cz
				for (let i = 0; i < k; i++) [px, pz] = [-pz, px]
				return turned(cx + px, cz + pz, facing - (k * Math.PI) / 2)
			}
		switch (this.doc.symmetry) {
			case 'x':
				return [flipX]
			case 'z':
				return [flipZ]
			case 'both':
				return [flipX, flipZ, half]
			case 'half':
				return [half]
			case 'quarter':
				// a quarter turn takes a map that is not square off itself: half a turn there
				return width === depth ? [quarter(1), quarter(2), quarter(3)] : [half]
			default:
				return []
		}
	}

	/**
	 * How a thing is moved to where the map's symmetry puts it again (`mirrorMaps`, by its index): as a collection's
	 * `moved` takes it, its places, the way it faces and its shape (a rectangle on a quarter turn swaps its sides)
	 */
	mirrorMoving(index: number): Moving {
		const map = this.mirrorMaps()[index]
		// how far it turns: a mirror none, a half turn half, a quarter a quarter (what a rectangle's sides go by)
		const turn = -map({ x: 0, z: 0, facing: 0 }).facing
		return {
			place: (at) => {
				const { x, z } = map({ x: at.x, z: at.z, facing: 0 })
				return { x, z }
			},
			turn,
			scale: 1,
			facing: (facing) => map({ x: 0, z: 0, facing }).facing,
			size: (value) => value
		}
	}

	/**
	 * Copies of things where the map's symmetry puts them again, each as its kind is moved there (`mirrorMoving`): a
	 * light, an effect, a sound, a point, a region, a place of the mist, a path, whatever the collection. Inside the
	 * step being made (or one of its own). A copy that would stand where the thing or another copy does (at the middle)
	 * is not made. What was made, with the index of the symmetry's map each is at (RV100)
	 */
	mirrorItems(kind: CollectionId, ids: Iterable<number>): { id: number; index: number }[] {
		const maps = this.mirrorMaps()
		if (!maps.length) return []
		const collection = this.doc.collections.get(kind)
		const items = this.chosen(collection, ids)
		const writer = this.writerOf(kind)
		const made: { id: number; index: number }[] = []
		const same = <T extends Vec2>(at: T): T => at
		this.doc.run(`Mirror ${collection.words.many}`, () => {
			for (const item of items) {
				const at = collection.placeOf(item)
				const taken: Vec2[] = at ? [at] : []
				maps.forEach((_map, index) => {
					const moving = this.mirrorMoving(index)
					const there = at && moving.place(at)
					if (there && taken.some((other) => Math.hypot(other.x - there.x, other.z - there.z) < 0.01)) return
					if (there) taken.push(there)
					// a copy as it is moved there, without the name: a kind that has to have one is given its own
					const { name: _, ...unnamed } = { ...structuredClone(item), ...collection.moved(item, moving) } as { id: number; name?: string }
					const id = writer.add(unnamed, same)
					if (id !== undefined) made.push({ id, index })
				})
			}
			this.doc.changed()
		})
		return made
	}

	/**
	 * The things that stand where the map's symmetry puts the ones of these ids again, and are not among them: of the
	 * same kind (an object of the same type, a doodad of the same model), within half a cell, each found once. What
	 * "move the mirrors too" moves with a drag (RV100), by its kind, as it is now, and the index of the map it is at
	 */
	counterpartsOf(ids: SelectionIds): { kind: CollectionId; item: { id: number }; index: number }[] {
		const maps = this.mirrorMaps()
		if (!maps.length) return []
		const out: { kind: CollectionId; item: { id: number }; index: number }[] = []
		const chosen = this.chosenByKind(ids)
		const taken = new Set(chosen.flatMap(([collection, items]) => items.map((item) => `${collection.id}:${item.id}`)))
		// what tells two things of one kind apart, besides the place
		const sort = (item: object): unknown => ('type' in item ? item.type : 'model' in item ? item.model : undefined)
		for (const [collection, items] of chosen) {
			const all = collection.list(this.doc.map) as { id: number }[]
			for (const item of items) {
				const at = collection.placeOf(item)
				if (!at) continue
				maps.forEach((_, index) => {
					const there = this.mirrorMoving(index).place(at)
					const found = all.find((other) => {
						const place = collection.placeOf(other)
						return (
							!!place &&
							!taken.has(`${collection.id}:${other.id}`) &&
							sort(other) === sort(item) &&
							Math.hypot(place.x - there.x, place.z - there.z) <= 0.5
						)
					})
					if (!found) return
					taken.add(`${collection.id}:${found.id}`)
					out.push({ kind: collection.id, item: structuredClone(found), index })
				})
			}
		}
		return out
	}

	/** Puts a unit type down, and again where the map's symmetry says, as one step. Returns what fitted */
	placeMirrored(type: string, owner: PlayerId, at: Vec2, facing = 0, looks: { look?: string; scale?: number } = {}): MapObject[] {
		return this.doc.run(`Place ${this.doc.registry.units.has(type) ? this.doc.registry.unit(type).name : type}`, () =>
			this.mirrors({ ...at, facing }).flatMap((mirror) => this.objects.place(type, owner, mirror, mirror.facing, looks) ?? [])
		)
	}

	/**
	 * Lays a wall along a drag (`wallLine`): a piece of the type on each cell from one end to the other, as one step,
	 * leaving out the cells it does not fit on. The world shapes each piece by its neighbours (`wallsPack`). Returns what
	 * fitted @beta
	 */
	placeWall(type: string, owner: PlayerId, from: Vec2, to: Vec2): MapObject[] {
		return this.doc.run(`Lay ${this.doc.registry.units.has(type) ? this.doc.registry.unit(type).name : type}`, () =>
			wallLine(from, to).flatMap((cell) => this.objects.place(type, owner, cell, 0) ?? [])
		)
	}

	/** Puts a doodad down, and again where the map's symmetry says, as one step */
	addDoodadMirrored(model: string, at: Vec2, options: Partial<Omit<MapDoodad, 'id' | 'model' | 'x' | 'z'>> = {}): MapDoodad[] {
		return this.doc.run(`Put down ${model.slice(model.lastIndexOf('/') + 1).replace(/\.glb$/i, '')}`, () =>
			this.mirrors({ ...at, facing: options.yaw ?? 0 }).map((mirror) => this.markers.addDoodad(model, mirror, { ...options, yaw: mirror.facing }))
		)
	}

	/** The things of a kind among some ids, as the map has them: in the map's order */
	private chosen<T extends { id: number }>(collection: MapCollection<T>, ids: Iterable<number> | undefined): T[] {
		if (!ids) return []
		const wanted = new Set(ids)
		return wanted.size ? collection.list(this.doc.map).filter((item) => wanted.has(item.id)) : []
	}

	/** Each kind a selection holds, with its things as the map has them: the kinds in the registry's order */
	private chosenByKind(ids: SelectionIds): [MapCollection, { id: number }[]][] {
		const out: [MapCollection, { id: number }[]][] = []
		for (const [kind, of] of byCollectionEntries(ids)) {
			const collection = this.doc.collections.get(kind)
			const items = this.chosen(collection, of)
			if (items.length) out.push([collection, items])
		}
		return out
	}

	// ---- copying and arranging many

	/** What is selected, as plain data around its middle, to put down again elsewhere (`paste`) */
	copy(ids: SelectionIds): MapClip {
		return this.copied(ids).clip
	}

	/**
	 * What `copy` makes, with the middle it was taken around: the middle of what is copied, or a place given (a prefab
	 * written around where it was put down, a part of what was selected copied around the middle of all of it)
	 */
	copied(ids: SelectionIds, origin?: Vec2): { clip: MapClip; middle: Vec2 } {
		const clip: MapClip = { kind: 'v12-clip', objects: [], camps: [], regions: [], points: [], paths: [], doodads: [] }
		const chosen = this.chosenByKind(ids)
		const places = origin ? [] : chosen.flatMap(([collection, items]) => items.flatMap((item) => placesOfItem(collection, item)))
		const middle =
			origin ??
			(places.length
				? { x: places.reduce((sum, p) => sum + p.x, 0) / places.length, z: places.reduce((sum, p) => sum + p.z, 0) / places.length }
				: { x: 0, z: 0 })
		const around: Moving = {
			place: (at) => ({ x: fine(at.x - middle.x), z: fine(at.z - middle.z) }),
			turn: 0,
			scale: 1,
			facing: (facing) => facing,
			size: (value) => value
		}
		for (const [collection, items] of chosen)
			keepIn(
				clipKept(clip),
				collection.id,
				structuredClone(items).map((item) => ({ ...item, ...collection.moved(item, around) }))
			)
		return { clip, middle }
	}

	/**
	 * Copies of whatever is selected, of every kind, a little to the side of the originals (a cell, or past the widest
	 * footprint among them), as one step: the same in everything but the place and the name. Returns the copies by kind
	 */
	duplicateAll(ids: SelectionIds): Pasted {
		const { clip, middle } = this.copied(ids)
		if (!clipCount(clip)) return nothingPasted()
		let offset = 1
		for (const object of clip.objects) {
			const def = this.doc.registry.units.has(object.type) ? this.doc.registry.unit(object.type) : undefined
			offset = Math.max(offset, def?.footprint ? Math.max(def.footprint.w, def.footprint.d) + 1 : 1.5)
		}
		const count = clipCount(clip)
		return this.paste(clip, { x: middle.x + offset, z: middle.z + offset }, undefined, `Copy ${count === 1 ? 'a thing' : `${count} things`}`)
	}

	/**
	 * Puts what was copied down with its middle at a point, as one step: new ids, names of their own where the copied
	 * names are taken. What does not fit or is not of this game is left out. Returns what was put down, by kind
	 */
	paste(clip: MapClip, at: Vec2, told?: PasteTold, label?: string): Pasted {
		const made = nothingPasted()
		const place = <T extends Vec2>(p: T): T => ({ ...p, x: p.x + at.x, z: p.z + at.z })
		const count = clipCount(clip)
		this.doc.run(label ?? `Paste ${count === 1 ? 'a copy' : `${count} copies`}`, () => {
			for (const [kind, list] of keptEntries(clipKept(clip))) {
				const writer = this.writerOf(kind)
				for (const copied of list) {
					const id = writer.add(copied, place)
					if (id === undefined) continue
					;((made as ByCollection<number[]>)[kind] ??= []).push(id)
					told?.(kind, copied.id, id)
				}
			}
		})
		return made
	}

	/**
	 * The things of a selection that stand at one place (`MapCollection.stands`), and which way each faces where it
	 * does: what is lined up, faced, spread and randomised
	 */
	private arranged(ids: SelectionIds): Arranged[] {
		const out: Arranged[] = []
		for (const [collection, items] of this.chosenByKind(ids)) {
			if (!collection.stands) continue
			for (const item of items) {
				const at = collection.placeOf(item)
				if (at) out.push({ kind: collection.id, id: item.id, x: at.x, z: at.z, facing: collection.facingOf?.(item) })
			}
		}
		return out
	}

	/**
	 * Puts what stands at one place in a line where they stand on average, or spreads them evenly between the first
	 * and the last, along x or z, as one step. Objects that would not fit stay where they are
	 */
	arrange(ids: SelectionIds, how: Arrangement): void {
		const items = this.arranged(ids)
		if (items.length < 2) return
		const axis = how === 'alignX' || how === 'spreadX' ? 'x' : 'z'
		// aligning along x puts them on one line of x: the same z
		const across = axis === 'x' ? 'z' : 'x'
		const moved = items.map((item) => ({ ...item }))
		if (how.startsWith('align')) {
			const middle = items.reduce((sum, item) => sum + item[across], 0) / items.length
			for (const item of moved) item[across] = fine(middle)
		} else {
			const sorted = [...moved].sort((a, b) => a[axis] - b[axis])
			const first = sorted[0][axis]
			const gap = (sorted[sorted.length - 1][axis] - first) / (sorted.length - 1)
			sorted.forEach((item, i) => (item[axis] = fine(first + gap * i)))
		}
		const name = { alignX: 'Line up along x', alignZ: 'Line up along z', spreadX: 'Spread out along x', spreadZ: 'Spread out along z' }[how]
		this.doc.run(name, () => this.moveArranged(moved))
	}

	/** Moves the things of a selection to where each is said to be now: inside `run`. The objects together, so that they make room for each other */
	private moveArranged(moved: readonly Arranged[]): void {
		this.objects.moveObjects(moved.filter((item) => item.kind === 'objects'))
		for (const item of moved) if (item.kind !== 'objects') this.writerOf(item.kind).set(item.id, { x: item.x, z: item.z })
	}

	/** Turns the things of a selection each the way it is said to face now (camps face no way): inside `run` */
	private faceArranged(faced: readonly Arranged[]): void {
		for (const item of faced) {
			if (item.facing === undefined) continue
			const collection = this.doc.collections.get(item.kind)
			const thing = collection.faced && this.doc.collections.find(this.doc.map, collection, item.id)
			if (!thing) continue
			const facing = ((item.facing % FULL_TURN) + FULL_TURN) % FULL_TURN
			this.writerOf(item.kind).set(item.id, collection.faced!(thing, facing))
		}
		this.doc.changed()
	}

	/**
	 * Turns the things of a selection toward a point of the map (or away from it), each where it stands, as one step
	 * (FC3). Camps face no way. How many turned
	 *
	 * @beta
	 */
	faceToward(ids: SelectionIds, point: Vec2, away = false): number {
		const items = this.arranged(ids).filter((item) => item.facing !== undefined)
		if (!items.length) return 0
		const faced = items.map((item) => ({ ...item, facing: Math.atan2(point.x - item.x, point.z - item.z) + (away ? Math.PI : 0) }))
		this.doc.run(`Face ${some(items.length, 'thing')} ${away ? 'away from' : 'toward'} a point`, () => this.faceArranged(faced))
		return items.length
	}

	/**
	 * Turns the things of a selection along a path: each the way the path goes at its nearest point, as one step
	 * (FC3). Nothing for a path of fewer than two points. How many turned
	 *
	 * @beta
	 */
	faceAlong(ids: SelectionIds, pathId: number): number {
		const path = this.doc.map.paths.find((each) => each.id === pathId)
		if (!path || path.points.length < 2) return 0
		const line = new Path(path.points, path.width)
		const items = this.arranged(ids).filter((item) => item.facing !== undefined)
		if (!items.length) return 0
		const faced = items.map((item) => {
			const { along } = line.nearest(item)
			// the way the path goes there: from a little before to a little after
			const before = line.at(Math.max(along - 0.5, 0))
			const after = line.at(Math.min(along + 0.5, line.length))
			return { ...item, facing: Math.atan2(after.x - before.x, after.z - before.z) }
		})
		this.doc.run(`Face ${some(items.length, 'thing')} along ${path.name}`, () => this.faceArranged(faced))
		return items.length
	}

	/**
	 * Spreads the things of a selection evenly along the line from the two farthest apart, or round a circle through
	 * where they stand on average (each keeps its order round the middle), as one step (FC3). Objects that would not
	 * fit stay where they are. Nothing for fewer than three
	 *
	 * @beta
	 */
	spreadAlong(ids: SelectionIds, shape: SpreadShape): number {
		const items = this.arranged(ids)
		if (items.length < 3) return 0
		const moved = items.map((item) => ({ ...item }))
		if (shape === 'line') {
			// the two farthest apart are the ends; the rest go between them in the order they lie along
			let ends: [Arranged, Arranged] = [items[0], items[1]]
			let farthest = -1
			for (const a of items)
				for (const b of items) {
					const apart = Math.hypot(a.x - b.x, a.z - b.z)
					if (apart > farthest) {
						farthest = apart
						ends = [a, b]
					}
				}
			const [from, to] = ends
			const dx = to.x - from.x
			const dz = to.z - from.z
			const length = Math.hypot(dx, dz) || 1
			const along = (item: Arranged) => ((item.x - from.x) * dx + (item.z - from.z) * dz) / length
			const sorted = [...moved].sort((a, b) => along(a) - along(b))
			sorted.forEach((item, i) => {
				const t = i / (sorted.length - 1)
				item.x = fine(from.x + dx * t)
				item.z = fine(from.z + dz * t)
			})
		} else {
			const cx = items.reduce((sum, item) => sum + item.x, 0) / items.length
			const cz = items.reduce((sum, item) => sum + item.z, 0) / items.length
			const radius = Math.max(items.reduce((sum, item) => sum + Math.hypot(item.x - cx, item.z - cz), 0) / items.length, 0.5)
			const angle = (item: Arranged) => Math.atan2(item.x - cx, item.z - cz)
			const sorted = [...moved].sort((a, b) => angle(a) - angle(b))
			const start = angle(sorted[0])
			sorted.forEach((item, i) => {
				const a = start + (i / sorted.length) * Math.PI * 2
				item.x = fine(cx + Math.sin(a) * radius)
				item.z = fine(cz + Math.cos(a) * radius)
			})
		}
		this.doc.run(
			shape === 'line' ? `Spread ${some(items.length, 'thing')} along a line` : `Spread ${some(items.length, 'thing')} round a circle`,
			() => this.moveArranged(moved)
		)
		return items.length
	}

	/**
	 * Puts the things of a selection that were lifted off the ground back on it: doodads with a height of their own
	 * (`MapDoodad.y`), as one step (FC3). How many came down
	 *
	 * @beta
	 */
	snapToGround(ids: SelectionIds): number {
		const wanted = new Set(ids.doodads ?? [])
		const lifted = this.doc.map.doodads.filter((doodad) => wanted.has(doodad.id) && doodad.y !== undefined && doodad.y !== 0)
		if (!lifted.length) return 0
		this.doc.run(`Put ${some(lifted.length, 'doodad')} on the ground`, () => {
			for (const doodad of lifted) this.markers.setDoodad(doodad.id, { y: undefined })
		})
		return lifted.length
	}

	/**
	 * Copies of the things of a selection at the places the map's symmetry mirrors them to (`mirrors`), facing as
	 * they would there, as one step (FC3): of the kinds that are mirrored (`MapCollection.mirrored`: objects, whose
	 * and what they start as kept, camps, points and doodads), their names not kept. Nothing for a map with no
	 * symmetry. How many copies were made
	 *
	 * @beta
	 */
	mirrorSelection(ids: SelectionIds): number {
		if (this.doc.symmetry === 'none') return 0
		const chosen = this.chosenByKind(ids).filter(([collection]) => collection.mirrored)
		if (!chosen.length) return 0
		let made = 0
		const where = <T extends Vec2>(at: T): T => at
		this.doc.run('Mirror the selection', () => {
			for (const [collection, items] of chosen) {
				const writer = this.writerOf(collection.id)
				for (const item of items) {
					const at = collection.placeOf(item)
					if (!at) continue
					for (const mirror of this.mirrors({ x: at.x, z: at.z, facing: collection.facingOf?.(item) ?? 0 }).slice(1)) {
						// a copy where the mirror is, facing as it would there, without the name
						const { name: _, ...unnamed } = { ...structuredClone(item), x: mirror.x, z: mirror.z } as {
							id: number
							name?: string
							x: number
							z: number
						}
						const copy = collection.faced ? { ...unnamed, ...collection.faced(unnamed, mirror.facing) } : unnamed
						if (writer.add(copy, where) !== undefined) made++
					}
				}
			}
			this.doc.changed()
		})
		return made
	}

	/**
	 * Flips the things of a selection where they stand (EQ17): each put where the map's symmetry would put it again
	 * (the first of `mirrorMaps`: a mirror across x or z, half a turn, a quarter turn; across x on a map with none),
	 * facing as it would there, and the whole moved back so that its middle is where it was. What stands at one place
	 * (`MapCollection.stands`), as one step; objects that would not fit stay where they are. How many there were
	 *
	 * @beta
	 */
	flipInPlace(ids: SelectionIds): number {
		const items = this.arranged(ids)
		if (!items.length) return 0
		const { width } = this.doc.map
		const flip = this.mirrorMaps()[0] ?? (({ x, z, facing }: Facing): Facing => ({ x: width - x, z, facing: -facing }))
		const flipped = items.map((item) => ({ item, there: flip({ x: item.x, z: item.z, facing: item.facing ?? 0 }) }))
		const middle = (places: readonly Vec2[]) => ({
			x: places.reduce((sum, at) => sum + at.x, 0) / places.length,
			z: places.reduce((sum, at) => sum + at.z, 0) / places.length
		})
		const was = middle(items)
		const now = middle(flipped.map(({ there }) => there))
		const moved = flipped.map(({ item, there }) => ({
			...item,
			x: fine(there.x - now.x + was.x),
			z: fine(there.z - now.z + was.z),
			facing: item.facing === undefined ? undefined : there.facing
		}))
		this.doc.run(`Flip ${some(items.length, 'thing')} in place`, () => {
			this.moveArranged(moved)
			this.faceArranged(moved)
		})
		return items.length
	}

	/**
	 * Gives the things of a selection a turn and a size of their own each, at random within a range, as one step
	 * (FC3): `turn` is how far either way they may turn from where they face (π for any way), `size` how much bigger
	 * or smaller they may be, as a part of their size (0.1: within a tenth). What has a size of its own
	 * (`MapCollection.sized`: objects, doodads) is sized; camps are neither. `random` is the document's (`MapDocument.rng`) when left out. How
	 * many changed
	 *
	 * @beta
	 */
	randomise(ids: SelectionIds, range: { turn?: number; size?: number }, random: () => number = () => this.doc.rng.next()): number {
		const items = this.arranged(ids).filter((item) => item.facing !== undefined)
		if (!items.length || (!range.turn && !range.size)) return 0
		const turned = items.map((item) => ({ ...item, facing: item.facing! + (range.turn ? (random() * 2 - 1) * range.turn : 0) }))
		this.doc.run(`Randomise ${some(items.length, 'thing')}`, () => {
			if (range.turn) this.faceArranged(turned)
			if (range.size)
				for (const item of items) {
					const factor = 1 + (random() * 2 - 1) * range.size
					const collection = this.doc.collections.get(item.kind)
					const thing = collection.sized && this.doc.collections.find(this.doc.map, collection, item.id)
					if (thing) this.writerOf(item.kind).set(item.id, collection.sized!(thing, factor))
				}
			this.doc.changed()
		})
		return items.length
	}

	/**
	 * Copies of objects, each a little to the side of its original, as one operation: the same in everything but
	 * the place and, for what has one, the name. Returns the copies, without those there was no room for
	 */
	duplicate(ids: Iterable<number>): MapObject[] {
		const originals = this.objects.objectsOf(ids).filter((object) => this.doc.registry.units.has(object.type))
		return this.doc.run(`Copy ${some(originals.length, 'object')}`, () =>
			originals.flatMap((object) => {
				const def = this.doc.registry.unit(object.type)
				const offset = def.footprint ? Math.max(def.footprint.w, def.footprint.d) + 1 : 1.5
				const copy = this.objects.place(object.type, object.owner, { x: object.x + offset, z: object.z + offset }, object.facing, object)
				if (!copy) return []
				// whatever else it holds comes along: what a reader does not know, and what later items add
				const { id, x, z } = copy
				Object.assign(copy, structuredClone(object), { id, x, z })
				if (object.name) copy.name = this.names.freeName(object.name)
				return [copy]
			})
		)
	}

	// ---- what is not an object or a camp, moved together as a drag goes

	/**
	 * How the things of these ids are now, each a copy: what `transformMarkers` moves from. Objects and camps are left
	 * out: they stand in the game's world and are moved there (`moveObjects`, `moveCamp`), round its cells
	 */
	markersOf(ids: SelectionIds): MarkerPoses {
		return this.chosenByKind({ ...ids, objects: undefined, camps: undefined }).flatMap(([collection, items]) =>
			structuredClone(items).map((item) => ({ kind: collection.id, item }))
		)
	}

	/** Every place of the things a drag holds: their middles, their points, and every point of the paths */
	placesOf(poses: MarkerPoses): Vec2[] {
		return poses.flatMap(({ kind, item }) => placesOfItem(this.doc.collections.get(kind), item))
	}

	/**
	 * Moves, turns or resizes the things a drag holds around a point, all as one operation: where each of their
	 * places goes, they keep to each other as they were. `from` is how they were when the drag began, so that it can
	 * be asked again and again as the drag goes. A point turns with them; a rectangle stays along the map, and a
	 * quarter turn swaps its width and its depth
	 */
	transformMarkers(from: MarkerPoses, pivot: Vec2, change: Around, name?: string): void {
		const { dx = 0, dz = 0, turn = 0, scale = 1 } = change
		const cos = Math.cos(turn)
		const sin = Math.sin(turn)
		const moving: Moving = {
			place: (at) => {
				const x = (at.x - pivot.x) * scale
				const z = (at.z - pivot.z) * scale
				return { x: pivot.x + x * cos + z * sin + dx, z: pivot.z - x * sin + z * cos + dz }
			},
			turn,
			scale,
			facing: (facing) => facing + turn,
			size: (value) => value
		}
		const what = turn ? 'Turn' : scale !== 1 ? 'Resize' : 'Move'
		this.doc.run(name ?? `${what} ${countedAll(this.countsOf(from.map(({ kind }) => kind)))}`, () => {
			// the doodads all at once: one pass over the map's, however many are dragged
			const doodads = new Map<number, Partial<MapDoodad>>()
			for (const { kind, item } of from) {
				const moved = this.doc.collections.get(kind).moved(item, moving)
				if (kind === 'doodads') doodads.set(item.id, moved as Partial<MapDoodad>)
				else this.writerOf(kind).set(item.id, moved)
			}
			this.markers.setDoodads(doodads)
		})
	}

	/** How many there are of each kind among some, with the kind: for a step's name */
	countsOf(kinds: Iterable<CollectionId>): [MapCollection, number][] {
		const counts = new Map<CollectionId, number>()
		for (const kind of kinds) counts.set(kind, (counts.get(kind) ?? 0) + 1)
		return [...counts].map(([kind, count]) => [this.doc.collections.get(kind), count])
	}

	/**
	 * Moves what a selection holds by so far over the ground, every kind, as one operation (EQ5: the arrows): the
	 * objects all or none (none where one would not fit, and those the game has no type for stay, as a drag leaves them),
	 * the camps, and the rest by their places. False where the objects did not fit
	 *
	 * @beta
	 */
	moveBy(ids: SelectionIds, by: Vec2, name?: string): boolean {
		const objects = this.objects.objectsOf(ids.objects ?? []).filter((object) => this.doc.registry.units.has(object.type))
		const camps = [...(ids.camps ?? [])].flatMap((id) => this.objects.camp(id) ?? [])
		const markers = this.markersOf(ids)
		const counts = countedAll([
			[this.doc.collections.get('objects'), objects.length],
			[this.doc.collections.get('camps'), camps.length],
			...this.countsOf(markers.map(({ kind }) => kind))
		])
		return this.doc.run(name ?? `Move ${counts}`, () => {
			const moved = this.objects.moveObjects(objects.map((object) => ({ id: object.id, x: fine(object.x + by.x), z: fine(object.z + by.z) })))
			if (!moved) return false
			for (const camp of camps) this.objects.moveCamp(camp.id, { x: fine(camp.x + by.x), z: fine(camp.z + by.z) })
			if (markers.length) this.transformMarkers(markers, { x: 0, z: 0 }, { dx: by.x, dz: by.z })
			return true
		})
	}

	/** Takes away what a selection holds, of every kind, as one operation named by how many of each */
	removeSelected(ids: SelectionIds): void {
		const chosen = byCollectionEntries(ids).map(([kind, of]) => [kind, [...of]] as [CollectionId, number[]])
		this.doc.run(`Delete ${countedAll(chosen.map(([kind, of]) => [this.doc.collections.get(kind), of.length]))}`, () => {
			for (const [kind, of] of chosen) this.writerOf(kind).remove(of)
		})
	}
}

/** Every place of one thing: a path's points, or its one place */
function placesOfItem(collection: MapCollection, item: { id: number }): Vec2[] {
	if (collection.placesOf) return [...collection.placesOf(item)]
	const at = collection.placeOf(item)
	return at ? [at] : []
}
