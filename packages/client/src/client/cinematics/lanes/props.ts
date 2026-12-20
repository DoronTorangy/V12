import { type Clip, type Cut, type CutProp, defineLane, type EaseRegistry, groupFields, Path, type Vec2 } from '#client/client/cinematics/api'
import { bool, isObject, number, point, text } from '@v12-engine/engine'

/**
 * The props lane: models placed for the cinematic alone (a cart, a banner, a ship that sails in), each by a name of its
 * own (`prop`): the items of one name are one prop. The first places it (`model`, a model of the game's or a unit
 * type's id) where it starts (`where`: a point, or a unit's spot by its name), turned (`facing`, radians) and sized
 * (`scale`); an item moves it over its `for` seconds, by its `ease`, to a point (`to`) or along a path of the map
 * (`path`, from its start to its end, or the part `along` says), facing the way it goes unless it says a `facing`;
 * plays a clip of its model (`clip`, `loop`); or takes it away (`remove`). Where a prop is is worked out from the
 * items at any moment of the cinematic, so a seek puts it where it would be. Taken away when the cinematic is over
 */

/**
 * A clip of the props lane: places, moves, animates or removes a model placed for the cinematic alone
 *
 * @beta
 */
export interface PropsClip extends Clip {
	/** The prop's name: every item of one name is about one prop */
	prop: string
	/** What it is, on its first item: a model of the game's (its path) or a unit type's id */
	model?: string
	/** Where it is put, or where its move starts: a point, or a unit's spot by its name. Where the item before left it, when left out */
	where?: Vec2 | string
	/** Where it goes over the item's `for` seconds: a point, or a unit's spot by its name */
	to?: Vec2 | string
	/** Or a path of the map it goes along over the item's `for` seconds, by its name (`MapPath`) */
	path?: string
	/** The part of the path it goes along, its start and its end as shares of its length: all of it when left out */
	along?: [number, number]
	/** Which way it faces, in radians: the way it goes while it moves, as it was otherwise, when left out */
	facing?: number
	/** How big, times its model's size: 1 when left out */
	scale?: number
	/** A clip of its model played as the item starts: its name in the file, or a kind (`walk`, `attack`, `idle`...: what the model maps it to). A walk is played at the pace the prop moves */
	clip?: string
	/** The clip over and over: yes when left out */
	loop?: boolean
	/** Taken away as the item starts */
	remove?: boolean
}

/**
 * Where a prop is and which way it faces at a moment
 *
 * @beta
 */
export interface PropPose {
	/** Its place along the map's x axis, in cells */
	x: number
	/** Its place along the map's z axis, in cells */
	z: number
	/** The way it faces, in radians */
	facing: number
}

/**
 * What `propAt` asks of the map: a unit's spot by its name, a path's points by its name
 *
 * @beta
 */
export interface PropPlaces {
	/** Returns a unit's spot by its name, or `undefined` when it has none */
	unit(name: string): Vec2 | undefined
	/** Returns a path's points by its name, or `undefined` when it has none */
	path(name: string): readonly Vec2[] | undefined
	/** The registry that curves named by an item's `ease` are looked up in; linear when left out */
	eases?: EaseRegistry
}

/** The paths made of the maps' points, kept: sampled every frame, a path's lengths worked out once */
const PATHS = new WeakMap<readonly Vec2[], Path>()
const pathOf = (points: readonly Vec2[]) => {
	let path = PATHS.get(points)
	if (!path) PATHS.set(points, (path = new Path(points, 1)))
	return path
}

/**
 * Where a prop is at `t` seconds of the cinematic, from its items (one prop's, any order): nothing before its first
 * item, or where none says where it is
 *
 * @beta
 */
export function propAt(items: readonly PropsClip[], t: number, places: PropPlaces): PropPose | undefined {
	const spot = (at: Vec2 | string | undefined) => (typeof at === 'string' ? places.unit(at) : at)
	let pose: PropPose | undefined
	for (const item of [...items].sort((a, b) => a.at - b.at)) {
		if (item.at > t) break
		if (item.remove) {
			pose = undefined
			continue
		}
		const length = item.for ?? 0
		const share = length > 0 ? Math.min(Math.max((t - item.at) / length, 0), 1) : 1
		const done = (places.eases?.of(item.ease) ?? ((u: number) => u))(share)
		// along a path: where on it, whatever came before
		if (item.path !== undefined) {
			const points = places.path(item.path)
			if (!points?.length) continue
			const path = pathOf(points)
			const [from, to] = item.along ?? [0, 1]
			const there = path.at((from + (to - from) * done) * path.length)
			// facing the way it goes along it, back the other way where it goes back along it
			pose = { x: there.x, z: there.z, facing: item.facing ?? (to >= from ? there.facing : there.facing + Math.PI) }
			continue
		}
		const start = spot(item.where) ?? pose
		if (!start) continue
		const facing = item.facing ?? pose?.facing ?? 0
		pose = { x: start.x, z: start.z, facing }
		if (item.to === undefined) continue
		const end = spot(item.to)
		if (!end) continue
		const dx = end.x - start.x
		const dz = end.z - start.z
		pose = {
			x: start.x + dx * done,
			z: start.z + dz * done,
			facing: item.facing ?? (dx || dz ? Math.atan2(dx, dz) : facing)
		}
	}
	return pose
}

/** The props a cut has put up, by their names: put up or on their way */
const PLACED = new WeakMap<Cut, Map<string, { prop?: CutProp; gone?: boolean }>>()
const placedOf = (cut: Cut) => {
	let placed = PLACED.get(cut)
	if (!placed) PLACED.set(cut, (placed = new Map()))
	return placed
}

/** A cut's places for `propAt`: its units by name, the map's paths, its eases */
const placesOf = (cut: Cut): PropPlaces => ({
	unit: (name) => {
		const id = cut.entity(name)
		return id === undefined ? undefined : cut.stage.where(id)
	},
	path: (name) => cut.stage.path(name),
	eases: cut.eases
})

export const propsLane = defineLane<PropsClip>({
	kind: 'props',
	name: 'Props',
	read(item, what) {
		const out: PropsClip = { ...item, prop: text(item.prop, `${what}.prop`) }
		const place = (value: unknown, key: string) => (typeof value === 'string' ? value : point(value, `${what}.${key}`))
		if (item.model !== undefined) out.model = text(item.model, `${what}.model`)
		if (item.where !== undefined) out.where = place(item.where, 'where')
		if (item.to !== undefined) out.to = place(item.to, 'to')
		if (item.path !== undefined) out.path = text(item.path, `${what}.path`)
		if (item.along !== undefined) {
			if (!Array.isArray(item.along) || item.along.length !== 2)
				throw new Error(`${what}.along is the start and the end of the part of the path, [0, 1]`)
			out.along = [number(item.along[0], `${what}.along[0]`), number(item.along[1], `${what}.along[1]`)]
		}
		if (item.facing !== undefined) out.facing = number(item.facing, `${what}.facing`)
		if (item.scale !== undefined) out.scale = number(item.scale, `${what}.scale`)
		if (item.clip !== undefined) out.clip = text(item.clip, `${what}.clip`)
		if (item.loop !== undefined) out.loop = bool(item.loop, `${what}.loop`)
		if (item.remove !== undefined) out.remove = bool(item.remove, `${what}.remove`)
		if (item.to !== undefined && item.path !== undefined) throw new Error(`${what} goes to a point or along a path, not both`)
		if (isObject(item.where) && item.model === undefined && item.to === undefined && item.path === undefined && item.clip === undefined)
			throw new Error(`${what} says where the prop is and nothing it does: give it a model, a move or a clip`)
		return out
	},
	run(cut, item, from) {
		const placed = placedOf(cut)
		const own = placed.get(item.prop)
		if (item.remove) {
			own?.prop?.remove()
			if (own) own.gone = true
			placed.delete(item.prop)
			return
		}
		if (item.model !== undefined && !own) {
			const entry: { prop?: CutProp; gone?: boolean } = {}
			placed.set(item.prop, entry)
			// where its first item puts it: `sample` moves it on from there as the time goes
			const at = propAt([item], item.at, placesOf(cut)) ?? { x: 0, z: 0, facing: 0 }
			void cut.prop(item.model, at, { facing: at.facing, scale: item.scale, clip: item.clip, loop: item.loop ?? true }).then((prop) => {
				// taken away before it loaded
				if (entry.gone) prop?.remove()
				else entry.prop = prop
			})
			return
		}
		if (item.clip) own?.prop?.play(item.clip, item.loop ?? true, from > 0 ? { from } : undefined)
	},
	sample(cut, items, t) {
		const placed = PLACED.get(cut)
		if (!placed?.size) return
		const places = placesOf(cut)
		for (const [name, { prop }] of placed) {
			if (!prop) continue
			const pose = propAt(
				items.filter((item) => item.prop === name),
				t,
				places
			)
			if (pose) prop.place(pose, pose.facing)
		}
	},
	editor: {
		hint: 'Models placed for the cinematic alone, each by a name: put down, moved to a point or along a path of the map, a clip played, taken away',
		color: '#c49a5a',
		icon: 'model',
		fields: groupFields(
			[
				{ key: 'prop', kind: 'text', label: 'Prop', hint: 'Its name: the items of one name are one prop' },
				{ key: 'model', kind: 'text', label: 'Model', hint: 'A model of the game’s, or a unit type', optional: true },
				{ key: 'where', kind: 'point', label: 'Where', optional: true },
				{ key: 'to', kind: 'point', label: 'To', optional: true },
				{ key: 'path', kind: 'text', label: 'Path', hint: 'A path of the map it goes along over the item', optional: true },
				{ key: 'facing', kind: 'number', label: 'Facing', optional: true },
				{ key: 'scale', kind: 'number', label: 'Scale', optional: true },
				{
					key: 'clip',
					kind: 'clip',
					label: 'Clip',
					hint: 'A clip of the model, or a kind: idle, walk, attack, cast, channel, work, death, sleep',
					optional: true
				},
				{ key: 'remove', kind: 'toggle', label: 'Take away', optional: true },
				{ key: 'for', kind: 'seconds', label: 'For', optional: true }
			],
			{ Pose: ['facing', 'scale'] }
		),
		label: (item) =>
			`${item.prop}: ${item.remove ? 'away' : item.model ? `${item.model}` : item.path ? `along ${item.path}` : item.to ? 'moves' : (item.clip ?? '')}`
	}
})
