/**
 * The Effects panel's starting points and Vary (FX3): every template is an effect fx.json reads and the client plays
 * from; Vary is a function of the effect and the seed alone (the same seed, the same effect; another seed, another),
 * keeps what must stay (times, colours, names, order of a range, whole numbers whole) and moves the rest by no more
 * than 15 %; the tree lists the parts and their emitters
 */
import { describe, expect, it } from 'vitest'
import { fxPartTree } from '#editor/editor/fxModel'
import { FX_TEMPLATES, varyFx } from '#editor/editor/fxTemplates'
import { readFxEntry } from '@v12-engine/client'
import type { FxPart } from '@v12-engine/client'

describe('the templates', () => {
	it('are the six kinds asked for, each an effect that fx.json reads back unchanged, as plain data', () => {
		expect(Object.keys(FX_TEMPLATES)).toEqual(['hit-spark', 'trail', 'aura', 'explosion', 'buff', 'projectile'])
		for (const [id, template] of Object.entries(FX_TEMPLATES)) {
			const made = template.made()
			expect(made.parts?.length, id).toBeGreaterThan(0)
			expect(JSON.parse(JSON.stringify(made)), id).toEqual(made)
			expect(readFxEntry(made, id), id).toEqual(made)
		}
	})

	it('make a new copy each time, so an edit of one never reaches the next', () => {
		const first = FX_TEMPLATES['hit-spark'].made()
		;(first.parts as unknown as { light: { intensity: number } }[])[1].light.intensity = 99
		expect((FX_TEMPLATES['hit-spark'].made().parts as unknown as { light: { intensity: number } }[])[1].light.intensity).toBe(3)
	})
})

describe('Vary', () => {
	it('gives the same effect for the same seed, and another for another, for every template', () => {
		for (const [id, template] of Object.entries(FX_TEMPLATES)) {
			const effect = template.made()
			expect(varyFx(effect, 7), id).toEqual(varyFx(template.made(), 7))
			expect(varyFx(effect, 7), id).not.toEqual(varyFx(effect, 8))
			expect(varyFx(effect, 7), id).not.toEqual(effect)
		}
	})

	it('does not change the effect it is given, and its result is still an effect fx.json reads', () => {
		const effect = FX_TEMPLATES.explosion.made()
		const before = JSON.stringify(effect)
		const varied = varyFx(effect, 3)
		expect(JSON.stringify(effect)).toBe(before)
		expect(readFxEntry(varied)).toEqual(varied)
	})

	it('moves a number by no more than 15 %, keeps a range ordered, a count and a whole rate whole and above 0', () => {
		const effect = { parts: [{ particles: { rate: 24, lifetime: [0.6, 1.2], speed: [3, 3.1], bursts: [{ at: 0.5, count: 1 }] } }] } as never
		for (let seed = 0; seed < 200; seed++) {
			const varied = varyFx(effect, seed) as unknown as { parts: { particles: { rate: number; lifetime: number[]; speed: number[]; bursts: { at: number; count: number }[] } }[] }
			const { rate, lifetime, speed, bursts } = varied.parts[0].particles
			expect(Number.isInteger(rate)).toBe(true)
			expect(rate).toBeGreaterThanOrEqual(24 * 0.85 - 0.5)
			expect(rate).toBeLessThanOrEqual(24 * 1.15 + 0.5)
			expect(lifetime[0]).toBeLessThanOrEqual(lifetime[1])
			expect(lifetime[0]).toBeGreaterThanOrEqual(0.6 * 0.85 - 0.001)
			expect(lifetime[1]).toBeLessThanOrEqual(1.2 * 1.15 + 0.001)
			expect(speed[0]).toBeLessThanOrEqual(speed[1])
			expect(bursts[0].count).toBe(1)
			expect(bursts[0].at).toBe(0.5)
		}
	})

	it('leaves when and where, texts and colours as they are, and the times of a curve’s keys', () => {
		const effect = FX_TEMPLATES['hit-spark'].made()
		const varied = varyFx(effect, 11) as typeof effect
		const colors = (parts: typeof effect.parts) => JSON.stringify((parts![0] as unknown as { particles: { color: unknown[][] } }).particles.color.map((key) => [key[0], key[1]]))
		expect(colors(varied.parts)).toBe(colors(effect.parts))
		expect(varied.about).toBe(effect.about)
		expect((varied.parts![0] as unknown as { particles: { texture: string } }).particles.texture).toBe('spark')
		expect((varied.parts![1] as unknown as { for: number }).for).toBe(0.2)
	})

	it('moves the knobs too', () => {
		const varied = varyFx({ params: { size: 1, color: '#fff', rate: 20 }, parts: [] }, 5)
		expect(varied.params!.color).toBe('#fff')
		expect(varied.params!.size).not.toBe(1)
		expect(Math.abs(varied.params!.size - 1)).toBeLessThanOrEqual(0.15)
	})
})

describe('the tree of parts', () => {
	it('lists each part, the emitters under a particle part, and the parts of an effect written in place under it', () => {
		const parts: FxPart[] = [
			{ particles: { rate: 5, sub: [{ on: 'death', particles: { rate: 1 } }, { on: 'birth', particles: { rate: 1 } }] } },
			{ light: { color: '#fff', intensity: 1, range: 3 } },
			{ fx: { parts: [{ shake: { strength: 1, time: 1 } }, { flash: { color: '#fff', time: 0.1 } }] } },
			{ fx: 'smoke' }
		]
		const tree = fxPartTree(parts)
		expect(tree.map((node) => node.label)).toEqual(['Particles', 'Light', 'Effect', 'Effect smoke'])
		expect(tree[0].children?.map((node) => [node.id, node.label, node.index])).toEqual([
			['0.sub.0', "Emitter at a particle's death", 0],
			['0.sub.1', "Emitter at a particle's birth", 0]
		])
		expect(tree[2].children?.map((node) => [node.id, node.label, node.index])).toEqual([
			['2.0', 'Shake', 2],
			['2.1', 'Flash', 2]
		])
		expect(tree[1].children).toBeUndefined()
	})
})
