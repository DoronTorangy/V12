import { footprintOf, type UnitTypeDef } from '#engine/defs'
import { cos, sin } from '#engine/exactMath'
import { distSq, type Vec2 } from '#engine/math'
import { footprintCell } from '#engine/grid'
import type { Brain } from '#engine/ai/brain'
import { HALL_REACH } from '../reach'

/*
 * Where a building goes (AI plan, B3). The old melee player put everything in rings around home; a tower in the rings
 * is as likely to face the woods as the enemy. A placement strategy is a function that finds a spot for a type near a
 * place: the kit's are named (`nearHome`, `byResource`, `atEdge`, `behind`, `cluster`, `onLayer`), so that a seat's options, a
 * type's declaration (`UnitTypeDef.ai.placement`) and a want can name one as data, and a game writes its own as a
 * function. All of them ask the session whether the spot is free (`view.canPlace`), which says no on ground the
 * player has not explored: a hall by a mine nobody has looked at needs a worker sent to look first (the settler, in
 * the build plan). Every strategy walks the same rings, deterministically, so two thinks of one picture pick alike
 */

/**
 * Where a type is wanted: near a place, no further than `within`, and which of its kind this is (`ordinal`, so that
 * two farms do not try the same corner first)
 *
 * @beta
 */
export interface SiteRequest {
	/** The place the building is wanted near */
	near: Vec2
	/** The furthest from `near`, in cells, the spot may be */
	within: number
	/** Which of its kind this one is, so that two of the type do not try the same corner first */
	ordinal: number
}

/**
 * A way of finding a spot for a building: the kit's by name, or a function of the game's own. Nothing (`undefined`)
 * when there is no spot it likes
 *
 * @beta
 */
export type PlacementStrategy = (ai: Brain, type: UnitTypeDef, site: SiteRequest) => Vec2 | undefined

/**
 * The kit's placement strategies, by name: `nearHome` (rings around the place, keeping the way to the mine clear),
 * `byResource` (on the nearest deposit it is built on: a mine), `atEdge` (at the edge of the base towards the enemy,
 * for a tower), `behind` (away from the enemy, for supply), `cluster` (beside another of its type, barracks by
 * barracks; `cluster:<type>` beside another type), `onLayer:<layer>` (where the whole footprint is on a layer of cells
 * the game paints: `onLayer:blight` for a race that builds on blight)
 *
 * @beta
 */
export type PlacementName = 'nearHome' | 'byResource' | 'atEdge' | 'behind' | 'cluster' | `cluster:${string}` | `onLayer:${string}`

/**
 * Which strategy a type goes by (`AiOptions.placement`, `BuildPlanOptions.placement`): by type id or by role, a name
 * or a function
 *
 * @beta
 */
export type PlacementTable = Record<string, PlacementName | PlacementStrategy>

/** The angle, as a cosine, within which a spot is "towards" the enemy (45°) or "away" from them (over 107°) */
const TOWARDS = 0.7
const AWAY = -0.3

/** Whether a point lies within a distance of the segment from `a` to `b`: the way between a hall and its mine */
function nearSegment(point: Vec2, a: Vec2, b: Vec2, distance: number): boolean {
	const dx = b.x - a.x
	const dz = b.z - a.z
	const length = dx * dx + dz * dz
	const t = length > 0 ? Math.min(Math.max(((point.x - a.x) * dx + (point.z - a.z) * dz) / length, 0), 1) : 0
	return distSq(point, { x: a.x + dx * t, z: a.z + dz * t }) < distance * distance
}

/** The footprint's longer side: how much room a type takes */
const sizeOf = (type: UnitTypeDef) => Math.max(type.footprint?.w ?? 2, type.footprint?.d ?? 2)

/** The lane left free round a building, in cells: an army with its large ones walks through two, and squeezes past where there is only one */
const LANES = [2, 1] as const

/** Whether a point is too near a spot that a builder is on its way to */
const promised = (ai: Brain, type: UnitTypeDef, point: Vec2, lane: number) =>
	ai.plans.build.promised().some(({ type: other, at }) => {
		const [mine, theirs] = [footprintOf(type), footprintOf(ai.registry.unit(other))]
		return Math.abs(point.x - at.x) < (mine.w + theirs.w) / 2 + lane && Math.abs(point.z - at.z) < (mine.d + theirs.d) / 2 + lane
	})

/** Whether a type can stand at a point with a lane free on every side and past every corner: for the units that will walk past */
function clear(ai: Brain, type: UnitTypeDef, point: Vec2, lane: number): boolean {
	if (!ai.view.canPlace(type.id, point) || promised(ai, type, point, lane)) return false
	for (const x of [-lane, 0, lane])
		for (const z of [-lane, 0, lane]) if ((x || z) && !ai.view.canPlace(type.id, { x: point.x + x, z: point.z + z })) return false
	return true
}

/** How far past its footprint's edge a worker's way may end and it still gets to work: a little over a builder's reach and radius */
const WORK_REACH = 1.5

/**
 * Whether a worker walks to a point: the way from the worker of the player's nearest to it ends at the footprint. Free
 * ground can be over a cliff or inside a wood: the rings know how far, not how to get there. Asked only of a spot that
 * stands clear, so about once a spot; a player with no worker out to ask has nobody to send anyway, and is not told no
 */
function walkable(ai: Brain, type: UnitTypeDef, point: Vec2): boolean {
	const { view } = ai
	const builder = view.mine.where((entity, def) => !!def.builds?.includes(type.id) && !entity.own?.hidden && !def.flying).nearest(point)
	if (!builder) return true
	const way = view.findPath({ x: builder.x, z: builder.z }, point)
	// no way at all is the search having nothing to go on, a builder's own order finds out: over a cliff the way ends short
	if (!way) return true
	const reach = sizeOf(type) / 2 + WORK_REACH
	return distSq(way[way.length - 1], point) <= reach * reach
}

/**
 * The rings around a place, walked out from `from` to `within` (then in from `from` to the nearest ring where `inward`),
 * each at so many angles; the first point that stands clear and that `accept` likes. Deterministic, but not the same
 * corner for every building: the angles start where `ordinal` says. Nothing a worker cannot walk to. A spot with a lane
 * for an army round it goes before any that leaves only a narrow one
 *
 * @beta
 */
export function rings(
	ai: Brain,
	type: UnitTypeDef,
	centre: Vec2,
	options: { from?: number; within: number; ordinal?: number; inward?: boolean; accept?: (point: Vec2) => boolean }
): Vec2 | undefined {
	const size = sizeOf(type)
	const least = 4 + size
	const from = Math.max(least, options.from ?? least)
	const radii: number[] = []
	for (let radius = from; radius <= options.within; radius += 1.5) radii.push(radius)
	if (options.inward) for (let radius = from - 1.5; radius >= least; radius -= 1.5) radii.push(radius)
	for (const lane of LANES)
		for (const radius of radii) {
			const steps = Math.round(radius * 1.5)
			for (let i = 0; i < steps; i++) {
				const angle = ((i + (options.ordinal ?? 0) * 3) / steps) * Math.PI * 2
				const point = { x: Math.round(centre.x + sin(angle) * radius), z: Math.round(centre.z + cos(angle) * radius) }
				if (options.accept && !options.accept(point)) continue
				if (clear(ai, type, point, lane) && walkable(ai, type, point)) return point
			}
		}
	return undefined
}

/**
 * The way from a place to its mine, to keep clear: the nearest deposit of the money within a hall's reach of it, or
 * the place itself where none is known there (home is the mine itself, for a hall by one not seen yet)
 */
function mineOf(ai: Brain, near: Vec2): Vec2 {
	const { view } = ai
	const known = view.resources.ofResource(ai.purse.money).nearest(near)
	return known && distSq(known, near) < HALL_REACH * HALL_REACH ? known : near
}

/**
 * Which way the enemy is from a place, as a unit vector: towards the nearest of their bases it knows of, else the
 * nearest base the seat was told of (`AiOptions.enemyBases`), else towards the strongest enemy reaching its own
 * (`threat.hot`). Nothing where it has no idea
 *
 * @beta
 */
export function enemyDirection(ai: Brain, from: Vec2): Vec2 | undefined {
	let target: Vec2 | undefined
	let best = Infinity
	const consider = (point: Vec2 | undefined) => {
		if (!point) return
		const d = distSq(point, from)
		if (d < best && d > 1) {
			best = d
			target = point
		}
	}
	if (ai.def.knowledge !== false) for (const base of ai.knowledge.enemy.bases()) if (!base.gone) consider(base.at)
	if (!target) for (const base of ai.options.enemyBases ?? []) consider(base)
	if (!target) {
		const hot = ai.threat.hot()[0]
		if (hot && hot.enemy > 0) consider(hot.at)
	}
	if (!target) return undefined
	const length = Math.sqrt(best)
	return { x: (target.x - from.x) / length, z: (target.z - from.z) / length }
}

/** How far the base around a place reaches: its furthest building from there, at least a few rings out */
function edgeOf(ai: Brain, near: Vec2): number {
	let furthest = 0
	for (const building of ai.view.mine.buildings()) furthest = Math.max(furthest, distSq(building, near))
	return Math.max(8, Math.sqrt(furthest))
}

const dot = (a: Vec2, b: Vec2) => a.x * b.x + a.z * b.z

/** The side of a place a point is on, against a direction: the cosine of the angle between them */
function side(point: Vec2, near: Vec2, direction: Vec2): number {
	const dx = point.x - near.x
	const dz = point.z - near.z
	const length = Math.sqrt(dx * dx + dz * dz)
	return length > 0 ? dot({ x: dx / length, z: dz / length }, direction) : 0
}

/** Rings around the place, the way to the mine kept clear: what the melee player always did */
const nearHome: PlacementStrategy = (ai, type, site) => {
	const mine = mineOf(ai, site.near)
	const keep = sizeOf(type) / 2 + 3
	return rings(ai, type, site.near, { within: site.within, ordinal: site.ordinal, accept: (point) => !nearSegment(point, site.near, mine, keep) })
}

/** On the nearest deposit of what it is built on (a cursed mine on a gold mine), within reach of the place */
const byResource: PlacementStrategy = (ai, type, site) => {
	if (type.builtOn === undefined) return nearHome(ai, type, site)
	const sources = [...ai.view.resources.ofResource(type.builtOn)].sort((a, b) => distSq(a, site.near) - distSq(b, site.near))
	const reach = Math.max(site.within, HALL_REACH)
	const source = sources.find((each) => distSq(each, site.near) < reach * reach && ai.view.canPlace(type.id, each))
	return source && { x: source.x, z: source.z }
}

/** At the edge of the base, on the side the enemy comes from: a tower. Rings around home where the enemy is not known */
const atEdge: PlacementStrategy = (ai, type, site) => {
	const towards = enemyDirection(ai, site.near)
	if (!towards) return nearHome(ai, type, site)
	const mine = mineOf(ai, site.near)
	const keep = sizeOf(type) / 2 + 3
	const edge = edgeOf(ai, site.near)
	return (
		rings(ai, type, site.near, {
			from: edge,
			within: Math.max(site.within, edge + 3),
			ordinal: site.ordinal,
			inward: true,
			accept: (point) => side(point, site.near, towards) >= TOWARDS && !nearSegment(point, site.near, mine, keep)
		}) ?? nearHome(ai, type, site)
	)
}

/** Away from the enemy, behind the hall: supply, where a raid reaches it last. Rings around home where the enemy is not known */
const behind: PlacementStrategy = (ai, type, site) => {
	const towards = enemyDirection(ai, site.near)
	if (!towards) return nearHome(ai, type, site)
	const mine = mineOf(ai, site.near)
	const keep = sizeOf(type) / 2 + 3
	return (
		rings(ai, type, site.near, {
			within: site.within,
			ordinal: site.ordinal,
			accept: (point) => side(point, site.near, towards) <= AWAY && !nearSegment(point, site.near, mine, keep)
		}) ?? nearHome(ai, type, site)
	)
}

/** Beside another of a type (its own when none is named): barracks by barracks. Rings around home where there is none yet */
const cluster =
	(type?: string): PlacementStrategy =>
	(ai, def, site) => {
		const with_ = ai.view.mine
			.ofType(type ?? def.id)
			.finished()
			.nearest(site.near)
		if (!with_ || distSq(with_, site.near) > site.within * site.within * 4) return nearHome(ai, def, site)
		const mine = mineOf(ai, site.near)
		const keep = sizeOf(def) / 2 + 3
		return (
			rings(ai, def, with_, {
				from: sizeOf(def) + 2,
				within: 10 + sizeOf(def),
				ordinal: site.ordinal,
				accept: (point) => !nearSegment(point, site.near, mine, keep)
			}) ?? nearHome(ai, def, site)
		)
	}

/** How many of a layer's painted cells nearest the place are tried when the rings find nothing on it */
const PAINTED_TRIED = 256

/** Whether the whole footprint of a type at a point is on a layer: its middle and its four corners, a little inset */
function onLayerAt(ai: Brain, layer: string, type: UnitTypeDef, point: Vec2): boolean {
	const { w, d } = footprintOf(type)
	const cell = footprintCell(point.x, point.z, w, d)
	const inset = 0.5
	const x0 = cell.x + inset
	const x1 = cell.x + w - inset
	const z0 = cell.z + inset
	const z1 = cell.z + d - inset
	const { view } = ai
	return (
		view.cellAt(layer, cell.x + w / 2, cell.z + d / 2) > 0 &&
		view.cellAt(layer, x0, z0) > 0 &&
		view.cellAt(layer, x1, z0) > 0 &&
		view.cellAt(layer, x0, z1) > 0 &&
		view.cellAt(layer, x1, z1) > 0
	)
}

/**
 * On a layer of cells, the whole footprint (`onLayer:<layer>`): the rings around the place, the way to the mine kept
 * clear, then the layer's painted cells nearest the place where the rings find none (a scan of the layer, only then).
 * Nothing where the layer is painted nowhere near
 */
const onLayer =
	(layer: string): PlacementStrategy =>
	(ai, type, site) => {
		const mine = mineOf(ai, site.near)
		const keep = sizeOf(type) / 2 + 3
		const found = rings(ai, type, site.near, {
			within: site.within,
			ordinal: site.ordinal,
			accept: (point) => onLayerAt(ai, layer, type, point) && !nearSegment(point, site.near, mine, keep)
		})
		if (found) return found
		const cells = ai.view.cells(layer)
		if (!cells) return undefined
		const width = ai.session.terrain.width
		const painted: { point: Vec2; d: number }[] = []
		for (let i = 0; i < cells.length; i++) {
			if (cells[i] === 0) continue
			const point = { x: i % width, z: Math.floor(i / width) }
			painted.push({ point, d: distSq(point, site.near) })
		}
		painted.sort((a, b) => a.d - b.d || a.point.z - b.point.z || a.point.x - b.point.x)
		for (const { point } of painted.slice(0, PAINTED_TRIED)) {
			if (onLayerAt(ai, layer, type, point) && !nearSegment(point, site.near, mine, keep) && clear(ai, type, point, 1) && walkable(ai, type, point)) return point
		}
		return undefined
	}

/**
 * The kit's placement strategies, by name (`PlacementName`), for a game that wants to call or wrap one
 *
 * @beta
 */
export const placements = { nearHome, byResource, atEdge, behind, cluster, onLayer } as const

/**
 * A strategy by name: `cluster:<type>` clusters with another type, `onLayer:<layer>` keeps to a layer of cells; a name
 * the kit does not know is `nearHome`
 *
 * @internal
 */
export function placementNamed(name: PlacementName | string): PlacementStrategy {
	if (name.startsWith('cluster:')) return cluster(name.slice('cluster:'.length))
	if (name.startsWith('onLayer:')) return onLayer(name.slice('onLayer:'.length))
	switch (name) {
		case 'byResource':
			return byResource
		case 'atEdge':
			return atEdge
		case 'behind':
			return behind
		case 'cluster':
			return cluster()
		default:
			return nearHome
	}
}

/**
 * The strategy a role goes by where nothing else says: a tower at the edge, supply behind, what is built on a deposit by it
 *
 * @internal
 */
export const DEFAULT_PLACEMENT: Readonly<Record<string, PlacementName>> = { tower: 'atEdge', supply: 'behind', topper: 'byResource' }
