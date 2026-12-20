import type { Entity, UnitTypeDef, World } from '@v12-engine/engine'
import { UNIT } from '../../ids'

/*
 * Corvane of Book I (`campaign.md` 1.6, `assets.md` §6): the Protectorate that governs by writ and legion. Its clerk
 * on his mule with the writ; the legionaries, slow squares that do not break; their prefect; High Protector Kesh, who is
 * merely present, under his awning
 */

const unit = (def: Omit<UnitTypeDef, 'kind'>): UnitTypeDef => ({ kind: 'unit', ...def })

/** Prefect Orr's clerk, in bone-white on a mule, with a satchel of writs: he fights nobody and is not to be harmed */
export const clerk = unit({
	id: UNIT.clerk,
	name: 'Clerk',
	radius: 0.6,
	stats: { health: 80, moveSpeed: 2.8 },
	sight: 9
})

/** A legionary: bone-white tunic, bronze cuirass, a big rectangular shield, a short spear */
export const legionary = unit({
	id: UNIT.legionary,
	name: 'Legionary',
	radius: 0.45,
	stats: { health: 140, attackDamage: 10, attackSpeed: 1.3, attackRange: 0.6, armor: 30, moveSpeed: 3 },
	sight: 9,
	attacks: [{ damagePoint: 0.45, acquisitionRange: 5 }]
})

/** A prefect: a legionary with a crest and a cloak, who notes the hour */
export const prefect = unit({ ...legionary, id: UNIT.prefect, name: 'Prefect', stats: { ...legionary.stats, health: 200 } })

/** High Protector Aurel Kesh, under his awning: he is merely present. Never fights, is never to be fought */
export const kesh = unit({
	id: UNIT.kesh,
	name: 'Aurel Kesh',
	radius: 0.5,
	stats: { health: 600, moveSpeed: 3.2 },
	sight: 14,
	invulnerable: true
})

/** A square white canopy on four poles: where Kesh sits to watch */
export const awning: UnitTypeDef = {
	id: UNIT.awning,
	name: 'Awning',
	kind: 'building',
	radius: 1,
	footprint: { w: 2, d: 2 },
	stats: { health: 300 },
	sight: 4,
	invulnerable: true
}

/** The Headland Road's stone bridge over the Caul: Protectorate property. Its arch, at the road's end of the deck; the water takes it (I.7) */
export const bridge: UnitTypeDef = {
	id: UNIT.bridge,
	name: 'Stone bridge',
	kind: 'building',
	radius: 1.5,
	footprint: { w: 3, d: 3 },
	stats: { health: 3000, armor: 60 },
	sight: 4,
	invulnerable: true
}

export const corvaneUnits = [clerk, legionary, prefect, kesh, awning, bridge]

/**
 * A legion in its square: each legionary given a place in a square round a point, facing out, standing there (`hold`).
 * Corvane's slow squares that do not break; Kesh's watching from under his awning (I.8), the bridge closed by writ (I.7)
 */
export function formSquare(world: World, legion: readonly Entity[], around: { x: number; z: number }, size = 4): void {
	const side = Math.max(2, Math.ceil(legion.length / 4))
	legion.forEach((legionary, i) => {
		const edge = i % 4
		const along = Math.floor(i / 4) / Math.max(side - 1, 1) - 0.5
		const half = size / 2
		const [x, z] = [
			[along * size, -half],
			[half, along * size],
			[-along * size, half],
			[-half, -along * size]
		][edge]
		world.issue({
			type: 'order',
			player: legionary.owner,
			entities: [legionary.id],
			order: { type: 'move', point: { x: around.x + x, z: around.z + z } }
		})
		world.issue({ type: 'order', player: legionary.owner, entities: [legionary.id], order: { type: 'hold' }, queue: true })
	})
}
