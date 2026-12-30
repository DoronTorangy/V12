/**
 * What the sky, the land and the ear do while the people do the rest: the season of each year (changed while the stone is before the
 * lens), how far the land is dead, the fires, the music, and the sounds that belong to no blow
 */
import type { Vec2 } from '@v12-engine/engine'
import { type Film, sound } from '../kit'
import { dying } from './land'
import { HILL_FIRE } from './keeper'
import { DUEL, FIELD, HILL, out, STONE, TREE } from './places'
import { SEASONS } from './seasons'
import { DEPTHS } from './under'
import { BLACK, DUEL_BEGINS, ENDS, FIRST_FIGHT, LONG_SHOT, SNOW_BEGINS, UNDER_BEGINS, WIPES } from './times'

/** The frames the stone covers the picture for: what changes at a wipe changes this long before the stone is in the middle of it */
const BEHIND = 0.12

export function weather(film: Film): void {
	const { cut } = film
	const season = (at: number, name: keyof typeof SEASONS, over = 0) => film.set(at, () => cut.env.apply(SEASONS[name], over))
	/** A fire that burns between two seconds: its flames, and what else it is made of */
	const burns = (from: number, until: number, at: Vec2, effects: readonly string[], scale = 1, high = 0) =>
		film.during(from, until, () => {
			const made = effects.map((name) => cut.fx(name, { at, offset: [0, high, 0], scale }))
			return () => made.forEach((each) => each?.stop())
		})
	const [winter, summer, night, last] = WIPES.map((wipe) => wipe - BEHIND)

	// ---- the seasons
	season(0, 'spring')
	film.grade(0, { saturation: 0.84, bloom: 0.45, exposure: 0.94, contrast: 1.12, vignette: 0.26 })
	// a cloud comes over when the arm is put down, and stays
	season(FIRST_FIGHT - 5.5, 'grey', 5)
	film.grade(FIRST_FIGHT - 3, { saturation: 0.52, bloom: 0.2, exposure: 0.92, contrast: 1.17, vignette: 0.34, grain: 0.08 }, 3)
	season(winter, 'winter')
	film.grade(winter, { saturation: 0.72, exposure: 0.98, contrast: 1.16, vignette: 0.32 })
	season(summer, 'summer')
	film.grade(summer, { saturation: 0.9, exposure: 0.96, contrast: 1.2, bloom: 0.45, vignette: 0.34 })
	season(night, 'night')
	film.grade(night, { saturation: 0.8, exposure: 1.08, contrast: 1.16, bloom: 0.55, vignette: 0.36 })
	season(last, 'mud')
	film.grade(last, { saturation: 0.8, exposure: 1.34, contrast: 1.12, bloom: 0.4, vignette: 0.36, grain: 0.08 })
	season(SNOW_BEGINS - 3.5, 'snow', 6)
	film.grade(SNOW_BEGINS + 2, { saturation: 0.45, exposure: 1.12, contrast: 1.1, vignette: 0.32 }, 5)
	// snow lies on it, and is carried low over it
	film.during(SNOW_BEGINS - 2, UNDER_BEGINS, () => {
		const drifts = [0, 60, 120, 180, 215, 250, 300].map((lies, i) => cut.fx('snow-drift', { at: out(HILL, lies, 12 + (i % 3) * 8), scale: 3.2 }))
		return () => drifts.forEach((each) => each?.stop())
	})
	// under the grass: the sky's light at first; then less of it, and more of another that comes from below
	season(UNDER_BEGINS - 0.1, 'earth')
	film.grade(UNDER_BEGINS - 0.1, { saturation: 0.8, exposure: 1.08, contrast: 1.08, vignette: 0.36, bloom: 0.3 })
	season(DEPTHS.roots, 'deep', DEPTHS.stops - DEPTHS.roots)
	film.grade(DEPTHS.rock, { saturation: 1, exposure: 1.2, contrast: 1.1, vignette: 0.4, bloom: 0.7 }, 5)
	// (the eye is its own light: no glare over it, or it is a hole of white)
	film.grade(DEPTHS.stops, { saturation: 1, exposure: 1.1, contrast: 1.1, vignette: 0.4, bloom: 0.18 }, 1.2)

	// ---- the land: trodden where they first fought, then the field, the hill, and at last as far as one sees
	dying(film, [
		{ at: FIRST_FIGHT + 4, much: 0.25 },
		{ at: FIRST_FIGHT + 17, much: 0.5 },
		// (in winter nothing is green anywhere; the grass comes back each year after, on less of the field)
		{ at: winter, much: 3.6, snow: true },
		{ at: summer, much: 1.3, pale: 60 },
		{ at: night, much: 2, pale: 115 },
		{ at: last, much: 3.6 },
		{ at: SNOW_BEGINS - 0.2, much: 3.6, snow: true }
	])
	// petals over the field, the first spring and never again
	film.during(0, FIRST_FIGHT + 3, () => {
		const made = [
			cut.fx('petals', { at: FIELD, scale: 3, params: { rate: 1.2 } }),
			// pollen and midges in the low sun, and the night's haze still in the hollows
			...[FIELD, out(FIELD, 200, 22), out(FIELD, 40, 20), out(HILL, 250, 26), out(HILL, 110, 24)].map((at) =>
				cut.fx('fireflies', { at, params: { radius: 15, rate: 16, color: '#fff3c8' } })
			),
			...[out(HILL, 300, 44), out(HILL, 60, 46)].map((at) => cut.fx('ground-mist', { at, scale: 1.6 }))
		]
		return () => made.forEach((each) => each?.stop())
	})

	// ---- fire: the oak burns one summer, and is a black trunk from then on; fires in the rain that autumn
	burns(summer, night + 0.05, TREE, ['fire', 'smoke', 'embers'], 3.4, 5.5)
	burns(summer, night + 0.05, TREE, ['fire'], 2.2, 2.5)
	burns(summer, night + 0.05, out(HILL, 141, 20.5), ['fire', 'smoke'], 1.6, 0.8)
	film.set(summer - 0.05, () => cut.audio.sound('house-burns', { at: TREE, volume: 0.9 }))
	for (const [lies, far] of [
		[148, 12.4],
		[176, 14.5],
		[204, 12.2],
		[232, 14.2],
		[160, 26.5],
		[190, 28.2],
		[222, 26.8],
		[250, 27.4]
	])
		burns(night, last + 0.05, out(HILL, lies, far), ['campfire'], 1.5, 0.2)
	burns(night, last + 0.05, out(STONE, 20, 4.5), ['torch'], 1.4, 1.6)
	burns(night, last + 0.05, HILL_FIRE, ['campfire'], 1.3, 0.2)
	// the last of the light in the last of the years: something burns behind the two, and nobody puts it out
	burns(last, SNOW_BEGINS - 2, out(DUEL, 20, 9), ['fire', 'smoke'], 1.5, 0.3)

	// ---- the music: the morning, the sight of the others, the fight, the years; then none for a long while
	film.set(0, () => cut.audio.music('breaking-dawn', { crossfade: 0, volume: 0.8 }))
	film.set(24, () => cut.audio.music('breaking-asking', { crossfade: 2 }))
	film.set(FIRST_FIGHT, () => cut.audio.music('breaking-dark', { crossfade: 0.4 }))
	film.set(FIRST_FIGHT + 19, () => cut.audio.music('breaking-slow', { crossfade: 1.5 }))
	film.set(LONG_SHOT, () => cut.audio.music('battle-last', { crossfade: 1.2 }))
	film.set(DUEL_BEGINS - 2.5, () => cut.audio.music(null, { crossfade: 4 }))
	film.set(SNOW_BEGINS + 0.5, () => cut.audio.music('last-dawn', { crossfade: 3, volume: 0.55 }))
	film.set(UNDER_BEGINS - 0.5, () => cut.audio.music(null, { crossfade: 3 }))
	film.set(BLACK + 6.6, () => cut.audio.music('title', { crossfade: 2.5 }))
	// the land's own air: there under everything, gone under the earth
	film.set(UNDER_BEGINS, () => cut.audio.volume('ambience', 0, 2))
	film.set(ENDS - 0.5, () => cut.audio.volume('ambience', 1, 0.5))

	// ---- what goes on under it: wind over the grass, the noise of two armies, the rain, and wind again when nobody is left to make a noise
	const goesOn = (from: number, until: number, name: string, volume: number) =>
		film.during(from, until, () => {
			const played = cut.audio.sound(name, { volume, loop: true })
			return () => played?.stop()
		})
	goesOn(0, FIRST_FIGHT, 'duel-wind', 0.14)
	goesOn(FIRST_FIGHT, LONG_SHOT, 'duel-wind', 0.26)
	goesOn(winter, last, 'duel-army-living', 0.42)
	goesOn(winter, summer, 'duel-wind', 0.5)
	goesOn(night, last, 'duel-rain', 0.6)
	goesOn(last, SNOW_BEGINS - 5.4, 'duel-rain', 0.28)
	goesOn(last, SNOW_BEGINS - 5.4, 'duel-wind', 0.34)
	goesOn(SNOW_BEGINS, UNDER_BEGINS, 'duel-wind', 0.2)

	// ---- the sounds that belong to no blow
	sound(film, 12.2, 'far-horn', { volume: 0.35 })
	sound(film, LONG_SHOT + 0.4, 'war-drums', { volume: 0.7 })
	sound(film, winter + 0.2, 'far-horn', { volume: 0.6 })
	sound(film, summer + 0.2, 'grass-burns', { volume: 0.8 })
	sound(film, summer + 4, 'war-drums', { volume: 0.8 })
	sound(film, winter + 0.6, 'duel-charge', { volume: 0.5 })
	sound(film, summer + 1, 'duel-horns', { volume: 0.5 })
	sound(film, night + 0.3, 'gatherhorn', { volume: 0.6 })
	sound(film, last + 0.2, 'far-horn', { volume: 0.4 })
	sound(film, DUEL_BEGINS - 1, 'crows-leave', { at: FIELD, volume: 0.6 })
	sound(film, SNOW_BEGINS + 1, 'snowflake', { volume: 0.5 })
	// what is under all of it: slow, and then it breathes in
	for (const at of [
		UNDER_BEGINS + 5,
		UNDER_BEGINS + 8,
		UNDER_BEGINS + 10.6,
		UNDER_BEGINS + 12.8,
		UNDER_BEGINS + 14.6,
		DEPTHS.stops,
		DEPTHS.opens + 0.9
	])
		sound(film, at, 'heartbeat', { volume: 0.45 + (at - UNDER_BEGINS) * 0.03 })
	sound(film, DEPTHS.opens, 'kiln-stirs', { volume: 0.6 })
	sound(film, BLACK + 0.5, 'drownedlung', { volume: 1 })
}
