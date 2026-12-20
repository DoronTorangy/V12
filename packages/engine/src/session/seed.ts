/**
 * A seed of the moment, for a game no other was (the clock: a session's, never the rules'): where every new world made without a seed of its own gets its seed
 * (a map played in a page, on a server, in a worker). The same seed, the same game
 *
 * @beta
 */
export const randomSeed = (): number => Date.now() % 100000
