/**
 * Buffs that show on the unit (the client's `spells/glow.ts`): sparks, a ring or a bubble that stay with whoever
 * carries the buff for as long as they do. The sparks of each shape as the client's (`sparksOf`, written again: the
 * client's file builds its ring and bubble on Babylon's scene)
 */
import type { FxHandle } from '#client/client/fx/types'
import type { SparkLook } from '#client/client/spells/particles'
import type { AuraSight, Rgb } from '#client/client/spells/types'
import type { KitCopy, KitPlace } from '../../kit/draw'
import { torus } from '../../kit/shapes'
import { solid } from '../../units/solids'
import type { LiteSpellContext, LiteSpellStyle } from '../context'

type Shape = 'rise' | 'fall' | 'dust' | 'about' | 'column' | 'ring' | 'shell'

interface GlowLook {
	shape?: Shape
	rate?: number
	streaks?: boolean
	solid?: boolean
	at?: 'head' | 'feet'
	tint?: Rgb
}

interface Aura {
	from?: { x: number; y: number; z: number }
	lift: number
	sparks?: FxHandle
	mesh?: KitCopy
	/** A bubble's size: as tall as the unit, a little more */
	size: number
	hover: number
	breathes: boolean
	seen: number
}

const RING = 0.85
const SHELL = 0.25

const ringOf = (look: GlowLook, radius: number) => (look.at === 'head' ? radius * 0.8 + 0.1 : radius + 0.45)

/** What the sparks of a shape are like on a unit of a size, and how far above its feet they come from (the client's) */
export function sparksOf(shape: Shape, look: GlowLook, height: number, radius: number): { lift: number; look: Omit<SparkLook, 'color'> } | undefined {
	const { rate, streaks, solid, tint } = look
	switch (shape) {
		case 'rise':
			return {
				lift: height * 0.3,
				look: {
					count: rate ?? 16,
					way: 'up',
					radius: radius + 0.25,
					height: height * 0.5,
					speed: streaks ? [2.5, 4] : [1, 2.2],
					life: streaks ? [0.3, 0.55] : [0.5, 0.9],
					size: [0.08, 0.2],
					streaks,
					solid,
					tint
				}
			}
		case 'fall':
			return {
				lift: height + 0.3,
				look: { count: rate ?? 12, way: 'down', radius: radius + 0.4, height: 0.3, speed: [0.8, 1.6], life: [0.6, 1], size: [0.08, 0.18], solid, tint }
			}
		case 'dust':
			return {
				lift: 0.15,
				look: {
					count: rate ?? 12,
					way: 'out',
					radius: radius * 0.8,
					height: 0.1,
					speed: [0.3, 0.9],
					life: [0.5, 0.9],
					size: solid ? [0.3, 0.55] : [0.1, 0.22],
					solid,
					tint
				}
			}
		case 'about':
			return {
				lift: height * 0.55,
				look: { count: rate ?? 18, way: 'about', radius: radius + 0.35, speed: [0.2, 0.8], life: [0.3, 0.6], size: [0.08, 0.2], follow: true, solid, tint }
			}
		case 'column':
			return {
				lift: height * 0.6,
				look: {
					count: rate ?? 40,
					way: 'up',
					radius: radius + 0.6,
					height: height * 1.2,
					speed: [3, 6],
					life: [0.5, 0.85],
					size: [0.15, 0.4],
					streaks: true,
					tint
				}
			}
		case 'ring':
			return {
				lift: look.at === 'head' ? height + 0.3 : 0.15,
				look: {
					count: rate ?? 14,
					way: 'up',
					rim: true,
					radius: ringOf(look, radius),
					height: 0.05,
					speed: [0.2, 0.6],
					life: [0.3, 0.6],
					size: [0.08, 0.18],
					follow: true,
					tint
				}
			}
		case 'shell':
			return undefined
	}
}

export function glow(context: LiteSpellContext): LiteSpellStyle {
	const sparks = context.sparks()
	/** What is drawn, by unit and buff */
	const auras = new Map<number, Map<string, Aura>>()
	const at: KitPlace = { x: 0, y: 0, z: 0, scale: 1 }
	let frame = 0
	let count = 0

	const create = (sight: AuraSight): Aura => {
		const { color } = sight.visual
		const look = (sight.visual.options ?? {}) as GlowLook
		const shape = look.shape ?? 'rise'
		const aura: Aura = { lift: 0, hover: 0, size: 1, breathes: false, seen: frame }
		const made = sparksOf(shape, look, sight.height, sight.radius)
		if (made) {
			aura.lift = made.lift
			aura.from = { x: sight.x, y: sight.y + made.lift, z: sight.z }
			aura.sparks = sparks.stream(aura.from as never, { ...made.look, color })
		}
		if (shape === 'ring') {
			const across = ringOf(look, sight.radius) * 2
			// (a ring of each size: few sizes, the units' radii)
			aura.mesh = context.shape(`aura ring ${across}`, () => torus({ diameter: across, thickness: 0.06, tessellation: 32 }), RING).add(undefined, context.paint(color, RING, 1))
			aura.hover = aura.lift
		} else if (shape === 'shell') {
			aura.mesh = context.shape('aura shell', () => solid('sphere'), SHELL).add(undefined, context.paint(color, SHELL, 0.8))
			aura.size = sight.height * 1.2
			aura.hover = sight.height * 0.5
			aura.breathes = true
		}
		return aura
	}

	const end = (aura: Aura): void => {
		if (aura.sparks) sparks.release(aura.sparks)
		aura.mesh?.remove()
	}

	return {
		auras(sights) {
			if (sights.length === 0 && count === 0) return
			frame++
			for (const sight of sights) {
				let of = auras.get(sight.id)
				if (!of) auras.set(sight.id, (of = new Map()))
				let aura = of.get(sight.buff)
				if (!aura) {
					of.set(sight.buff, (aura = create(sight)))
					count++
				}
				aura.seen = frame
				if (aura.from) {
					aura.from.x = sight.x
					aura.from.y = sight.y + aura.lift
					aura.from.z = sight.z
				}
				if (!aura.mesh) continue
				at.x = sight.x
				at.y = sight.y + aura.hover
				at.z = sight.z
				at.scale = aura.size * (aura.breathes ? 1 + Math.sin(context.time * 5 + sight.id) * 0.04 : 1)
				aura.mesh.set(at)
			}
			for (const [id, of] of auras) {
				for (const [buff, aura] of of) {
					if (aura.seen === frame) continue
					of.delete(buff)
					count--
					end(aura)
				}
				if (of.size === 0) auras.delete(id)
			}
		},

		dispose() {
			for (const of of auras.values()) for (const aura of of.values()) aura.mesh?.remove()
			auras.clear()
			count = 0
			sparks.dispose()
		}
	}
}
