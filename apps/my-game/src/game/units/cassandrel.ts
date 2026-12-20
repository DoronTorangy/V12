import type { UnitTypeDef } from '@v12-engine/engine'
import { UNIT } from '../../ids'

/*
 * Cassandrel of Book I (`campaign.md` 1.6, `assets.md` §5–§6): the Queen's city, which does not train an army but hires
 * one, and whose agents are its dirty tricks. Its envoy, his agents in the reeds and the sleet, his guards, his galley;
 * and a pavilion of the kind it pitches (the parley's, I.8)
 */

const unit = (def: Omit<UnitTypeDef, 'kind'>): UnitTypeDef => ({ kind: 'unit', ...def })
const building = (def: Omit<UnitTypeDef, 'kind'>): UnitTypeDef => ({ kind: 'building', ...def })

/** A pavilion of cloth on poles: the parley's on the island (I.8), Harrow turf-cloth and Aldaren sail */
export const pavilion = building({
	id: UNIT.pavilion,
	name: 'Pavilion',
	radius: 1.5,
	footprint: { w: 3, d: 3 },
	stats: { health: 600, armor: 5 },
	sight: 6
})

/** A lean figure in a dark green hooded cloak and soft boots, with a knife: the city's stealth (`systems/alarm.ts` hides him) */
export const agent = unit({
	id: UNIT.agent,
	name: 'Agent',
	radius: 0.4,
	stats: { health: 90, attackDamage: 12, attackSpeed: 1, attackRange: 0.5, armor: 4, moveSpeed: 4.8 },
	sight: 10,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 3 }]
})

/** Envoy Lucan Pell of Cassandrel, in green velvet with gold trim and a feathered cap: an envoy is an envoy */
export const envoy = unit({
	id: UNIT.envoy,
	name: 'Lucan Pell',
	radius: 0.42,
	stats: { health: 120, moveSpeed: 3.2 },
	sight: 9
})

/** A guild-guard in an ivory-and-green tabard with a halberd: hired */
export const guildGuard = unit({
	id: UNIT.guildGuard,
	name: 'Guild-Guard',
	radius: 0.45,
	stats: { health: 130, attackDamage: 12, attackSpeed: 1.4, attackRange: 1, armor: 15, moveSpeed: 3.4 },
	sight: 9,
	attacks: [{ damagePoint: 0.5, acquisitionRange: 7 }]
})

/** The envoy's galley: a twelve-metre ivory galley with a green sail and twenty oars */
export const galley = unit({
	id: UNIT.galley,
	name: 'Galley',
	radius: 3,
	naval: true,
	stats: { health: 900, armor: 20, moveSpeed: 3.6 },
	sight: 12,
	turnRate: 1,
	transport: { capacity: 12 }
})

export const cassandrelUnits = [agent, envoy, guildGuard, galley]
export const cassandrelBuildings = [pavilion]

// ---- Book II (`campaign.md` II.2, II.3)

/** Master Ambrose Quill (II.2): a cloth-trader of the city, a velvet coat, a ledger of his own; the Queen's man */
export const quill = unit({
	id: UNIT.quill,
	name: 'Master Ambrose Quill',
	radius: 0.4,
	stats: { health: 80, moveSpeed: 3.2 },
	sight: 9
})

/** One of the trader's men (II.2): a carter in a smock with a whip; what an agent in disguise looks like too (`systems/agents.ts`) */
export const carter = unit({
	id: UNIT.carter,
	name: 'Carter',
	radius: 0.4,
	stats: { health: 60, moveSpeed: 3.4 },
	sight: 8
})

/** A trader's covered wagon (II.2): its cloth, and under the cloth what is looked for (`inspect`, `systems/leads.ts`) */
export const wagon = building({
	id: UNIT.wagon,
	name: 'Wagon',
	radius: 1.2,
	footprint: { w: 2, d: 3 },
	stats: { health: 300, armor: 5 },
	sight: 3,
	// never fought nor broken, and looked at (`inspect`)
	undying: true,
	ignored: true
})

/** A barrel off a wagon (II.2): salt at the bottom of it */
export const barrel = building({
	id: UNIT.barrel,
	name: 'Barrel',
	radius: 0.5,
	footprint: { w: 1, d: 1 },
	stats: { health: 100 },
	sight: 2,
	// never fought nor broken, and looked at (`inspect`)
	undying: true,
	ignored: true
})

/** Captain Rosalind Vey's galley (II.3): the Queen's, under a captain who will not fire on the _Resolve_ */
export const vey = unit({
	id: UNIT.vey,
	name: 'Captain Rosalind Vey',
	radius: 3,
	naval: true,
	stats: { health: 1200, armor: 24, moveSpeed: 3.8 },
	sight: 14,
	turnRate: 1,
	transport: { capacity: 12 }
})

export const tradeUnits = [quill, carter, vey]
export const tradeBuildings = [wagon, barrel]
