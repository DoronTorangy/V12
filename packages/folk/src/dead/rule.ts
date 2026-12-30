/** How much of each there is about the dead who get up, for the tests, the descriptions and the balance */
export const DEAD = {
	/** How near one of the Dreadmarrow has to stand for a body to stir, and seconds until it does (`soon`: with what the Bone Mill finds out) */
	stirs: { reach: 7, after: 3, soon: 1.8 },
	/** Who of the living stands this near a body keeps it down */
	held: 1.5,
	/** Seconds a body lies where the Dreadmarrow are about, and how near they have to be as it falls for that */
	lies: { seconds: 16, reach: 18 },
	/** Seconds on the ground before one is up */
	rises: 2.6,
	/** What is left of one: the parts of its health, blow, pace and walk that are gone */
	less: { health: 0.55, damage: 0.42, strikes: 0.15, walks: 0.22 },
	/** The part of its health that rots off a second, what a kill gives back of it, and seconds a kill holds it off (`slow`: with what the Bone Mill finds out) */
	rot: { part: 0.045, slow: 0.026, kill: 0.25, fed: 7 },
	/** How many one player holds up at once, by the supply they took alive (`more`: on top, with a Throne of Promises) */
	grip: { most: 12, more: 12 },
	/** From how much on the ground counts as dead (`withers`), and how far round a Grave Furnace it is */
	ground: { from: 0.5, furnace: 12 },
	/** Bodies a world keeps lying at once, the oldest gone first */
	bodies: 90
} as const
