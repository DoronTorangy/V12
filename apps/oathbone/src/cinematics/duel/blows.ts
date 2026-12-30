/** What the fight does to the air, the ground and the ear: every happening of it answered with sparks, water, blood, mud, a voice (`fight.json`) */
import type { SoundShape } from '@v12-engine/client'
import type { Film } from '../kit'
import type { DuelEffect } from './effects'
import { BURNING, type Fighters } from './cast'
import { type Fighter, HAPPENS, type Happening, heading, placed, steps, where } from './fight'
import { BLACK } from './times'

/** Whose blood is what: hers is slag, and lights the mud; his is black */
const BLOOD: Record<Fighter, { effect: DuelEffect; params?: { color: string; tint: string } }> = {
	ashka: { effect: 'duel-blood-hot' },
	skarneth: { effect: 'duel-blood', params: { color: '#140806', tint: '#2a0d06' } },
	orsen: { effect: 'duel-blood' },
	sylie: { effect: 'duel-blood', params: { color: '#58e05a', tint: '#1d6a2a' } }
}

/** The clashes: what is seen, what is heard, how much the picture shakes */
const CLASHES: Record<string, { effect: DuelEffect; sound: string; shake: number }> = {
	clash: { effect: 'duel-clash', sound: 'duel-clash', shake: 0.16 },
	'clash-huge': { effect: 'duel-clash-huge', sound: 'duel-clash-huge', shake: 0.55 },
	'clash-maul': { effect: 'duel-clash-huge', sound: 'duel-maul', shake: 0.34 },
	'clash-fire': { effect: 'duel-clash-fire', sound: 'duel-clash', shake: 0.26 },
	lock: { effect: 'duel-clash', sound: 'duel-scrape', shake: 0.2 }
}

/** The voices each of them has: what a happening is heard as, where they have not that one */
const VOICES: Record<string, Partial<Record<Fighter, string>>> = {
	effort: { ashka: 'effort', skarneth: 'effort', orsen: 'effort', sylie: 'effort' },
	hurt: { ashka: 'hurt', skarneth: 'hurt', orsen: 'hurt', sylie: 'hurt' },
	strain: { ashka: 'strain', skarneth: 'strain', orsen: 'effort', sylie: 'effort' },
	growl: { skarneth: 'growl' },
	scream: { ashka: 'scream' },
	shout: { orsen: 'shout' },
	roar: { skarneth: 'roar' },
	// (one laugh, from under the breath to his head thrown back: the second happening is in it)
	'laugh-low': { skarneth: 'laugh' }
}

/** Seconds before its moment a sound begins, so that its loudest is on it (`design/duel-sounds.md`) */
const LEADS: Record<string, number> = {
	effort: 0.16,
	hurt: 0,
	scream: 0.5,
	shout: 0.97,
	roar: 0.9,
	growl: 0.3,
	'swing-light': 0.12,
	'swing-heavy': 0.2,
	'maul-swing': 0.2
}

const firstOf = (happening: Happening): Fighter => (Array.isArray(happening.who) ? happening.who[0] : (happening.who ?? 'skarneth')) as Fighter

export function blows(film: Film, cast: Fighters): void {
	const { cut } = film
	for (const happening of HAPPENS) {
		const { t, what, much = 1 } = happening
		const who = firstOf(happening)
		const at = happening.at ? placed(happening.at) : where(who, 'hips', t)
		const rotation = happening.way ? heading(happening.way) : 0
		const fx = (name: DuelEffect, params: object = {}, high = at.h) =>
			void film.fx(name, { at: { x: at.x, z: at.z }, offset: [0, high, 0], params: { much, ...params }, rotation })
		const heard = (name: string, shape: SoundShape = {}) => void cut.audio.sound(name, { at: { x: at.x, z: at.z }, ...shape })
		const bleeds = (amount: number) => {
			const { effect, params } = BLOOD[who]
			fx(effect, { ...params, much: amount })
			film.fx('blood-pool', {
				at: { x: at.x + Math.sin(rotation) * 1.2, z: at.z + Math.cos(rotation) * 1.2 },
				params: {
					size: 0.7 * amount,
					seconds: 200,
					color: who === 'ashka' ? [0.5, 0.12, 0.02] : who === 'sylie' ? [0.1, 0.35, 0.1] : [0.06, 0.02, 0.02]
				}
			})
			heard('duel-cut', { volume: 0.8 + amount * 0.2 })
		}

		const clash = CLASHES[what]
		const voice = VOICES[what]?.[who]
		const lead = LEADS[what] ?? 0
		film.at(film.filmed(t) - lead, () => {
			if (voice) heard(`voice-${who}-${voice}`, { volume: 0.75 + much * 0.2 })
			if (what === 'swing-heavy' || what === 'maul-swing') heard('duel-swing-heavy')
			if (what === 'swing-light') heard('duel-swing-light')
		})
		film.when(t, () => {
			if (clash) {
				fx(clash.effect)
				heard(clash.sound, { volume: 0.7 + much * 0.25 })
				cut.shake(clash.shake * much)
			}
			if (what === 'cut') bleeds(much)
			if (what === 'punch') {
				bleeds(much * 0.5)
				heard('duel-maul', { volume: 0.7, rate: 1.2 })
				cut.shake(0.3 * much)
			}
			if (what === 'maul' || what === 'horn') {
				bleeds(much * 0.8)
				fx('duel-clash-huge', { much: much * 0.6 })
				heard(what === 'horn' ? 'duel-horn-breaks' : 'duel-maul', { volume: 1.2 })
				cut.shake(0.5 * much)
			}
			if (what === 'fall' || what === 'ground') {
				fx('duel-mud', {}, 0.05)
				heard(what === 'fall' ? 'duel-fall' : 'duel-ground', { volume: 0.7 + much * 0.25 })
				cut.shake(0.22 * much)
			}
			if (what === 'grab' || what === 'raised') heard('duel-armour')
			if (what === 'blade-falls') heard('duel-clash', { volume: 0.4, rate: 0.9, lowpass: 5000 })
			if (what === 'crawl') heard('duel-step', { volume: 0.6 })
			if (what === 'ignite') {
				heard('duel-ignite', { volume: 1.1 })
				film.flash(film.time, 0.12, 0.5)
			}
		})
		if (what === 'slide') slides(film, who, t, happening.long ?? 1, much)
		if (/^(swing|maul-swing|effort)/.test(what)) streak(film, cast, who, t)
	}

	for (const who of Object.keys(cast) as Fighter[])
		for (const { t, at } of steps(who)) {
			const heavy = who === 'skarneth' || who === 'orsen'
			const comes = { orsen: 36.6, sylie: 39.4, ashka: 0, skarneth: 0 }[who]
			if (t < comes) continue
			film.when(t, () => {
				film.fx('duel-step', { at: { x: at.x, z: at.z }, params: { much: heavy ? 0.7 : 0.45 } })
				void cut.audio.sound(heavy ? 'duel-step-heavy' : 'duel-step', { at: { x: at.x, z: at.z }, volume: heavy ? 0.6 : 0.4 })
			})
		}

	burns(film, cast, 22, 32.9, 1, 1)
	// (beside two others now: as bright as before it would make copper of all three)
	burns(film, cast, 58.6, 200, 0.8, 0.35)
	breathes(film)
	wings(film)
}

/** Mud ploughed up under somebody's feet, or under all of them, for as long as they slide */
function slides(film: Film, who: Fighter, t: number, long: number, much: number): void {
	film.when(t, () => void film.cut.audio.sound('duel-slide', { at: where(who, 'hips', t), volume: 0.6 + much * 0.2 }))
	const parts = ['footL', 'footR'] as const
	film.flow(film.filmed(t), film.filmed(t + long), () => {
		const made = parts.map((part) => film.fx('duel-slide', { at: where(who, part, t), params: { much } }))
		return {
			frame: (time) =>
				made.forEach((each, i) => {
					const { x, z } = where(who, parts[i], film.world(time))
					each?.move({ at: { x, z } })
				}),
			end: () => made.forEach((each) => each?.stop())
		}
	})
}

/** The light a blade draws in the rain, about the moment of a blow */
function streak(film: Film, cast: Fighters, who: Fighter, t: number): void {
	const actor = cast[who].at(t)
	const burning = who === 'ashka' && ((t > 22 && t < 32.9) || t > 58.6)
	film.during(film.filmed(t - 0.02), film.filmed(t + 0.42), () => {
		const color = burning ? [1, 0.45, 0.1] : who === 'skarneth' ? [0.5, 0.34, 0.24] : [0.55, 0.62, 0.72]
		const played = film.fx('film-swing', { on: actor.prop.id, point: 'edge', params: { color: color as never, width: burning ? 0.5 : 0.2 } })
		return () => played?.stop()
	})
}

/** The brand burns, between two seconds of the fight */
function burns(film: Film, cast: Fighters, from: number, until: number, much: number, light: number): void {
	const ends = Math.min(film.filmed(until), BLACK)
	film.during(film.filmed(from), ends, () => {
		// (whoever of hers is there: she is another model from her wound on)
		const { id } = cast.ashka.at(film.world(film.time)).prop
		const flames = BURNING.map((point) => film.fx('duel-brand', { on: id, point, params: { much } }))
		const thrown = film.fx('duel-brand-light', { on: id, point: BURNING[2], params: { much: light } })
		const roars = film.cut.audio.sound('duel-brand', { at: id, loop: true, volume: 0.5, in: 0.4 })
		return () => {
			for (const each of [...flames, thrown]) each?.stop()
			void Promise.resolve(roars).then((sound) => (sound as { stop?: (fade?: number) => void } | undefined)?.stop?.(0.4))
		}
	})
}

/** Breath before their mouths, while they stand: hers quick, his slow */
function breathes(film: Film): void {
	const breath = (who: Fighter, from: number, until: number, every: number, much: number) => {
		for (let t = from; t < until; t += every)
			film.when(t, () => {
				const at = where(who, 'head', t)
				const east = who === 'skarneth' ? -1 : 1
				film.fx('duel-breath', {
					at: { x: at.x + east * 0.3 * much, z: at.z },
					offset: [0, at.h, 0],
					rotation: (east * Math.PI) / 2,
					params: { much }
				})
				if (who === 'ashka') void film.cut.audio.sound('voice-ashka-breath', { at, volume: 0.35 })
			})
	}
	breath('ashka', 0.4, 2.8, 1.3, 1)
	breath('skarneth', 0.8, 2.8, 2.2, 1.8)
	breath('ashka', 26.8, 30.4, 1.2, 1)
	breath('skarneth', 26.9, 30.4, 1.7, 1.8)
	breath('ashka', 34.2, 38, 1.1, 1)
	for (const who of ['ashka', 'orsen', 'sylie'] as const) breath(who, 68.8, 97.8, who === 'ashka' ? 1.5 : 2.3, who === 'orsen' ? 1.3 : 1)
	breath('skarneth', 77, 97.8, 2.1, 1.8)
}

/** Sylie's wings, where they carry her */
function wings(film: Film): void {
	for (const t of [39.25, 39.7, 46.5, 51.6, 57.2])
		film.when(t, () => void film.cut.audio.sound('duel-wings', { at: where('sylie', 'hips', t), volume: 0.9 }))
}
