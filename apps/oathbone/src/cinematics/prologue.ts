/**
 * The prologue, "The Red Centuries" (`design/script/1-the-war.md`): one hill, one field, one stream, and four hundred years on them.
 * It is the first thing anybody sees of the game. Its parts, in `prologue/`:
 *
 * 	spring		nobody; then three peoples over three ridges, and a child who waves
 * 	first		thirty people with tools; the bone
 * 	years		the long shot round the hill: every time round, another year
 * 	keeper		the one who found the bone, on the hill every year of it
 * 	debris		what each year leaves on the field
 * 	duel		the two in the mud; the one who eats; the woman who turns the dead over
 * 	under		snow; down through the earth; black, and a breath
 * 	weather		the seasons, the land's dying, fire, music, what goes on under it
 * 	light		the lamps and the air of each period, the lightning, and how near the long shot goes
 * 	strewn		the helmets and skulls that lie about the two in the mud, and are kicked
 *
 * When each begins is in `prologue/times.ts`, where everything is in `prologue/places.ts`
 */
import type { Cinematic } from '@v12-engine/client'
import { makeFilm, quietSkip } from './kit'
import { debris } from './prologue/debris'
import { duel } from './prologue/duel'
import { first } from './prologue/first'
import { keeper } from './prologue/keeper'
import { light } from './prologue/light'
import { spring } from './prologue/spring'
import { ENDS, PACE } from './prologue/times'
import { under } from './prologue/under'
import { weather } from './prologue/weather'
import { years } from './prologue/years'

export const PROLOGUE = 'prologue.centuries'

const centuries: Cinematic = async (cut, params) => {
	const film = makeFilm(cut, { seconds: ENDS, from: Number(params?.t) || 0, friends: [] })
	quietSkip(film)
	film.pace(...PACE)
	weather(film)
	light(film)
	const workers = await spring(film)
	await first(film, workers)
	const fallen = await years(film)
	await Promise.all([debris(film, fallen), keeper(film), duel(film), under(film)])
	await film.play()
}

export const prologue: Record<string, Cinematic> = { [PROLOGUE]: centuries }
