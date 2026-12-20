/**
 * A sonar (the client's `spells/sonar.ts`): thin rings go out from the caster one after the other, to the edge of
 * what it searches, and fade
 */
import type { KitCopy, KitPaint, KitPlace } from '../../kit/draw'
import { torus } from '../../kit/shapes'
import type { LiteSpellContext, LiteSpellStyle } from '../context'

/** Seconds a wave takes to reach the edge */
const SWEEP = 1.1
const WAVES = 3
const GAP = 0.28
const ALPHA = 0.9

interface Wave {
	copy: KitCopy
	x: number
	y: number
	z: number
	/** Seconds since it set off, below 0 while it waits for its turn */
	age: number
	radius: number
}

export function sonar(context: LiteSpellContext): LiteSpellStyle {
	const waves: Wave[] = []
	const at: KitPlace = { x: 0, y: 0, z: 0, scale: [1, 1, 1] }
	const size: [number, number, number] = [1, 1, 1]
	const fade: KitPaint = { alpha: 0 }
	return {
		cast({ x, z, radius = 10 }, visual) {
			const y = context.terrain.heightAt(x, z) + 0.25
			const paint = context.paint(visual.color, ALPHA, 1)
			for (let i = 0; i < WAVES; i++) {
				// a ring of size 1, stretched as it goes: unseen until its turn
				const copy = context.shape('sonar', () => torus({ diameter: 2, thickness: 0.04, tessellation: 64 }), ALPHA).add({ x, y, z, scale: 0.01 }, { ...paint, alpha: 0 })
				waves.push({ copy, x, y, z, age: -i * GAP, radius })
			}
			context.ring(x, z, visual.color, 0.3, 1.2)
		},

		update(dt) {
			for (let i = waves.length - 1; i >= 0; i--) {
				const wave = waves[i]
				wave.age += dt
				if (wave.age < 0) continue
				const t = wave.age / SWEEP
				if (t >= 1) {
					wave.copy.remove()
					waves.splice(i, 1)
					continue
				}
				// fast at first, slowing towards the edge, and fainter as it goes
				const reach = wave.radius * (1 - (1 - t) ** 2)
				at.x = wave.x
				at.y = wave.y
				at.z = wave.z
				size[0] = size[2] = reach
				size[1] = 1 + reach * 0.4
				at.scale = size
				wave.copy.set(at)
				fade.alpha = ALPHA * (1 - t)
				wave.copy.paint(fade)
			}
		},

		dispose() {
			for (const wave of waves) wave.copy.remove()
			waves.length = 0
		}
	}
}
