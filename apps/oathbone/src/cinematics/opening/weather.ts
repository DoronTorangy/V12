/** The opening's light, weather, grade and music: what the sky does while the people do the rest (`design/opening.md`, "Light, weather, grade") */
import score from '../../look/breaking.json'
import { environments } from '../../look/environments'
import { type Film, sound } from '../kit'

const DAWN = environments.meeting
/** The dawn's light as the film has it: the map's, with the sun lower and round behind the Meetstone, brighter against a darker shade */
const LOW_SUN = {
	...DAWN.light,
	sunAround: 215,
	sunUp: 16,
	sun: 2,
	ambient: 1.05,
	ambientColor: [0.6, 0.68, 1] as [number, number, number],
	ground: [0.56, 0.5, 0.52] as [number, number, number]
}

export function weather(film: Film): void {
	const { cut } = film
	const wind = (strength: number, gusts: number) => ({ ...DAWN.wind, strength, gusts })

	// the score, part by part on its cue; the land's own air goes out with the wind
	for (const part of Object.values(score.parts)) film.set(part.at, () => cut.audio.music(part.music, { crossfade: part.at === 0 ? 0 : 0.4 }))
	film.set(77, () => cut.audio.volume('ambience', 0.05, 2.5))
	film.set(93, () => cut.audio.volume('ambience', 0.6, 1))
	film.set(147, () => cut.audio.volume('ambience', 0, 0.2))
	film.set(161, () => cut.audio.volume('ambience', 1, 1))
	film.set(188, () => cut.audio.volume('ambience', 0, 2))

	// dawn, warm and calm: the sun low behind the ring, so that whoever stands in it has a rim of light and a long shadow toward us
	film.set(0, () => cut.env.apply({ light: LOW_SUN, fog: { ...DAWN.fog, start: 13, end: 330 } }, 0))
	film.grade(0, { saturation: 1.08, bloom: 0.3, exposure: 1.02, vignette: 0.12 })
	// the long quiet: a cloud's shade, the wind gone, the first snow
	film.set(77, () => cut.env.apply({ wind: wind(0, 0) }, 2.5))
	film.grade(81, { saturation: 0.92, exposure: 0.9, tintAmount: 0.12, vignette: 0.2 }, 4)
	film.grade(77, { tint: [0.75, 0.82, 1] })
	film.set(89, () => cut.env.apply({ weather: { kind: 'snow', amount: 0.12 } }, 4))
	// the fight: gusts, thin cloud, grain
	// (a harder light on the two: the low sun warm and strong on one side, the shade deep and cold, haze behind them)
	film.set(93, () =>
		cut.env.apply(
			{
				wind: wind(0.8, 1),
				weather: { kind: 'snow', amount: 0.3 },
				light: { ...LOW_SUN, sun: 2.8, sunColor: [1, 0.78, 0.52], ambient: 0.78, ambientColor: [0.5, 0.62, 1] },
				fog: { ...DAWN.fog, start: 9, end: 190 }
			},
			2
		)
	)
	film.grade(95, { contrast: 1.16, grain: 0.15, exposure: 0.95, vignette: 0.32 }, 2)
	film.set(111, () => cut.env.apply({ wind: wind(1.6, 1), weather: { kind: 'snow', amount: 0.6 }, sky: [0.42, 0.47, 0.58] }, 1.5))
	film.set(131, () => cut.env.apply({ wind: wind(0.5, 0.3), weather: { kind: 'snow', amount: 1 } }, 3))
	film.grade(135, { saturation: 0.6, vignette: 0.4, tintAmount: 0.2 }, 4)
	// the stone breaks: white, then a silver day with no sun in it
	film.flash(147, 1, 0.45)
	film.set(147.1, () =>
		cut.env.apply(
			{
				wind: wind(0, 0),
				sky: [0.6, 0.62, 0.66],
				fog: { ...DAWN.fog, color: [0.7, 0.72, 0.76], start: 80, end: 320 },
				light: { ...LOW_SUN, sun: 0.5, sunColor: [0.82, 0.86, 1], ambient: 1.05 }
			},
			0
		)
	)
	// (one hard second with no colour in it, as if a lamp had gone out; then the grey)
	film.grade(147.4, { saturation: 0, exposure: 0.62, contrast: 1.3, bloom: 0 }, 0.15)
	film.grade(149.2, { saturation: 0.4, exposure: 0.95, contrast: 1.15, tintAmount: 0.3, bloom: 0.3, vignette: 0.3 }, 1)
	// the borders: each its own sick colour
	film.set(161, () => cut.env.apply({ wind: wind(1.8, 1), weather: { kind: 'rain', amount: 0.5 } }, 2))
	film.grade(161, { saturation: 0.8, exposure: 0.85, tintAmount: 0.25 }, 1)
	film.grade(161, { tint: [0.7, 1, 0.85] })
	film.set(168, () => cut.env.apply({ wind: wind(1.4, 0.8), weather: { kind: 'snow', amount: 0 } }, 1))
	film.grade(168.5, { saturation: 1.15, exposure: 0.95, tintAmount: 0.2, bloom: 0.6 }, 0.5)
	film.grade(168, { tint: [1, 0.8, 0.55] })
	film.set(175, () => cut.env.apply({ wind: wind(0.6, 0.4), weather: { kind: 'snow', amount: 1 } }, 2))
	film.grade(176, { saturation: 0.9, tintAmount: 0.1 }, 1)
	// the sun gutters three times, and goes out
	film.grade(182, { saturation: 1, exposure: 1, tintAmount: 0, bloom: 0.4, vignette: 0.2, grain: 0.1 }, 0.3)
	for (const [at, exposure] of [
		[184.2, 0.45],
		[184.5, 1],
		[185.3, 0.3],
		[185.7, 0.9],
		[186.4, 0.2],
		[186.7, 0.75],
		[187.6, 0.06]
	] as const)
		film.grade(at, { exposure }, 0.15)
	film.set(187.6, () =>
		cut.env.apply(
			{
				weather: { kind: 'snow', amount: 0 },
				sky: [0.02, 0.02, 0.05],
				fog: { color: [0.03, 0.03, 0.07], start: 20, end: 160 },
				light: { ...LOW_SUN, sun: 0.12, sunColor: [0.55, 0.55, 1], ambient: 0.5, ambientColor: [0.5, 0.42, 0.95], ground: [0.16, 0.12, 0.3] }
			},
			0
		)
	)
	film.grade(188.6, { exposure: 0.7, saturation: 0.9 }, 0.8)
	film.grade(187.6, { tint: [0.7, 0.6, 1] })
	film.grade(193, { exposure: 1.05, tintAmount: 0.1, vignette: 0.6, saturation: 1.1, bloom: 0.7 }, 1)

	sound(film, 0.75, 'far-horn', { volume: 0.5 })
	sound(film, 131, 'time-slows')
	sound(film, 147, 'stone-breaks')
	sound(film, 161, 'sea-stands-up')
	sound(film, 168, 'grass-burns')
	sound(film, 175, 'snow-on-fire')
	sound(film, 182, 'sun-goes-out')
	for (const at of [133, 135.2, 137.4, 139.8, 142.4, 145.2]) sound(film, at, 'heartbeat', { volume: 0.8 })
}
