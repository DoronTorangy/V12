/** What is in the uncharted wood and nowhere else: the four great trees, the lamps in the branches, the wagons that carry the timber out */
import type { UnitTypeDef } from '@v12-engine/engine'

const STANDS = { kind: 'building', sight: 0, threat: 0, ignored: true } as const satisfies Partial<UnitTypeDef>

/** Those who came along because staying was worse. They sit where the map puts them, and their `look` says how (a clip: `look/wood.ts`) */
const cold = (id: string, name: string): UnitTypeDef => ({
	id,
	name,
	description: 'Has walked nine days. Is not getting up for you',
	kind: 'unit',
	race: 'coldforge',
	radius: 0.4,
	invulnerable: true,
	ignored: true,
	threat: 0,
	sight: 3,
	stats: { health: 60, moveSpeed: 1.6 }
})

/** Those who live in the street, and go in at their doors (`villagers.ts`). Of no race: the veil of theirs would hide them as they go */
const woodfolk = (id: string, name: string, description: string, moveSpeed: number): UnitTypeDef => ({
	...cold(id, name),
	description,
	race: undefined,
	stats: { health: 60, moveSpeed }
})

export const things: UnitTypeDef[] = [
	woodfolk('woodmother', 'Mother of the wood', 'Holds her shawl shut, and counts under her breath', 3.2),
	woodfolk('woodelder', 'One who came through the door', 'Has run once before, and knows how far is far enough', 2.4),
	woodfolk('woodchild', 'Girl of the wood', 'Ten winters or sixty. She wanted to stay and see', 3.3),
	woodfolk('woodsmall', 'Smallest of the wood', 'Still half in the cocoon, and not a sound out of it', 3),
	cold('coldhand', 'Kiln hand'),
	cold('coldmother', 'Mother of the kilns'),
	cold('coldchild', 'Child of the kilns'),
	{
		...STANDS,
		id: 'greattree',
		name: 'Great Tree',
		description: 'Older than any map. It burns once somebody has stood at its roots with fire for long enough',
		radius: 2.6,
		footprint: { w: 5, d: 5 },
		stats: { health: 4000 },
		invulnerable: true,
		burns: { leaves: 'nothing' }
	},
	{
		...STANDS,
		id: 'hanginglamp',
		name: 'Hanging Lamp',
		description: 'Something sees by its light. A blow or two and it is out',
		radius: 0.5,
		footprint: { w: 1, d: 1 },
		sight: 9,
		stats: { health: 60 }
	},
	{
		id: 'logwagon',
		name: 'Timber Wagon',
		description: 'A day of warmth for the mountain, if it gets there',
		kind: 'unit',
		radius: 1.1,
		sight: 6,
		stats: { health: 900, armor: 2, moveSpeed: 2.7 }
	}
]
