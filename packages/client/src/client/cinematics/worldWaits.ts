import type { EntityState, FogState, Vec2 } from '@v12-engine/engine'
import type { Cut } from '#client/client/cinematic'
import type { RefDef } from './def'
import { pointOf, resolveRef } from './refs'

/*
 * Waits tied to the world (CN2): a unit has arrived, a unit is dead, two are in range. What they read is a `CutWorld`,
 * and nothing else: in a game the session's snapshots as the screen has them, so a remote screen answers as a local
 * one does; in the editor's preview whatever world that runs. `cutWorldOf` makes one of the three things any session
 * has. A stage with no world (`Stage.world` null) cannot tell: the words are taken to hold, said once in the log, so
 * nothing stands still for what can never come.
 *
 * An order takes a while to land: it is sent now, carried out from a later tick, and until then the unit stands idle
 * as one that has arrived does. So what the cinematic ordered is told apart (`ordering`): it has not arrived until it
 * was seen busy and is idle again, or `LANDS_WITHIN` of the world's seconds went by with it never busy (the rules
 * refused the order, or it stood there already). A unit a cinematic puts down is likewise on its way (`coming`), not
 * dead before it was ever there. These go by the world's time, so a world held still holds them too.
 */

/**
 * Seconds of the world's that an order or a director's command has to show on a unit, before the rules are taken to
 * have refused it
 */
const LANDS_WITHIN = 1

/**
 * A unit as a world tells it to a cinematic's waits: where it stands, and whether it has an order to carry out
 *
 * @beta
 */
export interface CutUnit {
	/** The unit's x position in world cells */
	x: number
	/** The unit's z position in world cells */
	z: number
	/** Whether the unit has an order to carry out */
	busy: boolean
}

/**
 * What a cinematic's waits read of a world, wherever it runs (`Stage.world`, `cutWorldOf`)
 *
 * @beta
 */
export interface CutWorld {
	/** A unit by its id, as seen now; nothing for one dead, gone or out of sight */
	unit(id: number): CutUnit | undefined
	/** The world's time, in its seconds: stands still while the world does */
	seconds(): number
	/** Whether the screen sees that spot now: a unit missing from a spot in sight is gone, from one in the fog only unseen */
	sees(at: Vec2): boolean
}

/**
 * A `CutWorld` of what any session gives: entities as its snapshots tell them, its tick and rate, and its fog
 *
 * @beta
 */
export function cutWorldOf(source: { entity(id: number): EntityState | undefined; tick(): number; tickRate: number; fog(): FogState }): CutWorld {
	return {
		unit(id) {
			const state = source.entity(id)
			return state && { x: state.x, z: state.z, busy: !!state.busy }
		},
		seconds: () => source.tick() / source.tickRate,
		sees(at) {
			const fog = source.fog()
			return fog.revealed || !!fog.visible[Math.floor(at.z) * fog.width + Math.floor(at.x)]
		}
	}
}

/** The stages told once that they have no world: the editor's preview plays anew with each edit, on one stage */
const SAID = new WeakSet<object>()

/** What a word of a condition names: a name of the cinematic's, or a ref made on the spot */
type Named = string | RefDef

/**
 * What a cut has seen of the world for its waits (see the top of this file): `cut.watch`
 *
 * @internal
 */
export class WorldWatch {
	/** What each name stood for when first found: a unit dead is not found by its name again, or another is found in its place */
	private readonly found = new Map<string, number>()
	private readonly lastSeen = new Map<number, Vec2>()
	private readonly orders = new Map<number, { at: number; seen: boolean }>()
	private readonly spawns = new Map<string, number>()

	constructor(private readonly cut: Cut) {}

	/** The world, or null and said once */
	private world() {
		const { world } = this.cut.stage
		if (!world && !SAID.has(this.cut.stage)) {
			SAID.add(this.cut.stage)
			this.cut.log.warn('cinematic', 'this stage has no world: what a cinematic waits for of it is taken to have come', {})
		}
		return world
	}

	/** The cinematic gave the unit an order just now: not arrived until it has shown */
	ordering(id: number): void {
		const world = this.cut.stage.world
		if (world) this.orders.set(id, { at: world.seconds(), seen: false })
	}

	/** The cinematic is putting a unit down under this name: not yet dead, not yet arrived */
	coming(name: string): void {
		const world = this.cut.stage.world
		this.found.delete(name)
		if (world) this.spawns.set(name, world.seconds())
	}

	/** The unit a name stands for, as first found */
	private find(named: Named): number | undefined {
		const key = typeof named === 'string' ? named : JSON.stringify(named)
		const known = this.found.get(key)
		if (known !== undefined) return known
		const id = typeof named === 'string' ? this.cut.entity(named) : resolveRef(this.cut, named)?.entity
		if (id !== undefined) {
			this.found.set(key, id)
			this.spawns.delete(key)
		}
		return id
	}

	/** Whether what is put down under a name is still within the time it has to come */
	private onItsWay(named: Named, world: CutWorld): boolean {
		const since = typeof named === 'string' ? this.spawns.get(named) : undefined
		return since !== undefined && world.seconds() - since < LANDS_WITHIN
	}

	/** A unit now, and where it was last seen kept */
	private look(id: number, world: CutWorld): CutUnit | undefined {
		const unit = world.unit(id)
		if (unit) this.lastSeen.set(id, { x: unit.x, z: unit.z })
		return unit
	}

	/** It has nothing left to carry out. A unit gone has nothing either: a wait does not stand for ever on the fallen */
	arrived(named: Named): boolean {
		const world = this.world()
		if (!world) return true
		const id = this.find(named)
		if (id === undefined) return !this.onItsWay(named, world)
		return this.idle(id, world)
	}

	/** The same, of a unit by its id */
	idle(id: number, world = this.world()): boolean {
		if (!world) return true
		const unit = this.look(id, world)
		if (!unit) return true
		const sent = this.orders.get(id)
		if (unit.busy) {
			if (sent) sent.seen = true
			return false
		}
		if (sent && !sent.seen && world.seconds() - sent.at < LANDS_WITHIN) return false
		this.orders.delete(id)
		return true
	}

	/**
	 * It is gone from where the screen would see it. One that walked into the fog is not told dead: the screen cannot
	 * know, and a wait on it stands until it is seen gone, or gives up
	 */
	dead(named: Named): boolean {
		const world = this.world()
		if (!world) return true
		const id = this.find(named)
		if (id === undefined) return !this.onItsWay(named, world)
		if (this.look(id, world)) return false
		const last = this.lastSeen.get(id)
		return !last || world.sees(last)
	}

	/** Whether what was put down under a name has shown, or had its time to */
	landed(name: string): boolean {
		const world = this.world()
		return !world || this.find(name) !== undefined || !this.onItsWay(name, world)
	}

	/** The unit is gone, or the command to take it away had its time to show */
	taken(id: number, since: number): boolean {
		const world = this.world()
		return !world || !this.look(id, world) || world.seconds() - since >= LANDS_WITHIN
	}

	/** The world's time now, for `taken` */
	now(): number {
		return this.cut.stage.world?.seconds() ?? 0
	}

	/** Where a name stands now: its unit's spot, or its point; nothing for a unit gone */
	private spot(named: Named, world: CutWorld): Vec2 | undefined {
		const id = this.find(named)
		if (id !== undefined) return this.look(id, world)
		return pointOf(this.cut, typeof named === 'string' ? this.cut.ref(named) : resolveRef(this.cut, named))
	}

	/** They are within so many cells of each other, middle to middle. Never for one gone */
	inRange(a: Named, b: Named, cells: number): boolean {
		const world = this.world()
		if (!world) return true
		const from = this.spot(a, world)
		const to = this.spot(b, world)
		return !!from && !!to && Math.hypot(from.x - to.x, from.z - to.z) <= cells
	}
}
