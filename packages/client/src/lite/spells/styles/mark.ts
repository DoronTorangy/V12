/**
 * A spot on the ground marked for something that happens there a little later (the client's `spells/mark.ts`): a
 * ring that throbs, the ground inside it tinted, sparks rising, a star on its way down to it; when the time is up, a
 * pillar of light, the ground holding on, or a burst, and a ring going out or closing in
 */
import type { FxHandle } from '#client/client/fx/types'
import type { Rgb } from '#client/client/spells/types'
import type { KitCopy, KitPaint, KitPlace } from '../../kit/draw'
import { cylinder, torus } from '../../kit/shapes'
import { solid } from '../../units/solids'
import type { LiteSpellContext, LiteSpellStyle } from '../context'

interface MarkLook {
	lasts?: number
	radius?: number
	fill?: boolean
	sparks?: number
	falls?: number
	column?: boolean
	snap?: boolean
	burst?: number
	tint?: Rgb
}

const GRACE = 0.4
const NEAR = 1
const FADE = 0.8
const PILLAR = 14
const RIM = 0.9
const FILL = 0.2
const LIGHT = 0.3

interface Mark {
	ability: string
	x: number
	z: number
	ground: number
	age: number
	lasts: number
	rim: KitCopy
	fill?: KitCopy
	rising?: FxHandle
	star?: KitCopy
	/** Where the star is: what its tail comes from */
	starAt?: { x: number; y: number; z: number }
	falls: number
	tail?: FxHandle
}

interface Pillar {
	copy: KitCopy
	x: number
	y: number
	z: number
	age: number
}

export function mark(context: LiteSpellContext): LiteSpellStyle {
	const { terrain } = context
	const sparks = context.sparks()
	const marks: Mark[] = []
	const pillars: Pillar[] = []
	const at: KitPlace = { x: 0, y: 0, z: 0, scale: [1, 1, 1] }
	const size: [number, number, number] = [1, 1, 1]
	const fade: KitPaint = { alpha: 1 }

	const end = (one: Mark): void => {
		one.rim.remove()
		one.fill?.remove()
		one.star?.remove()
		if (one.rising) sparks.release(one.rising)
		if (one.tail) sparks.release(one.tail)
	}

	return {
		cast(event, visual) {
			const { color } = visual
			const look = (visual.options ?? {}) as MarkLook
			const { x, z } = event
			const radius = event.radius ?? look.radius ?? 2
			const ground = terrain.heightAt(x, z)
			const rim = context
				.shape(`mark ${radius}`, () => torus({ diameter: radius * 2, thickness: 0.09, tessellation: 48 }), RIM)
				.add({ x, y: ground + 0.1, z }, context.paint(color, RIM, 1))
			const one: Mark = { ability: event.ability, x, z, ground, age: 0, lasts: look.lasts ?? 1, rim, falls: look.falls ?? 0 }
			if (look.fill)
				one.fill = context
					.shape(`mark fill ${radius}`, () => cylinder({ height: 0.04, diameter: radius * 2, tessellation: 40 }), FILL)
					.add({ x, y: ground + 0.06, z }, context.paint(color, FILL, 0.7))
			if (look.sparks)
				one.rising = sparks.stream({ x, y: ground + 0.2, z } as never, {
					color,
					tint: look.tint,
					count: look.sparks,
					way: 'up',
					radius,
					height: 0.2,
					speed: [1, 2.4],
					life: [0.6, 1]
				})
			if (look.falls) {
				const bright = look.tint ?? color
				one.starAt = { x, y: ground + look.falls, z }
				one.star = context.shape('mark star', () => solid('sphere')).add({ ...one.starAt, scale: 0.8 }, context.paint(bright, 1, 1))
				// the tail comes from the star itself, wherever it has got to
				one.tail = sparks.stream(one.starAt as never, {
					color: bright,
					tint: color,
					count: 60,
					way: 'about',
					radius: 0.25,
					speed: [0.2, 1],
					life: [0.25, 0.5],
					size: [0.15, 0.4]
				})
			}
			marks.push(one)
		},

		strike(event, visual) {
			const { color } = visual
			const look = (visual.options ?? {}) as MarkLook
			const { x, z } = event
			const announced = marks.findIndex((one) => one.ability === event.ability && Math.hypot(one.x - x, one.z - z) < NEAR)
			if (announced >= 0) end(marks.splice(announced, 1)[0])
			const radius = event.radius ?? look.radius ?? 2
			const ground = terrain.heightAt(x, z)
			const count = look.burst ?? 40
			if (look.column) {
				const y = ground + PILLAR / 2
				const copy = context
					.shape(`mark pillar ${radius}`, () => cylinder({ height: PILLAR, diameter: radius * 1.7, tessellation: 24 }), LIGHT)
					.add({ x, y, z }, context.paint(color, LIGHT, 1))
				pillars.push({ copy, x, y, z, age: 0 })
				sparks.burst(x, ground + 1.5, z, {
					color,
					tint: look.tint,
					count,
					over: 0.5,
					way: 'up',
					radius: radius * 0.85,
					height: 3,
					speed: [3, 7],
					life: [0.5, 0.9],
					size: [0.15, 0.4],
					streaks: true
				})
			} else if (look.snap) {
				sparks.burst(x, ground + 0.4, z, {
					color,
					tint: look.tint,
					count,
					way: 'up',
					radius,
					height: 0.6,
					speed: [0.8, 2.5],
					life: [0.4, 0.8],
					size: [0.12, 0.3]
				})
			} else {
				sparks.burst(x, ground + 0.2, z, {
					color,
					tint: look.tint,
					count,
					way: 'away',
					radius: radius * 0.35,
					speed: [2, 6],
					life: [0.35, 0.7],
					size: [0.12, 0.32],
					gravity: 6
				})
			}
			if (look.snap) context.ring(x, z, color, radius * 2, 0.5)
			else context.ring(x, z, color, 0.5, radius * 2)
		},

		update(dt) {
			const throb = Math.sin(context.time * 9)
			for (let i = marks.length - 1; i >= 0; i--) {
				const one = marks[i]
				one.age += dt
				if (one.age > one.lasts + GRACE) {
					end(one)
					marks.splice(i, 1)
					continue
				}
				const t = Math.min(one.age / one.lasts, 1)
				fade.alpha = RIM * (0.65 + throb * 0.3)
				one.rim.paint(fade)
				if (one.fill) {
					fade.alpha = FILL * (0.75 + throb * 0.25)
					one.fill.paint(fade)
				}
				// slow at first, fast when it lands
				if (one.star && one.starAt) {
					one.starAt.y = one.ground + one.falls * (1 - t * t)
					at.x = one.starAt.x
					at.y = one.starAt.y
					at.z = one.starAt.z
					at.scale = 0.8
					one.star.set(at)
				}
			}
			for (let i = pillars.length - 1; i >= 0; i--) {
				const pillar = pillars[i]
				pillar.age += dt
				const t = pillar.age / FADE
				if (t >= 1) {
					pillar.copy.remove()
					pillars.splice(i, 1)
					continue
				}
				// it narrows as it goes
				at.x = pillar.x
				at.y = pillar.y
				at.z = pillar.z
				size[0] = size[2] = 1 - t * 0.6
				size[1] = 1
				at.scale = size
				pillar.copy.set(at)
				fade.alpha = LIGHT * (1 - t)
				pillar.copy.paint(fade)
			}
		},

		dispose() {
			for (const one of marks) end(one)
			marks.length = 0
			for (const pillar of pillars) pillar.copy.remove()
			pillars.length = 0
			sparks.dispose()
		}
	}
}
