/** What stands at Gallowmere alone: its walls, its gates and its four towers, and what the siege does to people */
import { type Entity, hasBuff, removeBuff, type World } from '@v12-engine/engine'
import { rules } from '../../rules'

export const WALL = 'gallowwall'
export const GATE_TYPE = 'gallowgate'
export const GREAT = 'gallowgreatgate'
export const TOWER = 'gallowtower'
/** The rest of the wall: nobody gets through it, and it says so */
export const CURTAIN = 'gallowcurtain'
export const HOUSE = 'gallowhouse'
/** The hall and the barracks of the upper ward: while one stands, more come out of it */
export const BARRACKS = 'gallowbarracks'
export const isStone = ({ def }: Entity): boolean => [WALL, GATE_TYPE, GREAT, TOWER, CURTAIN, HOUSE, BARRACKS].includes(def.id)

/** How far a tower throws, and how near is too near for it: whoever stands at its foot it can't hit */
export const REACH = 15
const FOOT = 3.4

rules.unit({
	id: WALL,
	name: 'Patched wall',
	description: 'It was broken once and never mended well. Siege beasts can break it again',
	kind: 'building',
	radius: 1.4,
	footprint: { w: 6, d: 2 },
	stats: { health: 8500, armor: 6, magicResist: 20 },
	sight: 6,
	// (nobody runs at a wall of their own accord)
	ignored: true
})
rules.unit({
	id: GATE_TYPE,
	name: 'Gate of Gallowmere',
	description: 'Iron over oak. Only what is made for it gets through',
	kind: 'building',
	radius: 1.6,
	footprint: { w: 4, d: 2 },
	stats: { health: 11000, armor: 8, magicResist: 30 },
	sight: 6,
	ignored: true
})
rules.unit({
	id: GREAT,
	name: 'Inner gate',
	description: 'The last one. Behind it are the hall and the chapel',
	kind: 'building',
	radius: 1.6,
	footprint: { w: 4, d: 2 },
	stats: { health: 13000, armor: 10, magicResist: 30 },
	sight: 6,
	ignored: true
})
rules.unit({
	id: CURTAIN,
	name: 'Wall of Gallowmere',
	description: 'Four hundred years thick. Nothing you have gets through here: take the gate, or where the wall was only patched',
	kind: 'building',
	radius: 1.4,
	footprint: { w: 6, d: 2 },
	stats: { health: 30000, armor: 20 },
	sight: 0,
	ignored: true,
	invulnerable: true
})
rules.unit({
	id: HOUSE,
	name: 'House in Gallowmere',
	description: 'Somebody lives here',
	kind: 'building',
	radius: 2,
	footprint: { w: 5, d: 5 },
	stats: { health: 1100, armor: 2 },
	sight: 0,
	ignored: true
})
rules.unit({
	id: BARRACKS,
	name: 'Hall of the garrison',
	description: 'As long as it stands, soldiers come out of it',
	kind: 'building',
	radius: 3,
	footprint: { w: 6, d: 10 },
	stats: { health: 4200, armor: 6, magicResist: 20 },
	sight: 8,
	ignored: true
})
rules.unit({
	id: TOWER,
	name: 'Tower of Gallowmere',
	description: 'Its bolts nail large beasts to the ground. It can’t hit who stands at its foot',
	kind: 'building',
	radius: 3,
	footprint: { w: 6, d: 6 },
	stats: { health: 9500, armor: 6, magicResist: 10, attackDamage: 38, attackSpeed: 1 / 1.9, attackRange: REACH },
	attacks: [{ damagePoint: 0.3, acquisitionRange: REACH, minRange: FOOT, projectileSpeed: 34, targets: ['ground', 'air'] }],
	abilities: ['nailing'],
	sight: REACH + 1
})
rules.ability({
	id: 'nailing',
	name: 'Nailing bolts',
	description: 'A large beast that is hit can’t move for a second and a half, and is hurt more than twice as much',
	target: 'passive',
	effects: [{ type: 'onHit', effects: [{ type: 'buff', buff: 'nailed', if: { tags: ['large'] } }] }]
})
rules.buff({ id: 'nailed', name: 'Nailed down', harmful: true, duration: 1.5, stacking: 'refresh', root: true })

/** Whoever has put down what they had */
rules.buff({ id: 'gave-up', name: 'Gave up', description: 'Has put down their weapon', duration: Infinity, disarm: true, dispellable: false })
/** Goes about in the streets, as long as the wall stands */
rules.buff({ id: 'at-home', name: 'At home', duration: Infinity, invulnerable: true, dispellable: false })
/** Someone of the player's stands with them: the Dreadmarrow wait until that is over */
rules.buff({ id: 'stood-by', name: 'Somebody stands by them', duration: 1.6, stacking: 'refresh', untargetable: true, invulnerable: true })
/** Has a part to play first */
rules.buff({ id: 'on-the-wall', name: 'Out of reach', duration: Infinity, invulnerable: true, untargetable: true, root: true, disarm: true })

export const lose = (world: World, one: Entity, buff: string): void => {
	if (hasBuff(one, buff)) removeBuff(world, one, buff)
}
/** Taken out of the world without having died */
export function gone(world: World, one: Entity | undefined): void {
	if (!one?.alive) return
	if (one.isUnit) world.setHidden(one, true)
	world.kill(one, undefined, false, 'removed')
}
