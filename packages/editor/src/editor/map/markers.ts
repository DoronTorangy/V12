import {
	type AreaShape,
	clamp,
	inShape,
	type MapCamera,
	type MapDoodad,
	type MapPath,
	type MapPoint,
	type MapRegion,
	type MapRegionCinematic,
	type PathProfile,
	blockByDoodads,
	shapeArea,
	type Vec2
} from '@v12-engine/engine'
import type { MapDocument } from './document'
import type { NamesArea } from './names'
import { type CollectionWriter, type Namer, REGION_COLORS } from './types'
import { assignFields, fine, fitShape, FULL_TURN, onMap, MAX_NAME, pathArea, pathChangeArea, some, union } from './helpers'

/** What a change to a path is called in the history, by what changed */
function pathChangeName(name: string, change: Partial<MapPath>): string {
	const keys = Object.keys(change)
	if (keys.length !== 1) return `Change ${name}`
	if ('points' in change) return `Move the points of ${name}`
	if ('width' in change) return `Set the width of ${name}`
	if ('paint' in change) return change.paint === undefined ? `Stop painting under ${name}` : `Paint the ground under ${name}`
	if ('keepClear' in change) return change.keepClear ? `Keep ${name} clear` : `Let ${name} be built on`
	if ('profile' in change) return change.profile === undefined ? `Stop carving under ${name}` : `Carve the bed of ${name}`
	return `Colour ${name}`
}

/** How wide a new path is, and how narrow and wide one can be, in cells */
const DEFAULT_PATH_WIDTH = 2
const MIN_PATH_WIDTH = 0.5
const MAX_PATH_WIDTH = 32
/** How deep a path's bed may be, and how wide its banks, in the heights' units and cells */
const MAX_PROFILE_DEPTH = 8
const MAX_PROFILE_BANKS = 16

/** A path's profile as it may be: its width within a path's, its depth and banks not below nothing, its own fields alone */
function fitProfile(profile: PathProfile): PathProfile {
	const out: PathProfile = {}
	if (profile.width !== undefined) out.width = fine(clamp(profile.width, MIN_PATH_WIDTH, MAX_PATH_WIDTH))
	if (profile.depth !== undefined) out.depth = fine(clamp(profile.depth, 0, MAX_PROFILE_DEPTH))
	if (profile.ground !== undefined) out.ground = profile.ground
	if (profile.banks !== undefined) out.banks = fine(clamp(profile.banks, 0, MAX_PROFILE_BANKS))
	if (profile.water) out.water = true
	return out
}

/** The smallest a region is across, in cells */

/** How much ground a shape covers */
const shapeSize = (shape: AreaShape) => shapeArea(shape)

/**
 * What the rules know by name or the map is dressed with: cameras, regions, points, paths and doodads
 *
 * @beta
 */
export class MarkersArea {
	constructor(
		/** The map document the area works on */
		readonly doc: MapDocument,
		private readonly names: NamesArea
	) {}

	// ---- cameras

	/** The camera with that id, or `undefined` when the map has none */
	camera(id: number): MapCamera | undefined {
		return this.doc.map.cameras.find((camera) => camera.id === id)
	}

	/** Why a camera cannot be called a name: cameras are known by their names, one each. Null when it can */
	whyNotCameraName(id: number | undefined, name: string): string | null {
		if (!name || name !== name.trim()) return 'A name has a letter at least, and no spaces around it'
		if (name.length > MAX_NAME) return `A name is at most ${MAX_NAME} letters`
		if (this.doc.map.cameras.some((camera) => camera.name === name && camera.id !== id)) return `There is a camera called "${name}" already`
		return null
	}

	/** Saves a view under a name (`MapCamera`): `camera-1` and so on when none is given. Null when that name is taken */
	addCamera(pose: Omit<MapCamera, 'id' | 'name'>, name?: string): MapCamera | null {
		let named = name
		if (named === undefined) for (let n = 1; !named || this.doc.map.cameras.some((camera) => camera.name === named); n++) named = `camera-${n}`
		if (this.whyNotCameraName(undefined, named)) return null
		const camera: MapCamera = { id: this.doc.ids.next('cameras'), name: named, ...this.finePose(pose) }
		this.doc.run(`Save the view ${named}`, () => {
			this.doc.history.touch('cameras', camera.id, undefined)
			this.doc.map.cameras = [...this.doc.map.cameras, camera]
			this.doc.changed()
		})
		return camera
	}

	private finePose(pose: Omit<MapCamera, 'id' | 'name'>): Omit<MapCamera, 'id' | 'name'> {
		const { width, depth } = this.doc.map
		return {
			x: fine(clamp(pose.x, 0, width)),
			z: fine(clamp(pose.z, 0, depth)),
			distance: fine(Math.max(pose.distance, 1)),
			yaw: Math.round(pose.yaw * 1000) / 1000,
			pitch: Math.round(pose.pitch * 1000) / 1000
		}
	}

	/** Changes a camera: the view it saves, or its name, which the players whose view starts at it follow. Returns why not, or null */
	setCamera(id: number, change: Partial<Omit<MapCamera, 'id'>>): string | null {
		const camera = this.camera(id)
		if (!camera) return 'There is no such camera'
		if (change.name !== undefined && change.name !== camera.name) {
			const refusal = this.whyNotCameraName(id, change.name)
			if (refusal) return refusal
		}
		this.doc.run(change.name && change.name !== camera.name ? `Call ${camera.name} ${change.name}` : `Change the view ${camera.name}`, () => {
			this.doc.history.touch('cameras', id, camera)
			const { name = camera.name, ...pose } = change
			const next: MapCamera = { ...camera, name, ...this.finePose({ ...camera, ...pose }) }
			this.doc.map.cameras = this.doc.map.cameras.map((other) => (other.id === id ? next : other))
			if (name !== camera.name) {
				for (const player of this.doc.map.players)
					if (player.camera === camera.name) {
						this.doc.history.touch('players', player.id, player)
						player.camera = name
					}
			}
			this.doc.changed()
		})
		return null
	}

	/** Takes a camera away; the views that started at it start at their players' starts */
	removeCamera(id: number): void {
		const camera = this.camera(id)
		if (!camera) return
		this.doc.run(`Delete the view ${camera.name}`, () => {
			this.doc.history.touch('cameras', id, camera)
			this.doc.map.cameras = this.doc.map.cameras.filter((other) => other.id !== id)
			for (const player of this.doc.map.players)
				if (player.camera === camera.name) {
					this.doc.history.touch('players', player.id, player)
					delete player.camera
				}
			this.doc.changed()
		})
	}

	// ---- regions

	/** The region with that id, or `undefined` when the map has none */
	region(id: number): MapRegion | undefined {
		return this.doc.map.regions.find((region) => region.id === id)
	}

	/** The region a point is in, the smallest when it is in several: what a click there picks */
	regionAt(point: Vec2): MapRegion | undefined {
		let best: MapRegion | undefined
		let bestSize = Infinity
		for (const region of this.doc.map.regions) {
			if (!inShape(region.shape, point)) continue
			const size = shapeSize(region.shape)
			if (size < bestSize) {
				best = region
				bestSize = size
			}
		}
		return best
	}

	/** Marks out a region, named `region-1` and so on when no name is given. Null when that name cannot be had */
	addRegion(shape: AreaShape, name?: string, cinematic?: MapRegionCinematic): MapRegion | null {
		const id = this.doc.ids.peek('regions')
		const named = name ?? this.names.freeName(cinematic ? 'cinematic-1' : 'region-1')
		if (this.names.whyNotName({ region: id }, named)) return null
		this.doc.ids.next('regions')
		const region: MapRegion = {
			id,
			name: named,
			shape: fitShape(this.doc.map, shape),
			color: REGION_COLORS[(id - 1) % REGION_COLORS.length],
			...(cinematic && { cinematic: { ...cinematic } })
		}
		return this.doc.run(`Mark out ${named}`, () => {
			this.doc.history.touch('regions', id, undefined)
			this.doc.map.regions.push(region)
			this.doc.changed()
			return region
		})
	}

	/** Moves a region, or makes it bigger or smaller, or of another shape */
	setRegionShape(id: number, shape: AreaShape): void {
		const region = this.region(id)
		if (!region) return
		const fitted = fitShape(this.doc.map, shape)
		const moved = fitted.kind === region.shape.kind && shapeSize(fitted) === shapeSize(region.shape)
		this.doc.run(`${moved ? 'Move' : 'Resize'} ${region.name}`, () => {
			this.doc.history.touch('regions', id, region)
			region.shape = fitted
			this.doc.changed()
		})
	}

	/** What a region is drawn in, in the editor */
	setRegionColor(id: number, color: [number, number, number]): void {
		const region = this.region(id)
		if (!region) return
		this.doc.run(`Colour ${region.name}`, () => {
			this.doc.history.touch('regions', id, region)
			region.color = color
			this.doc.changed()
		})
	}

	/**
	 * The cinematic a region plays (ED4): as a unit of a player first walks in, or as the game's code says (`play:
	 * 'code'`); none for nothing
	 */
	setRegionCinematic(id: number, cinematic: MapRegionCinematic | undefined): void {
		const region = this.region(id)
		if (!region) return
		this.doc.run(cinematic ? `${region.name} plays ${cinematic.id}` : `${region.name} plays no cinematic`, () => {
			this.doc.history.touch('regions', id, region)
			if (cinematic) region.cinematic = { ...cinematic }
			else delete region.cinematic
			this.doc.changed()
		})
	}

	/** Removes the regions with those ids, as one step of the history */
	removeRegions(ids: Iterable<number>): void {
		const wanted = new Set(ids)
		const gone = this.doc.map.regions.filter((region) => wanted.has(region.id))
		if (!gone.length) return
		this.doc.run(gone.length === 1 ? `Delete ${gone[0].name}` : `Delete ${some(gone.length, 'region')}`, () => {
			for (const region of gone) this.doc.history.touch('regions', region.id, region)
			this.doc.map.regions = this.doc.map.regions.filter((region) => !wanted.has(region.id))
			this.doc.changed()
		})
	}

	/**
	 * Moves a region, a point or a path to another place among those of its kind (master plan OC2): the order the panels
	 * and the Outliner list them in, kept with the map. One step to undo
	 */
	moveMarker(kind: 'regions' | 'points' | 'paths', from: number, to: number): void {
		const list = this.doc.map[kind] as { id: number; name: string }[]
		if (from === to || !list[from] || to < 0 || to >= list.length) return
		// the things as the map has them when the step is undone or done again, not as they were when it was made: an
		// undo of a change made after it puts back a copy of what was changed, and the list of then has the changed one
		const order = (ids: number[]) => () => {
			const now = this.doc.map[kind] as { id: number }[]
			const byId = new Map(now.map((item) => [item.id, item]))
			const wanted = new Set(ids)
			;(this.doc.map[kind] as unknown) = [...ids.flatMap((id) => byId.get(id) ?? []), ...now.filter((item) => !wanted.has(item.id))]
		}
		const before = list.map((item) => item.id)
		const after = [...before]
		after.splice(to, 0, ...after.splice(from, 1))
		this.doc.step({ name: `Move ${list[from].name}`, do: order(after), undo: order(before) })
	}

	// ---- points and paths

	/** The point with that id, or `undefined` when the map has none */
	point(id: number): MapPoint | undefined {
		return this.doc.map.points.find((point) => point.id === id)
	}

	/** The path with that id, or `undefined` when the map has none */
	path(id: number): MapPath | undefined {
		return this.doc.map.paths.find((path) => path.id === id)
	}

	/** Puts down a point, named `point-1` and so on when no name is given. Null when that name cannot be had */
	addPoint(at: Vec2, facing = 0, name?: string): MapPoint | null {
		const id = this.doc.ids.peek('points')
		const named = name ?? this.names.freeName('point-1')
		if (this.names.whyNotName({ point: id }, named)) return null
		this.doc.ids.next('points')
		const point: MapPoint = {
			id,
			name: named,
			...onMap(this.doc.map, at),
			facing: fine(facing),
			color: REGION_COLORS[(id + 2) % REGION_COLORS.length]
		}
		return this.doc.run(`Put down ${named}`, () => {
			this.doc.history.touch('points', id, undefined)
			this.doc.map.points.push(point)
			this.doc.changed()
			return point
		})
	}

	/** Moves a point, turns it, or colours it */
	setPoint(id: number, change: Partial<Pick<MapPoint, 'x' | 'z' | 'facing' | 'color'>>): void {
		const point = this.point(id)
		if (!point) return
		const at = onMap(this.doc.map, { x: change.x ?? point.x, z: change.z ?? point.z })
		const what = change.color ? 'Colour' : change.facing !== undefined && change.x === undefined && change.z === undefined ? 'Turn' : 'Move'
		this.doc.run(`${what} ${point.name}`, () => {
			this.doc.history.touch('points', id, point)
			Object.assign(point, at)
			if (change.facing !== undefined) point.facing = fine(((change.facing % FULL_TURN) + FULL_TURN) % FULL_TURN)
			if (change.color) point.color = change.color
			this.doc.changed()
		})
	}

	/** Removes the points with those ids, as one step of the history */
	removePoints(ids: Iterable<number>): void {
		const wanted = new Set(ids)
		const gone = this.doc.map.points.filter((point) => wanted.has(point.id))
		if (!gone.length) return
		this.doc.run(gone.length === 1 ? `Delete ${gone[0].name}` : `Delete ${some(gone.length, 'point')}`, () => {
			for (const point of gone) this.doc.history.touch('points', point.id, point)
			this.doc.map.points = this.doc.map.points.filter((point) => !wanted.has(point.id))
			this.doc.changed()
		})
	}

	// ---- doodads

	/** The doodad with that id, or `undefined` when the map has none */
	doodad(id: number): MapDoodad | undefined {
		return this.doc.map.doodads.find((doodad) => doodad.id === id)
	}

	/**
	 * Puts down scenery (`MapDoodad`): a model, facing a way, as big as it was made. `radius` is how far around it blocks,
	 * when it is told to (`blocks`): the editor gives it from the size of the model
	 */
	addDoodad(model: string, at: Vec2, options: Partial<Omit<MapDoodad, 'id' | 'model' | 'x' | 'z'>> = {}): MapDoodad {
		const { width, depth } = this.doc.map
		const doodad: MapDoodad = {
			id: this.doc.ids.next('doodads'),
			model,
			x: fine(clamp(at.x, 0, width)),
			z: fine(clamp(at.z, 0, depth)),
			yaw: 0,
			scale: [1, 1, 1],
			...structuredClone(options)
		}
		this.doc.run(`Put down ${model.slice(model.lastIndexOf('/') + 1).replace(/\.glb$/i, '')}`, () => {
			this.doc.history.touch('doodads', doodad.id, undefined)
			this.doc.map.doodads = [...this.doc.map.doodads, doodad]
			this.doodadsChanged(doodad)
		})
		return doodad
	}

	/**
	 * Changes a doodad: where it is and how high, how it is turned and leans, how big it is each way, its tint, what it
	 * blocks. What is given as `undefined` goes back to none
	 */
	setDoodad(id: number, change: Partial<Omit<MapDoodad, 'id'>>, name = 'Change a doodad'): void {
		if (this.doodad(id)) this.setDoodads(new Map([[id, change]]), name)
	}

	/**
	 * Changes many doodads at once, as `setDoodad` changes one: a drag of hundreds goes over the map's doodads once,
	 * not once for each, and works out what they block once
	 */
	setDoodads(changes: ReadonlyMap<number, Partial<Omit<MapDoodad, 'id'>>>, name = 'Change doodads'): void {
		if (!changes.size) return
		const { width, depth } = this.doc.map
		this.doc.run(name, () => {
			const changed: MapDoodad[] = []
			this.doc.map.doodads = this.doc.map.doodads.map((doodad) => {
				const change = changes.get(doodad.id)
				if (!change) return doodad
				this.doc.history.touch('doodads', doodad.id, doodad)
				const next: MapDoodad = { ...doodad, ...structuredClone(change) }
				for (const key of Object.keys(next) as (keyof MapDoodad)[]) if (next[key] === undefined) delete next[key]
				next.x = fine(clamp(next.x, 0, width))
				next.z = fine(clamp(next.z, 0, depth))
				next.scale = next.scale.map((s) => Math.max(fine(s), 0.01)) as [number, number, number]
				if (next.radius !== undefined) next.radius = Math.max(fine(next.radius), 0)
				changed.push(doodad, next)
				return next
			})
			this.doodadsChanged(...changed)
		})
	}

	/**
	 * Doodads given another model (Replace with, FB4): each stays where it is, turned and sized as it was. One step to
	 * undo. How many were
	 *
	 * @beta
	 */
	replaceModel(ids: Iterable<number>, model: string): number {
		const wanted = new Set(ids)
		const doodads = this.doc.map.doodads.filter((doodad) => wanted.has(doodad.id) && doodad.model !== model)
		if (!doodads.length) return 0
		this.doc.run(`Replace ${doodads.length === 1 ? 'a doodad' : `${doodads.length} doodads`} with ${model.slice(model.lastIndexOf('/') + 1)}`, () => {
			const changed = new Map(doodads.map((doodad) => [doodad.id, { ...doodad, model }]))
			for (const doodad of doodads) this.doc.history.touch('doodads', doodad.id, doodad)
			this.doc.map.doodads = this.doc.map.doodads.map((doodad) => changed.get(doodad.id) ?? doodad)
			for (const doodad of doodads) this.doodadsChanged(doodad, changed.get(doodad.id)!)
		})
		return doodads.length
	}

	/** Removes the doodads with those ids, as one step of the history */
	removeDoodads(ids: Iterable<number>): void {
		const wanted = new Set(ids)
		const gone = this.doc.map.doodads.filter((doodad) => wanted.has(doodad.id))
		if (!gone.length) return
		this.doc.run(`Delete ${some(gone.length, 'doodad')}`, () => {
			for (const doodad of gone) this.doc.history.touch('doodads', doodad.id, doodad)
			this.doc.map.doodads = this.doc.map.doodads.filter((doodad) => !wanted.has(doodad.id))
			this.doodadsChanged(...gone)
		})
	}

	/** After doodads changed: what they block is the terrain's again, when any of them blocks */
	private doodadsChanged(...changed: MapDoodad[]): void {
		// a bridge raises the ground it is walked on: all of it worked out again
		if (changed.some((doodad) => doodad.bridge)) this.doc.groundChanged()
		else if (changed.some((doodad) => doodad.blocks || doodad.gate)) blockByDoodads(this.doc.map, this.doc.terrain)
		this.doc.changed('doodads')
	}

	/** Starts a path at its first points, named `path-1` and so on when no name is given. Null when that name cannot be had */
	addPath(points: Vec2[], name?: string, width = DEFAULT_PATH_WIDTH): MapPath | null {
		const id = this.doc.ids.peek('paths')
		const named = name ?? this.names.freeName('path-1')
		if (!points.length || this.names.whyNotName({ path: id }, named)) return null
		this.doc.ids.next('paths')
		const path: MapPath = {
			id,
			name: named,
			points: points.map((point) => onMap(this.doc.map, point)),
			width,
			color: REGION_COLORS[(id + 4) % REGION_COLORS.length]
		}
		return this.doc.run(`Start ${named}`, () => {
			this.doc.history.touch('paths', id, undefined)
			this.doc.map.paths.push(path)
			this.doc.changed()
			return path
		})
	}

	/**
	 * Changes a path: its points (moved, added, taken away, turned round), how wide it is, what it paints, whether it
	 * keeps buildings off, and the bed it carves (`profile`: given whole, or nothing for none). A path that paints or
	 * carves the ground has it worked out again where it was and where it is; a point of it dragged, around that point
	 */
	setPath(id: number, change: Partial<Pick<MapPath, 'points' | 'width' | 'paint' | 'keepClear' | 'color' | 'profile'>>, name?: string): void {
		const path = this.path(id)
		if (!path) return
		if (change.points && !change.points.length) return
		this.doc.run(name ?? pathChangeName(path.name, change), () => {
			this.doc.history.touch('paths', id, path)
			const before = structuredClone(path)
			if (change.points) path.points = change.points.map((point) => onMap(this.doc.map, point))
			if (change.width !== undefined) path.width = fine(clamp(change.width, MIN_PATH_WIDTH, MAX_PATH_WIDTH))
			if ('paint' in change) {
				if (change.paint === undefined) delete path.paint
				else path.paint = change.paint
			}
			if ('keepClear' in change) {
				if (change.keepClear) path.keepClear = true
				else delete path.keepClear
			}
			if (change.color) path.color = change.color
			if ('profile' in change) {
				if (change.profile === undefined) delete path.profile
				else path.profile = fitProfile(change.profile)
			}
			// where it was and where it is
			const area = pathChangeArea(before, path)
			if (area) this.doc.groundChanged(area)
			this.doc.changed()
		})
	}

	/** Turns a path round: its last point is its first */
	reversePath(id: number): void {
		const path = this.path(id)
		if (path) this.setPath(id, { points: [...path.points].reverse() }, `Reverse ${path.name}`)
	}

	/** Removes the paths with those ids, as one step of the history */
	removePaths(ids: Iterable<number>): void {
		const wanted = new Set(ids)
		const gone = this.doc.map.paths.filter((path) => wanted.has(path.id))
		if (!gone.length) return
		this.doc.run(gone.length === 1 ? `Delete ${gone[0].name}` : `Delete ${some(gone.length, 'path')}`, () => {
			for (const path of gone) this.doc.history.touch('paths', path.id, path)
			this.doc.map.paths = this.doc.map.paths.filter((path) => !wanted.has(path.id))
			const painting = gone.filter((path) => path.paint !== undefined || path.profile)
			if (painting.length) this.doc.groundChanged(painting.map((path) => pathArea(path)).reduce((all, area) => union(all, area)))
			this.doc.changed()
		})
	}

	/** How regions, points, paths and doodads are written (`CollectionWriter`) */
	writer(kind: 'regions' | 'points' | 'paths' | 'doodads', named: Namer): CollectionWriter {
		switch (kind) {
			case 'regions':
				return {
					add: (item, place) => {
						const copied = item as MapRegion
						const region = this.addRegion(place(copied.shape), this.names.freeName(copied.name))
						if (!region) return undefined
						if (copied.color || copied.data) this.doc.history.touch('regions', region.id, region)
						if (copied.color) region.color = [...copied.color]
						if (copied.data) region.data = structuredClone(copied.data)
						return region.id
					},
					set: (id, change) => {
						const { shape, ...rest } = change as Partial<MapRegion>
						if (shape) this.setRegionShape(id, shape)
						const region = this.region(id)
						if (!region || !Object.keys(rest).length) return
						this.doc.history.touch('regions', id, region)
						assignFields(region, rest)
					},
					remove: (ids) => this.removeRegions(ids)
				}
			case 'points':
				return {
					add: (item, place) => {
						const copied = item as MapPoint
						return this.addPoint(place(copied), copied.facing, copied.name ? this.names.freeName(copied.name) : undefined)?.id
					},
					set: (id, change) => this.setPoint(id, change),
					remove: (ids) => this.removePoints(ids)
				}
			case 'paths':
				return {
					add: (item, place) => {
						const copied = item as MapPath
						const path = this.addPath(copied.points.map(place), this.names.freeName(copied.name), copied.width)
						if (!path) return undefined
						const { paint, keepClear, color, profile } = copied
						if (paint !== undefined || keepClear !== undefined || color || profile)
							this.setPath(path.id, { paint, keepClear, color, ...(profile && { profile: structuredClone(profile) }) })
						return path.id
					},
					set: (id, change) => this.setPath(id, change),
					remove: (ids) => this.removePaths(ids)
				}
			case 'doodads':
				return {
					add: (item, place) => {
						const copied = item as MapDoodad
						const { id: _, model, x: __, z: ___, ...rest } = named(copied)
						return this.addDoodad(model, place(copied), rest).id
					},
					set: (id, change) => this.setDoodad(id, change),
					remove: (ids) => this.removeDoodads(ids)
				}
		}
	}
}
