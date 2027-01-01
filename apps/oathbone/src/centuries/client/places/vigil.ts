/**
 * The chapel of the Vigil: one's own five in a row, each behind a brazier that lights as they swear, and across the floor the five of the other side, in cold
 * light. Who stands there is said by the screen (`screens/vigil.tsx`); here they step out of the dark, do a gesture, burn
 */
import type { FxHandle } from '@v12-engine/client'
import { BRAZIERS } from '../../../../scripts/maps/menu-centuries'
import type { Shot } from '../../../menu/stage/camera'
import { ease } from '../../../menu/stage/motion'
import type { Place, Stage } from '../../../menu/stage/stage'
import { stageOf } from '../../../menu/stage/world'
import { Company, levelled, type Stood } from './company'

export interface VigilPlace extends Place {
	/** Who stands at a brazier of one's own side: they come, turn to who looks and do a gesture */
	stands(seat: number, hero: string | undefined): void
	/** Who will come to one's own side: fetched now, so that they are there when they do */
	expects(heroes: readonly string[]): void
	/** Whose brazier burns, once they stand at it */
	burns(seat: number, on: boolean): void
	/** The one brazier the player stands at, which the light is on */
	mine(seat: number): void
	/** The other side, one after another; done when they all stand there */
	others(heroes: readonly (string | undefined)[]): Promise<void>
	/** The chapel as it is before anybody comes, and the camera on one's own side */
	empty(): void
}

const WARM: [number, number, number] = [1, 0.56, 0.24]
const COLD: [number, number, number] = [0.5, 0.68, 1]

interface Seat {
	hero?: string
	one?: Stood
	/** It is to burn, and it burns */
	sworn: boolean
	lit: boolean
	light: number
	fire?: FxHandle
}

export function vigilPlace(): VigilPlace {
	let company: Company | undefined
	let theStage: Stage | undefined
	let fires: ((seat: number, on: boolean) => void) | undefined
	const seats: Seat[] = Array.from({ length: 5 }, () => ({ sworn: false, lit: false, light: 0 }))
	let expected: readonly string[] = []
	const across: { hero?: string; one?: Stood; light: number; at: number }[] = Array.from({ length: 5 }, () => ({ light: 0, at: Infinity }))
	let own = 2
	let turned = 0
	let shots: { ours: Shot; theirs: Shot } | undefined
	const spot = (stage: Stage, seat: number, other = false) => {
		const middle = stage.spot(other ? 'other' : 'side')
		return { x: middle.x + (seat - 2) * BRAZIERS.apart * (other ? -1 : 1), z: middle.z }
	}
	const postOf = (stage: Stage, seat: number, hero: string, other = false) => {
		const at = spot(stage, seat, other)
		const eye = stage.spot('camera')
		return {
			at,
			facing: Math.atan2((eye.x - at.x) * 0.6, eye.z - at.z),
			scale: levelled(hero),
			watches: { x: eye.x, y: stage.ground(eye.x, eye.z) + 2, z: eye.z }
		}
	}
	const place: VigilPlace = {
		id: 'centuries-vigil',
		fights: true,
		async build(stage, parts) {
			theStage = stage
			company = new Company(stage, parts)
			await Promise.all([import('folk/view'), import('../../../menu/places/trophyShow'), import('../../../cinematics/kit/looks')])
			const [side, other, eye] = [stage.spot('side'), stage.spot('other'), stage.spot('camera')]
			shots = {
				ours: { eye: { ...eye, x: eye.x + 0.45, z: eye.z - 1.1, h: 2.1 }, look: { x: side.x + 0.45, z: side.z, h: 0.72 }, lens: 42, near: 0.3 },
				theirs: { eye: { x: eye.x, z: eye.z + 2.4, h: 2 }, look: { x: other.x, z: other.z, h: 0.95 }, lens: 42, near: 0.3 }
			}
			stage.camera.cut(shots.ours)
			const { kit } = parts
			const ground = stage.ground(side.x, side.z)
			const lamps = seats.map((_, seat) => {
				const at = spot(stage, seat)
				const bowl = { x: at.x + BRAZIERS.aside, y: ground + 1.1, z: at.z - BRAZIERS.before }
				return {
					bowl,
					fire: kit.lamps.add({
						...bowl,
						y: ground + 1.7,
						color: WARM,
						intensity: 0,
						range: 6.5,
						when: 'always',
						flicker: { amount: 0.16, speed: 2.4 }
					}),
					// (before the brazier burns, a little light from above: enough to know them by)
					dim: kit.lamps.add({ x: at.x - 0.5, y: ground + 4, z: at.z - 2, color: [0.62, 0.72, 0.95], intensity: 0, range: 6, when: 'always' })
				}
			})
			const colds = across.map((_, seat) => {
				const at = spot(stage, seat, true)
				return kit.lamps.add({ x: at.x + 0.6, y: stage.ground(at.x, at.z) + 3.6, z: at.z + 2, color: COLD, intensity: 0, range: 6, when: 'always' })
			})
			fires = (seat, on) => {
				const each = seats[seat]
				if (each.lit === on) return
				each.lit = on
				each.fire?.stop()
				each.fire = on ? kit.fx?.play('campfire', { at: lamps[seat].bowl, scale: 0.8 }) : undefined
				if (on) stage.sound('lamp-lit', 0.9)
			}
			stage.add({
				frame(dt) {
					for (const [seat, each] of seats.entries()) {
						fires?.(seat, each.sworn && !!each.one?.here)
						each.light = ease(each.light, each.lit ? 1 : 0, each.lit ? 3 : 8, dt)
						lamps[seat].fire.set({ intensity: each.light * 0.52 })
						const seen = each.one?.here ? each.one.alpha : 0
						lamps[seat].dim.set({ intensity: seen * (seat === own ? 1.25 : 0.7) * (1 - each.light * 0.55) })
					}
					for (const [seat, each] of across.entries()) {
						if (stage.time >= each.at && each.one && !each.one.here) {
							each.one.here = true
							stage.sound('press-stone', 0.7)
						}
						each.light = ease(each.light, each.one?.here ? 1 : 0, 5, dt)
						colds[seat].set({ intensity: each.light * 1.5 })
					}
				},
				dispose() {
					company = undefined
					for (const each of seats) each.fire?.stop()
					for (const { fire, dim } of lamps) for (const lamp of [fire, dim]) lamp.dispose()
					for (const lamp of colds) lamp.dispose()
					for (const each of seats) Object.assign(each, { hero: undefined, one: undefined, sworn: false, lit: false, light: 0, fire: undefined })
					for (const each of across) Object.assign(each, { hero: undefined, one: undefined, light: 0, at: Infinity })
				}
			})
			// (said before the place stood)
			for (const [seat, each] of seats.entries()) {
				const { hero } = each
				each.hero = undefined
				if (hero) place.stands(seat, hero)
			}
			place.expects(expected)
		},
		expects(heroes) {
			expected = heroes
			const stage = theStage
			if (stage) for (const [seat, hero] of heroes.entries()) void company?.bring(hero, `own ${seat}`, postOf(stage, seat, hero))
		},
		stands(seat, hero) {
			const each = seats[seat]
			if (each.hero === hero) return
			each.hero = hero
			if (!company || !theStage) return
			const was = each.one
			if (!hero) {
				if (was) was.here = false
				each.one = undefined
				return
			}
			void company.bring(hero, `own ${seat}`, postOf(theStage, seat, hero)).then((one) => {
				if (each.hero !== hero || !one) return
				if (each.one && each.one !== one) each.one.here = false
				each.one = one
				if (one.here) return
				one.here = true
				one.gestures()
				company!.clear(
					(name) => name.startsWith('own ') && seats.some((other, at) => name === `own ${at} ${other.hero}` || name === `own ${at} ${expected[at]}`)
				)
			})
		},
		burns(seat, on) {
			const each = seats[seat]
			if (each.sworn === on) return
			each.sworn = on
			// (who has stood there a while does something as they swear)
			if (on && each.one?.alpha === 1) each.one.gestures()
		},
		mine: (seat) => void (own = seat),
		async others(heroes) {
			if (!company || !theStage || !shots) return
			const mine = ++turned
			const stage = theStage
			const coming = Promise.all(
				heroes.map((hero, seat) => (hero ? company!.bring(hero, `other ${seat}`, postOf(stage, seat, hero, true)) : undefined))
			)
			await stage.camera.to(shots.theirs, 1.3)
			const all = await coming
			if (mine !== turned) return
			for (const [seat, one] of all.entries()) Object.assign(across[seat], { one, at: one ? stage.time + 0.15 + seat * 0.38 : Infinity })
			await new Promise((done) => setTimeout(done, 1000 * (0.4 + all.length * 0.38)))
		},
		empty() {
			turned++
			for (const each of across) {
				if (each.one) Object.assign(each.one, { here: false, alpha: 0 })
				Object.assign(each, { one: undefined, at: Infinity, light: 0 })
			}
			for (const [seat, each] of seats.entries()) {
				if (each.one) Object.assign(each.one, { here: false, alpha: 0 })
				Object.assign(each, { hero: undefined, one: undefined, sworn: false })
				fires?.(seat, false)
			}
			expected = []
			if (shots) theStage?.camera.cut(shots.ours)
			company?.clear(() => false)
		}
	}
	return place
}

export const vigil = vigilPlace()
export const vigilStage = stageOf(vigil, 'menu-centuries-chapel')
