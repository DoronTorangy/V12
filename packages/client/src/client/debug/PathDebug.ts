import type { GameSession, Vec2 } from '@v12-engine/engine'
import type { EntityView, GameState } from '#client/client/GameState'
import type { PlayerController } from '#client/client/PlayerController'

/** Seconds between path queries. The lines themselves follow the units every frame */
const REFRESH = 0.2
const MAX_UNITS = 80

export const PATH_COLOR = '#5dff78'
export const QUEUED_COLOR = '#ffd24d'

/** Line on the ground, as points of the world */
export interface RouteLine {
	points: Vec2[]
	color: string
	/** The last point is where the unit will stop, rather than a corner on the way */
	destination: boolean
}

interface Route {
	/** Where the unit is walking right now, without its own position */
	path: Vec2[]
	/** Destinations of the orders waiting in its queue */
	queued: Vec2[]
}

/**
 * Works out where units are going: the path they are following and the waypoints of
 * their queued orders. Covers the selected units, or all of the player's when nothing is selected.
 * Drawing is left to the overlay and the minimap.
 */
export class PathDebug {
	/** Show the routes in the main view */
	enabled = false
	/** Show the routes on the minimap */
	onMinimap = false

	private readonly routes = new Map<number, Route>()
	private timer = REFRESH

	constructor(
		private readonly session: GameSession,
		private readonly state: GameState,
		private readonly controller: PlayerController
	) {}

	private units(): EntityView[] {
		const { state, controller } = this
		const mobile = (entity: EntityView | undefined): entity is EntityView =>
			!!entity && !!entity.def.stats.moveSpeed && !entity.hidden && state.isMine(entity)
		if (controller.selection.length) return controller.selection.map((id) => state.get(id)).filter(mobile)
		const result: EntityView[] = []
		for (const entity of state.entities.values()) {
			if (result.length >= MAX_UNITS) break
			if (mobile(entity)) result.push(entity)
		}
		return result
	}

	private refresh(): void {
		this.routes.clear()
		for (const unit of this.units()) {
			const own = unit.own
			if (!own) continue
			const route: Route = { path: [], queued: own.waypoints ?? [] }
			if (own.goal) {
				const path = this.session.findPath(unit.pos, own.goal, unit.def.flying)
				// the first point is where the unit stood when asked
				route.path = path && path.length > 1 ? path.slice(1) : [own.goal]
			}
			if (route.path.length || route.queued.length) this.routes.set(unit.id, route)
		}
	}

	update(dt: number): void {
		if (!this.enabled && !this.onMinimap) {
			this.routes.clear()
			this.timer = REFRESH
			return
		}
		this.timer += dt
		if (this.timer >= REFRESH) {
			this.timer = 0
			this.refresh()
		}
	}

	/** @param alpha how far between the previous and the current simulation tick the frame is */
	lines(alpha: number): RouteLine[] {
		const lines: RouteLine[] = []
		for (const [id, route] of this.routes) {
			const unit = this.state.get(id)
			if (!unit || unit.hidden) continue
			const position = unit.at(alpha)
			// paths are refreshed often enough that corners the unit already passed are gone before it shows
			const path = unit.own?.goal ? route.path : []
			if (path.length) lines.push({ points: [position, ...path], color: PATH_COLOR, destination: true })
			let from = path.at(-1) ?? position
			for (const point of route.queued) {
				lines.push({ points: [from, point], color: QUEUED_COLOR, destination: true })
				from = point
			}
		}
		return lines
	}
}
