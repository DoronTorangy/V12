import type { UnitTypeDef } from '@v12-engine/engine'
import { UNIT } from '../../ids'

/*
 * The life of a place (`book-two.md` §4 "Detail", T55): gulls over the shore, crows over the fields, hares on the
 * meadow. Nobody's, never fought (`ignored`, `invulnerable`), wandering round where they were put (`systems/critters.ts`):
 * a map with them reads as a place where things live, and nothing of the rules counts them
 */

const critter = (def: Omit<UnitTypeDef, 'kind' | 'stats' | 'sight'> & { speed: number }): UnitTypeDef => {
	const { speed, ...rest } = def
	return { kind: 'unit', stats: { health: 5, moveSpeed: speed }, sight: 2, invulnerable: true, ignored: true, ...rest }
}

/** A grey-backed gull, wheeling over the shore and the water */
export const gull = critter({ id: UNIT.gull, name: 'Gull', radius: 0.2, speed: 5, flying: true })
/** A crow over the fields */
export const crow = critter({ id: UNIT.crow, name: 'Crow', radius: 0.2, speed: 4.5, flying: true })
/** A brown hare on the meadow */
export const hare = critter({ id: UNIT.hare, name: 'Hare', radius: 0.2, speed: 5.5 })

export const critters = [gull, crow, hare]
