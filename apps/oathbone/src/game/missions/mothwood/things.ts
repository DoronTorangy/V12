/** What stands in the moth wood and nowhere else: lamps that can be put out, cocoons with somebody in them, webs across a way, the moon-lamp */
import type { UnitTypeDef } from '@v12-engine/engine'

const STANDS = { kind: 'building', radius: 0.5, footprint: { w: 1, d: 1 }, sight: 3, threat: 0 } as const satisfies Partial<UnitTypeDef>

export const things: UnitTypeDef[] = [
	{
		...STANDS,
		id: 'nightlamp',
		name: 'Rose Lamp',
		description: 'Whoever stands in its light is seen, faded or not. One arrow puts it out, and whoever keeps watch nearby comes to look',
		// one blow of anybody's
		stats: { health: 5 },
		// nobody shoots at it who was not told to: they would give themselves away
		ignored: true
	},
	{
		...STANDS,
		id: 'heldlamp',
		name: 'Cocoon',
		description: 'A lampkeeper is held in it. Stand by it to cut it open',
		stats: { health: 500 },
		invulnerable: true,
		ignored: true
	},
	{
		...STANDS,
		id: 'webwall',
		name: 'Web',
		description: 'It bars the way. A few blows cut it, and nobody hears',
		radius: 1.5,
		footprint: { w: 3, d: 3 },
		stats: { health: 90 },
		ignored: true
	},
	{
		...STANDS,
		id: 'moonlamp',
		name: 'Moon-lamp',
		description: 'Dark for as long as anybody remembers. Lampkeepers who stand by it give it their light',
		radius: 1,
		footprint: { w: 2, d: 2 },
		sight: 8,
		stats: { health: 2400, armor: 4 }
	}
]
