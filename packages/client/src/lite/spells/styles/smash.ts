/**
 * The ground breaks open (the client's `spells/smash.ts`): rocks shoot out of it all over the area and sink back, a
 * disc of the ability's colour fading over it, a ring going out
 */
import { noise, type Rgb } from '#client/client/spells/types'
import type { KitCopy, KitPaint, KitPlace } from '../../kit/draw'
import { cylinder } from '../../kit/shapes'
import type { LiteSpellContext, LiteSpellStyle } from '../context'

const TIME = 0.95
const SPIKES = 11
const ROCK: Rgb = [0.42, 0.37, 0.31]

interface Spike {
	copy: KitCopy
	x: number
	z: number
	height: number
	wide: number
	angle: number
	delay: number
}

interface Smash {
	age: number
	disc: KitCopy
	paint: Readonly<KitPaint>
	spikes: Spike[]
}

export function smash(context: LiteSpellContext): LiteSpellStyle {
	const smashes: Smash[] = []
	const at: KitPlace = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, scale: [1, 1, 1] }
	const size: [number, number, number] = [1, 1, 1]
	const fade: KitPaint = { alpha: 1 }
	const end = (one: Smash) => {
		one.disc.remove()
		for (const spike of one.spikes) spike.copy.remove()
	}

	const update = (dt: number): void => {
		for (let i = smashes.length - 1; i >= 0; i--) {
			const one = smashes[i]
			one.age += dt
			const t = one.age / TIME
			if (t >= 1) {
				end(one)
				smashes.splice(i, 1)
				continue
			}
			fade.alpha = (one.paint.alpha ?? 1) * Math.max(1 - t * 2.2, 0)
			one.disc.paint(fade)
			for (const spike of one.spikes) {
				const age = one.age - spike.delay
				// out of the ground in no time, back into it slowly
				const out = age < 0 ? 0 : age < 0.1 ? age / 0.1 : age < 0.5 ? 1 : Math.max(1 - (age - 0.5) / (TIME - 0.5 - spike.delay), 0)
				at.x = spike.x
				at.z = spike.z
				at.y = context.terrain.heightAt(spike.x, spike.z) - spike.height / 2 + out * spike.height * 0.9
				// leaning away from the middle
				at.pitch = Math.sin(spike.angle) * 0.35
				at.roll = -Math.cos(spike.angle) * 0.35
				size[0] = size[2] = spike.wide
				size[1] = spike.height
				at.scale = size
				spike.copy.set(at)
			}
		}
	}

	return {
		cast({ x, z, radius = 2 }, visual) {
			const { terrain } = context
			const paint = context.paint(visual.color, 0.5, 0.6)
			// (a disc of every size: one a unit across, stretched)
			const disc = context.shape('smash disc', () => cylinder({ height: 0.06, diameter: 2, tessellation: 28 }), 0.5).add({ x, y: terrain.heightAt(x, z) + 0.07, z, scale: [radius, 1, radius] }, paint)
			const rock = context.paint(ROCK, 1, 0.1)
			const seed = Math.floor(context.time * 1000)
			const spikes = Array.from({ length: SPIKES }, (_, i): Spike => {
				const angle = (i / SPIKES) * Math.PI * 2 + noise(seed + i) * 0.5
				// most of them around the edge, where the ground breaks
				const distance = radius * (i % 3 === 0 ? 0.25 + noise(seed + i + 9) * 0.3 : 0.7 + noise(seed + i + 9) * 0.28)
				const height = 0.9 + noise(seed + i + 18) * 1.1
				const wide = 0.5 + noise(seed + i + 27) * 0.4
				const copy = context.shape('smash spike', () => cylinder({ height: 1, diameterBottom: 1, diameterTop: 0, tessellation: 5 })).add(undefined, rock)
				return { copy, x: x + Math.cos(angle) * distance, z: z + Math.sin(angle) * distance, height, wide, angle, delay: (distance / radius) * 0.12 }
			})
			smashes.push({ age: 0, disc, paint, spikes })
			update(0)
			context.ring(x, z, visual.color, 0.4, radius * 2.2)
		},

		update,

		dispose() {
			for (const one of smashes) end(one)
			smashes.length = 0
		}
	}
}
