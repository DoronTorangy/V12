/**
 * Someone hits the ground with all they have (the client's `spells/slam.ts`): it breaks open (`smash`), rocks shoot
 * out of it and dust flies; at once where the caster stands, or, for the ones that `rush`, where they end up after
 * raising dust all the way there
 */
import type { FxHandle } from '#client/client/fx/types'
import type { AbilityLook } from '#client/client/looks'
import type { SparkLook } from '#client/client/spells/particles'
import type { Rgb } from '#client/client/spells/types'
import type { LiteSpellContext, LiteSpellStyle } from '../context'
import { smash } from './smash'

interface SlamLook {
	rush?: boolean
	radius?: number
	dust?: number
	rocks?: boolean
}

/** Seconds a rush is followed at the most */
const LONGEST = 2

interface Rush {
	left: number
	color: Rgb
	feet?: { x: number; y: number; z: number }
	trail?: FxHandle
	hidden?: boolean
}

const TRAIL: Omit<SparkLook, 'color'> = { count: 40, way: 'about', solid: true, radius: 0.5, speed: [0.3, 1.2], life: [0.4, 0.8], size: [0.4, 0.8] }

export function slam(context: LiteSpellContext): LiteSpellStyle {
	const rocks = smash(context)
	const sparks = context.sparks()
	const rushing = new Map<number, Rush>()

	const erupt = (x: number, z: number, radius: number, visual: AbilityLook): void => {
		const look = (visual.options ?? {}) as SlamLook
		if (look.rocks === false) context.ring(x, z, visual.color, 0.5, radius * 2)
		else rocks.cast?.({ caster: 0, ability: '', x, z, radius }, visual)
		sparks.burst(x, context.terrain.heightAt(x, z) + 0.2, z, {
			color: visual.color,
			count: look.dust ?? 40,
			way: 'away',
			solid: true,
			radius: radius * 0.6,
			speed: [1.5, 4.5],
			life: [0.5, 1],
			size: [0.5, 1],
			gravity: 3
		})
	}

	const stop = (rush: Rush): void => {
		if (rush.trail) sparks.release(rush.trail)
	}

	return {
		cast(event, visual) {
			const look = (visual.options ?? {}) as SlamLook
			if (!look.rush) {
				erupt(event.x, event.z, event.radius ?? look.radius ?? 2, visual)
				return
			}
			const before = rushing.get(event.caster)
			if (before) stop(before)
			rushing.set(event.caster, { left: LONGEST, color: visual.color })
		},

		strike(event, visual) {
			const look = (visual.options ?? {}) as SlamLook
			if (!look.rush) return
			const rush = rushing.get(event.caster)
			if (rush) stop(rush)
			rushing.delete(event.caster)
			erupt(event.x, event.z, event.radius ?? look.radius ?? 2, visual)
		},

		update(dt) {
			rocks.update?.(dt)
			for (const [caster, rush] of rushing) {
				rush.left -= dt
				if (rush.left <= 0) {
					stop(rush)
					rushing.delete(caster)
					continue
				}
				const at = context.anchors.position(caster)
				// out of sight, no dust is seen rising
				if (rush.trail && rush.hidden !== !at) rush.trail.set({ rate: at ? TRAIL.count : 0 })
				rush.hidden = !at
				if (!at) continue
				if (!rush.feet) {
					rush.feet = { x: at.x, y: at.y + 0.3, z: at.z }
					rush.trail = sparks.stream(rush.feet as never, { ...TRAIL, color: rush.color })
				} else {
					rush.feet.x = at.x
					rush.feet.y = at.y + 0.3
					rush.feet.z = at.z
				}
			}
		},

		dispose() {
			rocks.dispose?.()
			rushing.clear()
			sparks.dispose()
		}
	}
}
