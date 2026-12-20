import { Sparks } from './particles'
import type { Rgb, SpellStyleFactory } from './types'

/** What a visual says in its options about the sparks of its ability */
interface BurstLook {
	/**
	 * Who the sparks are on. `caster`, the usual. `target`: whoever it was cast on, and fewer on the caster.
	 * `point`: where the ability landed, and fewer where the caster is still drawn when that is somewhere else
	 */
	where?: 'caster' | 'target' | 'point'
	/** How many sparks */
	count?: number
	/** How fast they rise. At 0 they fly apart instead */
	rise?: number
	/** How far a ring on the ground goes out along with them. None when left out */
	ring?: number
	/** The colour some of the sparks have instead */
	tint?: Rgb
	/** How many sparks fly apart where what the ability set off arrives, like a bomb going off. None when left out */
	blast?: number
}

/** How far the caster has to be from where the ability landed to get sparks of its own */
const APART = 1

/** Sparks all over someone for a moment, when an ability goes off: they rise along the body, or fly apart */
export const burst: SpellStyleFactory = (context) => {
	const sparks = new Sparks(context.fx)

	const puff = (x: number, y: number, z: number, color: Rgb, look: BurstLook, count: number): void => {
		const rise = look.rise ?? 2.5
		if (rise > 0) {
			const speed: [number, number] = [rise * 0.6, rise * 1.4]
			sparks.burst(x, y + 0.9, z, { color, tint: look.tint, count, over: 0.25, way: 'up', radius: 0.75, height: 1.6, speed, life: [0.35, 0.65] })
		} else sparks.burst(x, y + 0.9, z, { color, tint: look.tint, count, way: 'about', radius: 0.4, speed: [1.5, 4.5], life: [0.25, 0.5] })
	}

	return {
		cast(event, visual) {
			const { color } = visual
			const look = (visual.options ?? {}) as BurstLook
			const count = look.count ?? 30
			const ground = context.terrain.heightAt(event.x, event.z)
			const caster = context.anchors.position(event.caster)
			if (look.where === 'target') {
				const target = event.target === undefined ? undefined : context.anchors.position(event.target)
				puff(target?.x ?? event.x, target?.y ?? ground, target?.z ?? event.z, color, look, count)
				if (caster) puff(caster.x, caster.y, caster.z, color, look, Math.ceil(count / 2))
			} else if (look.where === 'point') {
				puff(event.x, ground, event.z, color, look, count)
				// it may not have been drawn there yet: what it left behind
				if (caster && Math.hypot(caster.x - event.x, caster.z - event.z) > APART)
					puff(caster.x, caster.y, caster.z, color, look, Math.ceil(count / 2))
			} else puff(caster?.x ?? event.x, caster?.y ?? ground, caster?.z ?? event.z, color, look, count)
			if (look.ring) context.ring(event.x, event.z, color, 0.4, look.ring * 2)
		},

		strike(event, visual) {
			const look = (visual.options ?? {}) as BurstLook
			if (!look.blast) return
			const at = event.target === undefined ? undefined : context.anchors.position(event.target)
			const x = at?.x ?? event.x
			const z = at?.z ?? event.z
			const y = (at?.y ?? context.terrain.heightAt(x, z)) + 0.9
			const { color, tint } = { color: visual.color, tint: look.tint }
			sparks.burst(x, y, z, { color, tint, count: look.blast, way: 'about', radius: 0.5, size: [0.25, 0.7], speed: [3, 9], life: [0.25, 0.6] })
			if (event.radius) context.ring(x, z, color, 0.5, event.radius * 2)
		},

		dispose() {
			sparks.dispose()
		}
	}
}
