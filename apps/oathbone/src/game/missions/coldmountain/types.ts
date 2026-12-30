/** What stands on the Cold Mountain alone: the vents the Black Furnace breathes through */
import { rules } from '../../rules'

rules.unit({
	id: 'kilnvent',
	name: 'Kiln vent',
	description: 'The Black Furnace breathes through it. Broken, it has to draw its breath again',
	kind: 'building',
	radius: 1.5,
	footprint: { w: 3, d: 3 },
	stats: { health: 900, armor: 20, magicResist: 20 },
	sight: 7
})

/** Whoever the mission sets against a whole army alone: larger than another of their kind, by a fifth for each stack */
rules.buff({
	id: 'unbowed',
	name: 'Unbowed',
	duration: 1e6,
	dispellable: false,
	maxStacks: 20,
	perStack: true,
	stacking: 'refresh',
	percent: { health: 0.2 }
})

/** In the light of a lamp they have run from all their lives */
rules.buff({ id: 'dazzled', name: 'Dazzled', harmful: true, duration: 4, stacking: 'refresh', stun: true })
