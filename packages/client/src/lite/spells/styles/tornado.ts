/**
 * A whirlwind (the client's `spells/tornado.ts`): it forms where the caster stands while the ability is cast, and
 * travels with what the ability sends on its way. Six rings of a funnel, each wider than the one below, swaying and
 * turning, seen through; nine bits of dust flung round it; all of it grown from nothing and gone back to it
 */
import { noise, type Rgb } from '#client/client/spells/types'
import type { KitCopy, KitPlace } from '../../kit/draw'
import { box, cylinder } from '../../kit/shapes'
import type { LiteSpellContext, LiteSpellStyle } from '../context'

/** How wide a tornado is drawn, compared to how wide it hits */
const WIDTH = 0.7
const ALPHA = 0.38
const SEGMENTS = 6
const DEBRIS = 9
/** Seconds a tornado takes to come apart once it is over */
const FADE = 0.25

interface Tornado {
	x: number
	y: number
	z: number
	segments: KitCopy[]
	debris: KitCopy[]
	/** Size it is heading for */
	size: number
	shown: number
	grows?: number
	left?: number
	ending: boolean
}

/** What a whirlwind carries with it: a little darker than the wind */
const dustOf = (color: Rgb): Rgb => [color[0] * 0.75, color[1] * 0.75, color[2] * 0.7]

export function tornado(context: LiteSpellContext): LiteSpellStyle {
	const brewing = new Map<number, Tornado>()
	const travelling = new Map<number, Tornado>()
	const ending: Tornado[] = []
	const seen = new Set<number>()
	const at: KitPlace = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, scale: 1 }

	const create = (color: Rgb): Tornado => {
		const wind = context.paint(color, ALPHA, 0.45)
		const dust = context.paint(dustOf(color), 1, 0.2)
		const segments = Array.from({ length: SEGMENTS }, (_, i) => {
			const bottom = 0.35 + i * 0.3
			return context
				.shape(`tornado ring ${i}`, () => cylinder({ height: 0.62, diameterBottom: bottom, diameterTop: bottom + 0.34, tessellation: 12 }), ALPHA)
				.add(undefined, wind)
		})
		const debris = Array.from({ length: DEBRIS }, () => context.shape('tornado debris', () => box({ size: 1 })).add(undefined, dust))
		return { x: 0, y: 0, z: 0, segments, debris, size: 1, shown: 0.01, ending: false }
	}

	const end = (one: Tornado): void => {
		for (const copy of one.segments) copy.remove()
		for (const copy of one.debris) copy.remove()
	}

	const put = (one: Tornado, x: number, z: number): void => {
		one.x = x
		one.y = context.terrain.heightAt(x, z)
		one.z = z
	}

	const animate = (one: Tornado, dt: number): void => {
		const time = context.time
		const target = one.ending ? 0 : one.size
		const speed = one.ending ? one.size / FADE : one.size / (one.grows ?? 0.12)
		one.shown += Math.sign(target - one.shown) * Math.min(Math.abs(target - one.shown), speed * dt)
		const scale = Math.max(one.shown, 0.01)
		at.scale = scale
		at.pitch = 0
		for (let i = 0; i < SEGMENTS; i++) {
			// the higher, the further it sways from the middle, each ring a little behind the one below
			const sway = 0.07 * i
			at.x = one.x + Math.sin(time * 7 - i * 0.8) * sway * scale
			at.y = one.y + (0.3 + i * 0.56) * scale
			at.z = one.z + Math.cos(time * 7 - i * 0.8) * sway * scale
			at.yaw = time * (9 - i)
			one.segments[i].set(at)
		}
		for (let i = 0; i < DEBRIS; i++) {
			const height = 0.3 + ((noise(i + 20) * 3.4 + time * (0.8 + noise(i + 40))) % 3.4)
			const radius = 0.3 + height * 0.27 + noise(i + 60) * 0.25
			const angle = time * (5 + noise(i + 80) * 4) + i * 2.1
			at.x = one.x + Math.cos(angle) * radius * scale
			at.y = one.y + height * scale
			at.z = one.z + Math.sin(angle) * radius * scale
			at.pitch = angle
			at.yaw = angle * 1.7
			at.scale = (0.12 + noise(i) * 0.14) * scale
			one.debris[i].set(at)
		}
	}

	return {
		windup(event, visual) {
			const forming = brewing.get(event.caster) ?? create(visual.color)
			brewing.set(event.caster, forming)
			forming.size = event.size * WIDTH
			forming.grows = event.duration
			forming.left = event.duration
			put(forming, event.x, event.z)
		},

		missiles(missiles) {
			seen.clear()
			for (const missile of missiles) {
				seen.add(missile.id)
				let own = travelling.get(missile.id)
				if (!own) {
					// the one that formed on the spot is the one that sets off
					const formed = missile.caster === undefined ? undefined : brewing.get(missile.caster)
					if (formed) brewing.delete(missile.caster!)
					own = formed ?? create(missile.visual.color)
					own.grows = own.left = undefined
					travelling.set(missile.id, own)
				}
				own.size = missile.radius * WIDTH * (missile.forming === undefined ? 1 : 0.15 + missile.forming * 0.85)
				put(own, missile.x, missile.z)
			}
			for (const [id, own] of travelling) {
				if (seen.has(id)) continue
				travelling.delete(id)
				own.ending = true
				ending.push(own)
			}
		},

		update(dt) {
			for (const [caster, forming] of brewing) {
				forming.left! -= dt
				animate(forming, dt)
				if (forming.left! > -0.3) continue
				brewing.delete(caster)
				forming.ending = true
				ending.push(forming)
			}
			for (const own of travelling.values()) animate(own, dt)
			for (let i = ending.length - 1; i >= 0; i--) {
				animate(ending[i], dt)
				if (ending[i].shown > 0.01) continue
				end(ending[i])
				ending.splice(i, 1)
			}
		},

		dispose() {
			for (const own of [...brewing.values(), ...travelling.values(), ...ending]) end(own)
			brewing.clear()
			travelling.clear()
			ending.length = 0
		}
	}
}
