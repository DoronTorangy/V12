/**
 * The one we can follow through the long shot: the fisher who found the bone. Whoever holds the hill that year, he is on top of it,
 * under the oak, with the thing in his hand, and each time the camera has come round he is older in what he does: he holds it up
 * over them in the first winter; he is on his knees before the oak the summer it burns; he sits at a fire in the rain; and in the
 * last year he lies under the black trunk, and the bone with him. That is where it is buried
 */
import { type Actor, type Film } from '../kit'
import { between, many, one } from './cast'
import { heading, HILL, out, TREE } from './places'
import { KILN, SALT } from './players'
import { WIPES } from './times'

/** Where on the hilltop he is each year, from the oak: toward the side the war comes from */
const STANDS = out(TREE, 205, 3.4)
const KNEELS = out(TREE, 190, 5.2)
/** The fire he sits at in the autumn (`weather.ts` lights it) */
export const HILL_FIRE = out(TREE, 215, 4.6)
const SITS = out(HILL_FIRE, 120, 1.3)
const LIES = out(TREE, 200, 2.6)

export async function keeper(film: Film): Promise<void> {
	const w = (second: number) => film.world(second)
	const [he, sworn] = await Promise.all([
		one(film, 'netmender', { owner: SALT, holds: 'holy_bone' }),
		many(film, 'ashraker', 3, { owner: KILN, armed: false })
	])
	const has = (who: Actor, clip: string) => who.prop.clips.includes(clip)
	const [winter, summer, night, last] = WIPES
	between(he, w(winter))

	// the first winter: over his head, where all of them can see it; and three who have sworn kneel to it
	he.stand(w(winter), STANDS, heading(HILL, STANDS)).play(w(winter), 'Idle_A', { loop: true })
	he.acting.gesture(winter - 0.5, summer, 'holdUp', 1, 'r')
	sworn.forEach((who, i) => {
		const place = out(STANDS, 130 + i * 50, 1.9)
		who.stand(w(winter), place, heading(place, STANDS))
		who.play(w(winter) - 5, has(who, 'Kneel_Idle') ? 'Kneel_Idle' : 'Idle_A', { loop: true, from: i })
		between(who, w(winter), w(summer))
	})
	// the summer the oak burns: on his knees before it, the thing held out to the fire, as if that would do anything
	he.stand(w(summer), KNEELS, heading(KNEELS, TREE)).play(w(summer) - 5, has(he, 'Kneel_Idle') ? 'Kneel_Idle' : 'Idle_A', { loop: true })
	he.acting.gesture(summer, night, 'holdOut', 1, 'r')
	// the autumn, at night, in the rain: an old man at a fire
	he.stand(w(night), SITS, heading(SITS, HILL_FIRE)).play(w(night) - 5, has(he, 'Sit_Fire') ? 'Sit_Fire' : 'Idle_A', { loop: true })
	// the last year: under what is left of the oak
	he.stand(w(last), LIES, 2.2).play(w(last) - 20, has(he, 'Lie_Dead') ? 'Lie_Dead' : 'Death_A', { loop: has(he, 'Lie_Dead') })
	he.ends(w(last) - 21)
}
