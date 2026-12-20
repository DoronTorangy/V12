import type { Entity, EntityId } from './entity'
import type { Vec2 } from './math'
import type { Navigation } from './navigation/navigation'
import type { Registry } from './registry'
import type { World } from './world'
import { cos, hypot, sin } from './exactMath'

const GAP = 0.35

/**
 * What a formation lays units out with: the group, where it is sent, the way there, and the room each unit takes.
 * Points are in the world; `right` and `forward` are the formation's own axes, each a unit long, for a shape that is
 * drawn facing the way of travel: a place `right * x + forward * z` from the target
 *
 * @beta
 */
export interface FormationContext {
	/** The world the formation is laid out in */
	readonly world: World
	/** The units laid out: those that walk, or those that fly, apart */
	readonly units: readonly Entity[]
	/** Where the units are sent */
	readonly target: Vec2
	/** The navigation they go on, to find where they can stand */
	readonly nav: Navigation
	/** The middle of where the units are */
	readonly centre: Vec2
	/** The way from where they are to the target, a unit long (forward, where they face at the end) */
	readonly forward: Vec2
	/** To the right of `forward`, a unit long */
	readonly right: Vec2
	/**
	 * Whether the player turned the formation by hand (a right-click dragged: `OrderInit.facing`): `forward` is then
	 * the way they dragged, not the way of travel, and a formation that keeps a group's own shape lays it out anew
	 */
	readonly turned: boolean
	/** Room a unit takes: twice the biggest radius among them, and a gap of `FORMATION_GAP` */
	readonly spacing: number
	/** A point in the world, `x` to the right of the target and `z` forward of it */
	place(x: number, z: number): Vec2
	/** The nearest point a unit can stand on, or the target where there is none within 4 */
	snap(point: Vec2): Vec2
}

/**
 * How units ordered to a point together are laid out around it (`OrderInit.formation`, `RuleSettings.movement.formation`): a
 * shape, which the engine fits the units to, or the places themselves. The engine's own are `rows`, `circle`,
 * `square` and `none` (`coreFormations`); a game adds its own (`Rules.formations`), and changes any laid out
 * with the `formation` hook
 *
 * @beta
 */
export interface FormationDef {
	/** The formation's id, which an order names it by */
	id: string
	/** What the player sees it called */
	name: string
	/**
	 * The shape, as `count` places `spacing` apart, in the formation's own space: `x` to the right, `z` forward, the
	 * first places at the front. Units are fitted to them so that their ways cross as little as can be
	 * (`fitToPlaces`): those ahead to the places at the front
	 */
	shape?(count: number, spacing: number, context: FormationContext): Vec2[]
	/**
	 * The places themselves, by the unit's id, when the shape is not enough: one that goes by who the units are, or
	 * where they stand. A unit given none goes to the target itself. Over `shape` where both are given
	 */
	points?(context: FormationContext): Map<EntityId, Vec2>
}

/**
 * The gap between two units standing next to each other in a formation
 *
 * @beta
 */
export const FORMATION_GAP = GAP

/** The places of a shape in the world, each snapped onto where a unit can stand */
function placed(context: FormationContext, shape: readonly Vec2[]): Vec2[] {
	return shape.map(({ x, z }) => context.snap(context.place(x, z)))
}

/**
 * Fits units to places so that their ways cross as little as can be: the places in order, the front first, each to
 * the unit nearest it, measured from where the group is to where it goes (the unit's place in the group against the
 * place's in the formation). A unit left without a place goes to the target
 *
 * @beta
 */
export function fitToPlaces(context: FormationContext, places: readonly Vec2[]): Map<EntityId, Vec2> {
	const { units, centre, target } = context
	const points = new Map<EntityId, Vec2>()
	const left = [...units].sort((a, b) => a.id - b.id)
	for (const place of places) {
		if (left.length === 0) break
		const px = place.x - target.x
		const pz = place.z - target.z
		let nearest = 0
		let best = Infinity
		for (let i = 0; i < left.length; i++) {
			const unit = left[i]
			const d = hypot(unit.pos.x - centre.x - px, unit.pos.z - centre.z - pz)
			if (d < best) {
				best = d
				nearest = i
			}
		}
		points.set(left[nearest].id, place)
		left.splice(nearest, 1)
	}
	for (const unit of left) points.set(unit.id, target)
	return points
}

/**
 * The engine's usual formation: a tight group keeps its shape as it is, and a scattered one lines up in rows across
 * the way of travel, as many across as there are rows, the units ahead in the front rows
 *
 * @beta
 */
export const rowsFormation: FormationDef = {
	id: 'rows',
	name: 'Rows',
	points(context) {
		const { units, target, centre, spacing, forward, right, snap } = context
		const points = new Map<EntityId, Vec2>()
		let spread = 0
		for (const unit of units) spread = Math.max(spread, hypot(unit.pos.x - centre.x, unit.pos.z - centre.z))
		const travel = hypot(target.x - centre.x, target.z - centre.z)
		const compact = spacing * Math.sqrt(units.length)
		if (spread <= compact && travel > spread && !context.turned) {
			for (const unit of units) points.set(unit.id, snap({ x: target.x + unit.pos.x - centre.x, z: target.z + unit.pos.z - centre.z }))
			return points
		}
		const columns = Math.ceil(Math.sqrt(units.length))
		const rows = Math.ceil(units.length / columns)
		// front rows go to the units that are already ahead, to keep paths from crossing
		const ahead = (u: Entity) => (u.pos.x - centre.x) * forward.x + (u.pos.z - centre.z) * forward.z
		const sideways = (u: Entity) => (u.pos.x - centre.x) * right.x + (u.pos.z - centre.z) * right.z
		const ordered = [...units].sort((a, b) => ahead(b) - ahead(a) || a.id - b.id)
		for (let row = 0; row < rows; row++) {
			const members = ordered.slice(row * columns, (row + 1) * columns).sort((a, b) => sideways(a) - sideways(b) || a.id - b.id)
			const back = (row - (rows - 1) / 2) * spacing
			for (let i = 0; i < members.length; i++) {
				const side = (i - (members.length - 1) / 2) * spacing
				points.set(members[i].id, snap(context.place(side, -back)))
			}
		}
		return points
	}
}

/** How many places a ring of a radius has room for, `spacing` apart */
const ringRoom = (radius: number, spacing: number) => Math.max(Math.floor((2 * Math.PI * radius) / spacing), 1)

/**
 * How many places each ring of a disc gets, the middle first (one), then the rings a `spacing` apart: as few rings as
 * hold them all, and the places shared out among the rings as their room goes, so that the disc is as thick
 * everywhere, filled to the middle, rather than full outer rings round a hollow. The places left over by the share go
 * to the biggest remainders, the outer ring of two first. A few that the outer ring holds alone (up to 12) stand on it
 */
function ringCounts(count: number, spacing: number): number[] {
	const room = [1]
	let held = 1
	while (held < count) {
		const on = ringRoom(room.length * spacing, spacing)
		room.push(on)
		held += on
	}
	// a few, that the outer ring holds alone: a ring of them, with nobody within
	if (count <= room[room.length - 1]) return room.map((_, i) => (i === room.length - 1 ? count : 0))
	const counts = room.map((on) => Math.floor((count * on) / held))
	let left = count - counts.reduce((sum, on) => sum + on, 0)
	// the remainders, the biggest first and the outer ring of two the same; whole numbers, so the same on any machine
	const order = room.map((_, i) => i).sort((a, b) => ((count * room[b]) % held) - ((count * room[a]) % held) || b - a)
	for (const i of order) {
		if (left === 0) break
		if (counts[i] < room[i]) {
			counts[i]++
			left--
		}
	}
	return counts
}

/** The places of a ring, evenly, the first at the front, clockwise */
function circleRing(radius: number, on: number): Vec2[] {
	const places: Vec2[] = []
	for (let i = 0; i < on; i++) {
		const angle = (i / on) * 2 * Math.PI
		places.push({ x: radius * sin(angle), z: radius * cos(angle) })
	}
	return places
}

/**
 * A circle: a ring around the target, the first place at the front, and rings within it where one is not enough for
 * them all, a `spacing` apart, down to the middle. As few rings as hold them, and the units shared out among them as
 * their room goes: a disc as thick everywhere, every ring's places even, the outer ring first
 *
 * @beta
 */
export const circleFormation: FormationDef = {
	id: 'circle',
	name: 'Circle',
	shape(count, spacing) {
		const counts = ringCounts(count, spacing)
		const places: Vec2[] = []
		for (let i = counts.length - 1; i >= 1; i--) places.push(...circleRing(i * spacing, counts[i]))
		if (counts[0] > 0) places.push({ x: 0, z: 0 })
		return places
	}
}

/**
 * A square: a block of rows a `spacing` apart, as many across as deep (one row fewer where that holds them), filled to
 * the middle, the front row first. Where they do not fill the last row, the back one, those in it stand in its middle
 *
 * @beta
 */
export const squareFormation: FormationDef = {
	id: 'square',
	name: 'Square',
	shape(count, spacing) {
		const across = Math.ceil(Math.sqrt(count))
		const deep = Math.ceil(count / across)
		const places: Vec2[] = []
		for (let row = 0; row < deep; row++) {
			const on = Math.min(across, count - row * across)
			const z = ((deep - 1) / 2 - row) * spacing
			for (let i = 0; i < on; i++) places.push({ x: (i - (on - 1) / 2) * spacing, z })
		}
		return places
	}
}

/**
 * No formation: every unit to the point itself, as units sent one by one go
 *
 * @beta
 */
export const noneFormation: FormationDef = {
	id: 'none',
	name: 'None',
	shape: (count) => Array.from({ length: count }, () => ({ x: 0, z: 0 }))
}

/**
 * The engine's formations: `rows` (the usual), `circle`, `square` and `none`
 *
 * @beta
 */
export const coreFormations: readonly FormationDef[] = [rowsFormation, circleFormation, squareFormation, noneFormation]

/**
 * What a formation is laid out with, for a group sent to a target on a navigation
 *
 * @internal
 */
export function formationContext(world: World, units: readonly Entity[], target: Vec2, nav: Navigation, facing?: number): FormationContext {
	let cx = 0
	let cz = 0
	let radius = 0
	for (const unit of units) {
		cx += unit.pos.x
		cz += unit.pos.z
		radius = Math.max(radius, unit.def.radius)
	}
	cx /= units.length
	cz /= units.length
	const travel = hypot(target.x - cx, target.z - cz)
	// turned by hand: the way the player dragged (a direction as `facing` is, 0 along +z), else the way of travel
	const forward =
		facing !== undefined
			? { x: sin(facing), z: cos(facing) }
			: { x: travel > 0.001 ? (target.x - cx) / travel : 0, z: travel > 0.001 ? (target.z - cz) / travel : 1 }
	const right = { x: forward.z, z: -forward.x }
	return {
		world,
		units,
		target,
		nav,
		centre: { x: cx, z: cz },
		forward,
		right,
		turned: facing !== undefined,
		spacing: radius * 2 + GAP,
		place: (x, z) => ({ x: target.x + right.x * x + forward.x * z, z: target.z + right.z * x + forward.z * z }),
		snap: (p) => nav.closestPoint(p, 4) ?? target
	}
}

/**
 * Individual destinations for a group ordered to the same point, in a formation (`rowsFormation` when none is
 * given), and what the `formation` hook makes of them. Units that walk and units that fly are laid out apart, each
 * on their own navigation (`world.navFor`). `facing`, where the player turned the formation by hand, is the way it
 * faces (a direction as an entity's `facing` is), over the way of travel
 *
 * @beta
 */
export function formationPoints(
	world: World,
	units: readonly Entity[],
	target: Vec2,
	formation: FormationDef = rowsFormation,
	facing?: number
): Map<EntityId, Vec2> {
	if (units.length === 0) return new Map()
	const context = formationContext(world, units, target, world.navFor(units[0]), facing)
	let points: Map<EntityId, Vec2>
	if (units.length === 1) points = new Map([[units[0].id, target]])
	else if (formation.points) points = formation.points(context)
	else if (formation.shape) points = fitToPlaces(context, placed(context, formation.shape(units.length, context.spacing, context)))
	else throw new Error(`The formation "${formation.id}" has neither a shape nor points`)
	if (world.hooks.has('formation')) world.hooks.run('formation', { units, target, formation, points })
	return points
}

/**
 * A unit as a preview of a formation knows it: where it stands and how big it is
 *
 * @beta
 */
export interface FormationUnit {
	/** The unit's entity id */
	readonly id: EntityId
	/** Where it stands, in cells */
	readonly pos: Vec2
	/** Its collision radius, in cells */
	readonly radius: number
}

/**
 * Where a group would stand if sent to a target in a formation (by id, `rows` when unknown), from what a player's
 * screen knows of the units: what the ghosts of a right-click dragged are drawn from (`GameSession.formationPlaces`).
 * The same shapes as `formationPoints` gives, units that walk and units that fly each on their own navigation; the
 * `formation` hook (the simulation's) and a formation that reads `FormationContext.world` take no part, and the order
 * itself lays the group out as it will
 *
 * @beta
 */
export function formationPreview(
	registry: Registry,
	units: readonly (FormationUnit & { readonly flying?: boolean })[],
	target: Vec2,
	navs: { readonly nav: Navigation; readonly air: Navigation },
	id: string,
	facing?: number
): Map<EntityId, Vec2> {
	const formation = registry.formations.has(id) ? registry.formation(id) : rowsFormation
	const places = new Map<EntityId, Vec2>()
	for (const flying of [false, true]) {
		const group = units.filter((unit) => !!unit.flying === flying)
		if (group.length === 0) continue
		if (group.length === 1) places.set(group[0].id, target)
		else {
			const stand = group.map((unit) => ({ id: unit.id, pos: unit.pos, def: { radius: unit.radius } }) as unknown as Entity)
			const context = formationContext(undefined as unknown as World, stand, target, flying ? navs.air : navs.nav, facing)
			const found = formation.points ? formation.points(context) : fitToPlaces(context, placed(context, formation.shape!(group.length, context.spacing, context)))
			for (const [unit, place] of found) places.set(unit, place)
		}
	}
	return places
}
