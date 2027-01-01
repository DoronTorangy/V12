/** Who the computers play: drawn before the match, so that those who step out in the Vigil are those who then fight */
import { PLACES } from '../heroes/index'
import type { Pick } from '../match'
import { SIDES } from '../numbers'
import { PLACE_IDS, placeOf } from './kit'

export type Picks = Partial<Record<number, Partial<Pick>>>

/** The seat of who plays a hero, on the player's own side */
export const seatOf = (hero: string): number => SIDES.sworn.seats[placeOf(hero)]

/** One hero for a seat: one of those made for its place, but none of `not` */
function drawn(place: number, random: () => number, not: readonly string[] = []): string {
	const made = PLACES[PLACE_IDS[place]].map(({ unit }) => unit.id).filter((id) => !not.includes(id))
	return made[Math.floor(random() * made.length)]
}

/** Everybody's pick once the player has theirs: nobody twice on a side, and either side may have whom the other has */
export function everybody(mine: Pick, random: () => number = Math.random): Picks {
	const own = placeOf(mine.hero)
	const picks: Picks = {}
	for (const [place, seat] of SIDES.sworn.seats.entries()) picks[seat] = place === own ? mine : { hero: drawn(place, random) }
	for (const [place, seat] of SIDES.forsworn.seats.entries()) picks[seat] = { hero: drawn(place, random) }
	return picks
}

/** The friends' picks while the player still looks: one for each place, so that none is left open when the player's own is known */
export const friends = (random: () => number = Math.random): string[] => PLACE_IDS.map((_, place) => drawn(place, random))
