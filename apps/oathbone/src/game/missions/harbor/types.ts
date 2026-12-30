/** What stands and swims in Lantern Harbor alone: the great lamp, the sea wall, Fusewick's rafts and stores, and the arms that come for them */
import type { UnitTypeDef } from '@v12-engine/engine'
import { rules } from '../../rules'

/** The sea wall's stretches, from the south to the north, by the names they have on the map */
export const WALLS = ['seawall-1', 'seawall-2', 'seawall-3', 'seawall-4', 'seawall-5'] as const

/** Who lives in the town: those who mend things have their hammers with them, the others go about, stop, and look */
export const TOWNSFOLK = ['townsman', 'harborfisher', 'harborgran', 'harborboy'] as const
type Townsfolk = (typeof TOWNSFOLK)[number]

const townsfolk = (id: Townsfolk, name: string, description: string, moveSpeed: number): UnitTypeDef => ({
	id,
	name,
	description,
	kind: 'unit',
	race: 'brinehold',
	radius: 0.45,
	tags: ['worker'],
	stats: { health: 230, moveSpeed },
	sight: 7
})

const types: UnitTypeDef[] = [
	{
		id: 'greatlamp',
		name: 'The great lamp',
		description: 'The last light on the coast. While it stands, so does the harbour',
		kind: 'building',
		radius: 5,
		footprint: { w: 10, d: 10 },
		stats: { health: 2600, armor: 40, magicResist: 40 },
		sight: 16
	},
	{
		id: 'seawall',
		name: 'Sea wall',
		description: 'It keeps out the sea. It was not made for powder',
		kind: 'building',
		radius: 2,
		footprint: { w: 2, d: 6 },
		stats: { health: 600, armor: 40, magicResist: 40 },
		sight: 5,
		// nobody hacks at stone with a town to burn: only powder brings it down
		ignored: true
	},
	{
		id: 'powderraft',
		name: 'Powder raft',
		description: 'Twenty kegs, a lit fuse, and nobody at the oar',
		kind: 'unit',
		radius: 1.1,
		naval: true,
		tags: ['thing'],
		stats: { health: 260, moveSpeed: 2.3 },
		sight: 4
	},
	{
		id: 'landingraft',
		name: 'Landing raft',
		description: 'As many Shardrunners as will fit, and two more',
		kind: 'unit',
		radius: 1.1,
		naval: true,
		tags: ['thing'],
		stats: { health: 420, moveSpeed: 2.6 },
		sight: 6
	},
	{
		id: 'seaarm',
		name: 'Arm of the deep',
		description: 'There is a great deal more of it further down',
		kind: 'unit',
		radius: 0.8,
		naval: true,
		tags: ['called'],
		stats: { health: 700, armor: 3, moveSpeed: 0, attackDamage: 60, attackSpeed: 0.7, attackRange: 3.4 },
		sight: 11,
		attacks: [{ damagePoint: 0.5, acquisitionRange: 9 }]
	},
	{
		id: 'campkeg',
		name: 'Fusewick’s powder',
		description: 'One spark, and the next one hears of it',
		kind: 'unit',
		radius: 0.4,
		tags: ['thing'],
		stats: { health: 45, moveSpeed: 0 },
		sight: 2,
		// left alone until somebody is told to
		ignored: true
	},
	{
		id: 'powderstore',
		name: 'Powder store',
		description: 'Everything he has. The door does not close any more',
		kind: 'building',
		radius: 2.5,
		footprint: { w: 5, d: 5 },
		stats: { health: 900, armor: 20, magicResist: 20 },
		sight: 8,
		ignored: true
	},
	townsfolk('townsman', 'Harbour folk', 'Has lived behind a wall all their life, and mended all of it', 2.2),
	townsfolk('harborfisher', 'Fisher', 'Forty years at it, and the rope is never put down', 2),
	townsfolk('harborgran', 'Old woman of the quay', 'Has seen worse than you', 1.6),
	townsfolk('harborboy', 'Boy of the harbour', 'Knows every step on the wall, and which one is loose', 2.9)
]
for (const type of types) rules.unit(type)

/** What the townspeople are at where they stand, as their `look` says it (what is then seen of it: `src/look/harbor.ts`) */
export type Work = 'mending' | 'splitting' | 'cheering'
