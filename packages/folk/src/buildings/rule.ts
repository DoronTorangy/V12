/** How much of each there is, for the tests, the descriptions and the balance */
export const BASE_RULE = {
	/** How near a Bloodpool brings the tide */
	bloodpool: { reach: 10 },
	/** Work done over what a building would, seconds of it, the part of its health it burns meanwhile, and what it never burns below */
	stoke: { faster: 0.5, lasts: 20, burns: 0.2, spares: 0.25, reach: 12, cooldown: 45 },
	/** Seconds to pack up and to pitch again */
	pack: { packs: 3, pitches: 4 },
	/** How far a Howling Mast's wind blows, how much faster it makes them */
	howlingmast: { reach: 12, faster: 0.2 },
	/** How far a Blind Lantern hides, from how near what it hides is seen all the same */
	blindlantern: { reach: 10, seen: 4 },
	/** What an attack does to a building: engines take them down, shot and spell hardly scratch them */
	against: { siege: 1.7, shot: 0.6, magic: 0.65 },
	/** What a markstone is for: how near one has to stand and for how long, gold every so many seconds, health a second to its holder's own */
	markstone: { reach: 5, time: 12, gold: 10, every: 5, heals: 6, healReach: 8 }
} as const
