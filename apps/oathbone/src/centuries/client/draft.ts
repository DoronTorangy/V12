/** Who the computers play: drawn before the match, so that those who step out in the Vigil are those who then fight */
import { type Place, PLACES } from '../heroes/index'
import type { Pick } from '../match'
import { SIDES } from '../numbers'
import { PLACE_IDS, placeOf } from './kit'

export type Picks = Partial<Record<number, Partial<Pick>>>

/** The seat of who plays a hero, on the player's own side */
export const seatOf = (hero: string): number => SIDES.sworn.seats[placeOf(hero)]

/** The vows that serve a place, the first of them the one it is usually played with */
export const VOWS_FOR: Record<Place, readonly string[]> = {
	top: ['rc.fetch', 'rc.hobble'],
	jungle: ['rc.claim'],
	middle: ['rc.slip', 'rc.hobble'],
	bottom: ['rc.mend', 'rc.slip', 'rc.unbind'],
	support: ['rc.mend', 'rc.hobble']
}
/** One of the vows that serve a place */
export const vowDrawn = (place: number, random: () => number = Math.random): string => {
	const all = VOWS_FOR[PLACE_IDS[place]]
	return all[Math.floor(random() * all.length)]
}

/** One hero for a seat: one of those made for its place, but none of `not` */
export function drawn(place: number, random: () => number, not: readonly string[] = []): string {
	const made = PLACES[PLACE_IDS[place]].map(({ unit }) => unit.id).filter((id) => !not.includes(id))
	return made[Math.floor(random() * made.length)]
}

/** Everybody's pick once the player has theirs: nobody twice on a side, and either side may have whom the other has */
export function everybody(mine: Pick, random: () => number = Math.random): Picks {
	const own = placeOf(mine.hero)
	const picks: Picks = {}
	for (const [place, seat] of SIDES.sworn.seats.entries())
		picks[seat] = place === own ? mine : { hero: drawn(place, random), vow: vowDrawn(place, random) }
	for (const [place, seat] of SIDES.forsworn.seats.entries()) picks[seat] = { hero: drawn(place, random), vow: vowDrawn(place, random) }
	return picks
}
