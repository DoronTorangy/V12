import type { ItemDef, UnitTypeDef } from '@v12-engine/engine'
import { UNIT } from '../../ids'

/*
 * The drowned things of I.4 and what is found in the Spire's halls (`campaign.md` I.4, `assets.md` §8, §12): eels and
 * crabs the size of dogs in the dark water, in camps of the map's (the engine's creeps); the healers' stone table with
 * six skeletons and the jars between them; the jars of salt-willow and the book of the library, which Kinsmen carry
 * out, one each
 */

const creep = (def: Omit<UnitTypeDef, 'kind'>): UnitTypeDef => ({ kind: 'unit', ...def })

/** A thick grey-green eel: it lives in the flooded halls' water and bites what wades */
export const eel = creep({
	id: UNIT.eel,
	name: 'Eel',
	radius: 0.45,
	stats: { health: 70, attackDamage: 9, attackSpeed: 1.2, attackRange: 0.6, armor: 2, moveSpeed: 4.2 },
	sight: 7,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 5 }],
	level: 1,
	xp: 20
})

/** A dog-sized crab, dark red: slow, hard-shelled */
export const crab = creep({
	id: UNIT.crab,
	name: 'Crab',
	radius: 0.5,
	stats: { health: 110, attackDamage: 7, attackSpeed: 1.6, attackRange: 0.6, armor: 25, moveSpeed: 2.6 },
	sight: 6,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 4 }],
	level: 1,
	xp: 22
})

/** The healers' table in the hall of jars: stone, six skeletons at it, the jars between them and the page they wrote */
export const drownedTable: UnitTypeDef = {
	id: UNIT.drownedTable,
	name: 'The healers’ table',
	kind: 'building',
	radius: 1.5,
	footprint: { w: 3, d: 2 },
	stats: { health: 1000 },
	sight: 3,
	invulnerable: true
}

export const creeps = [eel, crab, drownedTable]

/** What is found in the halls, carried out by a Kinsman each */
export const hallItems: ItemDef[] = [
	{ id: 'jar', name: 'A jar of salt-willow', description: 'Salt-willow in wax, against the fever that comes with mud', cost: {}, tags: ['quest'] },
	{ id: 'book', name: 'A book in wax', description: 'A chapter of the Ledger from before the Drowning', cost: {}, tags: ['quest'] }
]
