/** Who is only on this field: the herds, the king's flag, and what a wound, a flag and good grass do to one */
import { type Entity, hasBuff, removeBuff, type UnitTypeDef, type World } from '@v12-engine/engine'
import { units } from 'folk'
import { rules } from '../../rules'

const of = (id: string): UnitTypeDef => units.find((unit) => unit.id === id)!

export const COW = 'herdcow'
export const BEARER = 'standardbearer'

rules.unit({
	id: COW,
	name: 'Cattle',
	description: 'What a people lives on. It walks ahead of whoever rides up to it',
	kind: 'unit',
	race: 'windhollow',
	radius: 0.75,
	tags: ['thing', 'large'],
	stats: { health: 460, armor: 1, moveSpeed: 4.1 },
	sight: 5
})
rules.unit({
	...of('reefpiker'),
	id: BEARER,
	name: 'Standard bearer',
	description: 'Carries the king’s flag. Whoever of Brinehold can see it stands harder',
	tags: [...(of('reefpiker').tags ?? []), 'captain'],
	stats: { ...of('reefpiker').stats, health: 900, armor: 4 }
})

// (nobody's quarrel is with the cattle until the dead are up)
rules.buff({ id: 'grazing', name: 'Grazing', duration: Infinity, invulnerable: true, untargetable: true })
rules.buff({
	id: 'under-the-flag',
	name: 'Under the flag',
	description: 'They can see the king’s flag',
	duration: Infinity,
	stats: { armor: 2 },
	percent: { attackSpeed: 0.2 }
})
rules.buff({ id: 'lies-wounded', name: 'Lies wounded', duration: Infinity, invulnerable: true, untargetable: true, root: true, disarm: true })
rules.buff({
	id: 'wounded',
	name: 'Wounded',
	description: 'Can walk, just',
	harmful: true,
	duration: Infinity,
	disarm: true,
	percent: { moveSpeed: -0.3 }
})
rules.buff({
	id: 'routed',
	name: 'Running',
	description: 'Has thrown away what was heavy',
	duration: Infinity,
	disarm: true,
	percent: { moveSpeed: 0.25 }
})

export const lose = (world: World, one: Entity, buff: string): void => {
	if (hasBuff(one, buff)) removeBuff(world, one, buff)
}
/** Taken out of the world without having died */
export function gone(world: World, one: Entity | undefined): void {
	if (!one?.alive) return
	world.setHidden(one, true)
	world.kill(one, undefined, false, 'removed')
}
