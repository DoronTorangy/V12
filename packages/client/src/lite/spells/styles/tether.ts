/**
 * A rope from the caster to the target, with a loop round it (the client's `spells/tether.ts`): thrown first, tight
 * after, the loop giving and taking; it lasts as long as the buff named by `until`
 */
import type { KitCopy, KitPlace } from '../../kit/draw'
import { box, torus } from '../../kit/shapes'
import type { LiteSpellContext, LiteSpellStyle } from '../context'

/** Seconds a rope is there at the least: the buff it waits for arrives a snapshot later */
const GRACE = 0.4
/** Seconds the rope takes to get to the target */
const THROW = 0.18

interface Tether {
	from: number
	to: number
	until?: string
	age: number
	rope: KitCopy
	loop: KitCopy
}

/** Far below everything: where a copy that is not to be seen yet stands */
const AWAY = -1e4

export function tether(context: LiteSpellContext): LiteSpellStyle {
	const tethers: Tether[] = []
	const at: KitPlace = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, scale: [1, 1, 1] }
	const size: [number, number, number] = [1, 1, 1]

	const place = (one: Tether): boolean => {
		const a = context.anchors.position(one.from)
		const b = context.anchors.position(one.to)
		if (!a || !b) return false
		const ay = a.y + 1.3
		const by = b.y + 0.9
		const reach = Math.min(one.age / THROW, 1)
		const dx = (b.x - a.x) * reach
		const dy = (by - ay) * reach
		const dz = (b.z - a.z) * reach
		at.x = a.x + dx / 2
		at.y = ay + dy / 2
		at.z = a.z + dz / 2
		at.pitch = -Math.atan2(dy, Math.hypot(dx, dz))
		at.yaw = Math.atan2(dx, dz)
		size[0] = size[1] = 0.07
		size[2] = Math.max(Math.hypot(dx, dy, dz), 0.01)
		at.scale = size
		one.rope.set(at)
		// it pulls, the loop gives and takes
		const round = 1.5 + Math.sin(context.time * 9) * 0.08
		at.x = b.x
		at.y = reach === 1 ? by : AWAY
		at.z = b.z
		at.pitch = 0
		at.yaw = context.time * 2
		size[0] = size[2] = round
		size[1] = 1.6
		one.loop.set(at)
		return true
	}

	return {
		cast(event, visual) {
			if (event.target === undefined) return
			const paint = context.paint(visual.color, 1, 0.3)
			const rope = context.shape('tether rope', () => box({ size: 1 })).add(undefined, paint)
			const loop = context.shape('tether loop', () => torus({ diameter: 1, thickness: 0.09, tessellation: 20 })).add(undefined, paint)
			const one = { from: event.caster, to: event.target, until: visual.until, age: 0, rope, loop }
			tethers.push(one)
			place(one)
		},

		update(dt) {
			for (let i = tethers.length - 1; i >= 0; i--) {
				const one = tethers[i]
				one.age += dt
				const held = !one.until || one.age < GRACE || context.anchors.hasBuff(one.to, one.until)
				if (held && place(one)) continue
				one.rope.remove()
				one.loop.remove()
				tethers.splice(i, 1)
			}
		},

		dispose() {
			for (const one of tethers) {
				one.rope.remove()
				one.loop.remove()
			}
			tethers.length = 0
		}
	}
}
