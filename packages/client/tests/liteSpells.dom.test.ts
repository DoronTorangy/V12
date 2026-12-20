/**
 * The abilities' styles on the renderer of our own (`lite/spells`), with no card: each style is told a cast, a
 * strike, a windup, missiles and auras, and what it draws at given moments is pinned piece by piece (snapshots, where
 * it was checked against the old client's styles on Babylon to a few hundredths of a cell): the box round the points
 * of every piece in the world (a copy's shape through its matrix), and how much of it shows (a copy's alpha). The
 * sparks are the client's own (`Sparks`) and are not drawn here.
 */
import type { Terrain } from '@v12-engine/engine'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { FxHandle } from '#client/client/fx/types'
import type { AbilityLook } from '#client/client/looks'
import type { AuraSight, Cast, MissileSight, SpellStyle, Strike, Windup } from '#client/client/spells/types'
import { createKitDraw, type KitRenderer, type LiteRenderKit } from '#client/lite/kit/index'
import { hasLiteAura, LITE_REVEAL_FX, LITE_SPELL_STYLES, LiteGroundMarks, liteSpellContext } from '#client/lite/spells/index'
import type { MarksLook } from '#client/client/view'
import { icosahedron, placed } from '#client/lite/spells/context'
import { box } from '#client/lite/kit/shapes'

const GROUND = 0.5
const terrain = { heightAt: () => GROUND, width: 64, depth: 64 } as unknown as Terrain
const handle = (): FxHandle =>
	({ def: { parts: [] }, params: {}, alive: true, particles: 0, done: new Promise(() => {}), marks: 0, length: 0, held: false, hold() {}, set() {}, move() {}, stop() {} }) as never
const fx = { play: () => handle(), update() {}, dispose() {} }
const where = new Map<number, { x: number; y: number; z: number }>([
	[1, { x: 5, y: GROUND, z: 5 }],
	[2, { x: 8, y: GROUND, z: 9 }]
])
const anchors = { position: (id: number) => where.get(id), hasBuff: () => true }

/** A renderer as far as the kit asks: its batches, with their shapes' points */
function fakeRenderer() {
	const batches: { positions: Float32Array; flags: string; matrices: Float32Array; extra: Float32Array; floats: number; count: number; disposed: boolean }[] = []
	const renderer: KitRenderer = {
		geometry: (data) => ({ positions: data.positions, dispose() {} }) as never,
		kindMaterial: (kind, options) => ({ kind, flags: options.flags ?? '' }) as never,
		batch(geometry, material, matrices, count, options) {
			const batch = {
				positions: (geometry as never as { positions: Float32Array }).positions,
				flags: (material as never as { flags: string }).flags,
				matrices,
				extra: options!.extra!,
				floats: 8,
				count,
				disposed: false,
				touch(now?: number) {
					if (now !== undefined) batch.count = now
				},
				touchExtra() {},
				dispose: () => void (batch.disposed = true)
			}
			batches.push(batch)
			return batch as never
		}
	}
	return { renderer, batches }
}

interface Drawn {
	min: number[]
	max: number[]
	alpha: number
}

const boxOf = (points: ArrayLike<number>, m: ArrayLike<number>): Pick<Drawn, 'min' | 'max'> => {
	const min = [Infinity, Infinity, Infinity]
	const max = [-Infinity, -Infinity, -Infinity]
	for (let i = 0; i < points.length; i += 3) {
		const [x, y, z] = [points[i], points[i + 1], points[i + 2]]
		const at = [x * m[0] + y * m[4] + z * m[8] + m[12], x * m[1] + y * m[5] + z * m[9] + m[13], x * m[2] + y * m[6] + z * m[10] + m[14]]
		for (let k = 0; k < 3; k++) {
			min[k] = Math.min(min[k], at[k])
			max[k] = Math.max(max[k], at[k])
		}
	}
	return { min, max }
}

/** What the kit draws: every copy that shows, its shape's points through its matrix */
function liteDrawn(batches: ReturnType<typeof fakeRenderer>['batches']): Drawn[] {
	const out: Drawn[] = []
	for (const batch of batches) {
		if (batch.disposed) continue
		for (let i = 0; i < batch.count; i++) {
			const alpha = batch.extra[i * batch.floats + 3]
			const drawn = { ...boxOf(batch.positions, batch.matrices.subarray(i * 16, i * 16 + 16)), alpha }
			// (a copy put away, out of sight, as a mesh disabled)
			if (alpha <= 1e-3 || drawn.max[1] < -1000) continue
			out.push(drawn)
		}
	}
	return sorted(out)
}

const sorted = (list: Drawn[]) =>
	list.sort((a, b) => a.min[0] + a.max[0] - b.min[0] - b.max[0] || a.min[1] + a.max[1] - b.min[1] - b.max[1] || a.min[2] + a.max[2] - b.min[2] - b.max[2])

/** What pins what is drawn: each piece's box to the hundredth of a cell and its alpha to the hundredth */
const pinned = (drawn: Drawn[]) => drawn.map(({ min, max, alpha }) => [...min, ...max, alpha].map((value) => Math.round(value * 100) / 100 + 0))

/** A style made on the kit, told things, moved on by steps, what it draws pinned */
function both(name: string, _looks: Record<string, AbilityLook>) {
	const fake = fakeRenderer()
	const kit = { terrain, draw: createKitDraw(fake.renderer), fx, ring: () => {}, state: undefined } as unknown as LiteRenderKit
	let time = 0
	const lite = LITE_SPELL_STYLES[name](liteSpellContext(kit, anchors, () => time))
	return {
		tell(say: (style: SpellStyle) => void) {
			say(lite)
		},
		step(dt: number, times = 1) {
			for (let i = 0; i < times; i++) {
				time += dt
				lite.update?.(dt)
			}
		},
		compare(_near?: number) {
			kit.draw.flush()
			const drawn = liteDrawn(fake.batches)
			expect(drawn.length).toBeGreaterThan(0)
			expect(pinned(drawn)).toMatchSnapshot()
		},
		lite: () => (kit.draw.flush(), liteDrawn(fake.batches)),
		dispose() {
			lite.dispose?.()
		}
	}
}

const cast = (ability: string, more: Partial<Cast> = {}): Cast => ({ caster: 1, ability, x: 10, z: 12, ...more })
const strike = (ability: string, more: Partial<Strike> = {}): Strike => ({ caster: 1, ability, x: 10, z: 12, ...more })

afterEach(() => vi.restoreAllMocks())

describe('the abilities’ styles on the kit', () => {
	it('smash: the disc fading and the rocks out of the ground and back', () => {
		const look = { color: [0.9, 0.5, 0.2] as const, style: 'smash' } as AbilityLook
		const run = both('smash', { a: look })
		run.tell((style) => style.cast?.(cast('a', { radius: 2.5 }), look))
		for (const t of [0.05, 0.2, 0.4]) {
			run.step(t)
			run.compare()
		}
		run.step(1)
		expect(run.lite()).toEqual([])
		run.dispose()
	})

	it('sonar: three rings going out one after the other, fainter as they go', () => {
		const look = { color: [0.5, 1, 0.7] as const, style: 'sonar' } as AbilityLook
		const run = both('sonar', { a: look })
		run.tell((style) => style.cast?.(cast('a', { radius: 8 }), look))
		for (let i = 0; i < 6; i++) {
			run.step(0.1)
			run.compare()
		}
		run.dispose()
	})

	it('tether: the rope thrown from the caster, tight, and the loop round the target', () => {
		const look = { color: [0.8, 0.1, 0.2] as const, style: 'tether' } as AbilityLook
		const run = both('tether', { a: look })
		run.tell((style) => style.cast?.(cast('a', { target: 2 }), look))
		run.step(0.05)
		run.compare()
		run.step(0.1, 3)
		run.compare()
		run.dispose()
	})

	it('tornado: formed on the spot, then carried by its missile, and gone', () => {
		const look = { color: [0.78, 0.86, 0.92] as const, style: 'tornado' } as AbilityLook
		const run = both('tornado', { a: look })
		const windup: Windup = { caster: 1, ability: 'a', x: 6, z: 7, aim: { x: 12, z: 7 }, duration: 0.6, size: 2 }
		run.tell((style) => style.windup?.(windup, look))
		run.step(0.1, 3)
		run.compare()
		const sight: MissileSight = { id: 9, ability: 'a', caster: 1, x: 7, z: 7, radius: 2, heading: Math.PI / 2, visual: look }
		run.tell((style) => style.missiles?.([sight]))
		run.step(0.1, 2)
		run.compare()
		run.tell((style) => style.missiles?.([]))
		run.step(0.1, 4)
		expect(run.lite()).toEqual([])
		run.dispose()
	})

	it('slam: the ground broken where it is cast', () => {
		const look = { color: [0.7, 0.6, 0.4] as const, style: 'slam' } as AbilityLook
		const run = both('slam', { a: look })
		run.tell((style) => style.cast?.(cast('a', { radius: 3 }), look))
		run.step(0.15, 2)
		run.compare()
		run.dispose()
	})

	it('mark: the ring and the ground inside it throbbing, the star on its way down; the pillar when it lands', () => {
		const look = { color: [0.6, 0.75, 1] as const, style: 'mark', options: { lasts: 2, radius: 3, fill: true, falls: 8, column: true } } as AbilityLook
		const run = both('mark', { a: look })
		run.tell((style) => style.cast?.(cast('a'), look))
		run.step(0.1, 7)
		run.compare()
		run.tell((style) => style.strike?.(strike('a'), look))
		run.step(0.1, 3)
		run.compare()
		run.dispose()
	})

	it('missile: an arrow spinning, a hawk flapping, a rock tumbling, a cannonball, on their arcs; the ring that stays', () => {
		const looks = {
			arrow: { color: [0.9, 0.9, 0.6], style: 'missile' },
			hawk: { color: [0.8, 0.7, 0.5], style: 'missile', options: { shape: 'hawk', size: 1.4 } },
			rock: { color: [0.6, 0.5, 0.4], style: 'missile', options: { shape: 'rock', arc: 2 } },
			ball: { color: [1, 0.6, 0.2], style: 'missile', options: { shape: 'ball', linger: 1 } }
		} as unknown as Record<string, AbilityLook>
		const run = both('missile', looks)
		const sights: MissileSight[] = Object.entries(looks).map(([ability, visual], i) => ({
			id: i + 1,
			ability,
			x: 4 + i * 4,
			z: 6 + i,
			radius: 0.5,
			heading: 0.3 + i,
			progress: 0.25 * i,
			returning: i === 1,
			visual
		}))
		run.step(0.13)
		run.tell((style) => style.missiles?.(sights))
		run.compare(0.04)
		run.tell((style) => style.strike?.(strike('ball', { radius: 3 }), looks.ball))
		run.step(0.1, 2)
		run.compare(0.04)
		run.tell((style) => style.missiles?.([]))
		run.step(0.1)
		run.compare()
		run.dispose()
	})

	it('glow: a ring round the feet and a bubble round the body, while the buff is carried', () => {
		const looks = {
			ringed: { color: [1, 0.85, 0.4], aura: 'glow', options: { shape: 'ring' } },
			shelled: { color: [0.9, 0.8, 0.3], aura: 'glow', options: { shape: 'shell' } }
		} as unknown as Record<string, AbilityLook>
		const run = both('glow', looks)
		const auras: AuraSight[] = [
			{ id: 1, buff: 'ringed', x: 5, y: GROUND, z: 5, height: 1.8, radius: 0.5, visual: looks.ringed },
			{ id: 2, buff: 'shelled', x: 8, y: GROUND, z: 9, height: 2.2, radius: 0.7, visual: looks.shelled }
		]
		run.step(0.2)
		run.tell((style) => style.auras?.(auras))
		run.compare()
		run.tell((style) => style.auras?.([]))
		expect(run.lite()).toEqual([])
		expect(hasLiteAura(looks, 'shelled')).toBe(true)
		expect(hasLiteAura({ a: { color: [1, 1, 1], style: 'burst' } }, 'a')).toBe(false)
		run.dispose()
	})

	it('barrage: the spot marked, each missile on its way down from its side; the blasts as they land', () => {
		const look = { color: [1, 0.5, 0.2] as const, style: 'barrage', options: { hits: [0.5, 1.2], power: [1, 2], scatter: 0.5 } } as AbilityLook
		const scene = both('barrage', { a: look })
		// (the same random number every time)
		vi.spyOn(Math, 'random').mockReturnValue(0.3)
		scene.tell((style) => style.cast?.(cast('a', { radius: 3 }), look))
		scene.step(0.1, 8)
		scene.compare(0.05)
		scene.tell((style) => style.strike?.(strike('a', { radius: 3 }), look))
		scene.step(0.1, 2)
		scene.compare(0.05)
		scene.dispose()
	})
})

describe('the styles’ shapes', () => {
	it('a piece placed under its node is where the node would have put it', () => {
		const shape = placed(box({ size: 1 }), { x: 1, z: -2, pitch: Math.PI / 2, scale: [0.5, 2, 1] })
		const ys = [...shape.positions].filter((_, i) => i % 3 === 1)
		const zs = [...shape.positions].filter((_, i) => i % 3 === 2)
		// two tall along y, pitched a quarter turn: along z
		expect(Math.max(...zs) - Math.min(...zs)).toBeCloseTo(2, 5)
		expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(1, 5)
		expect((Math.max(...zs) + Math.min(...zs)) / 2).toBeCloseTo(-2, 5)
	})

	it('an icosahedron of flat faces, each facing out', () => {
		const shape = icosahedron(0.5)
		expect(shape.indices.length).toBe(60)
		for (let i = 0; i < shape.positions.length; i += 3) {
			const outwards = shape.positions[i] * shape.normals[i] + shape.positions[i + 1] * shape.normals[i + 1] + shape.positions[i + 2] * shape.normals[i + 2]
			expect(outwards).toBeGreaterThan(0)
		}
	})
})

/** An impact on the ground, and an area revealed, drawn with these marks (marksLooks.dom.test.ts' `marked`): the rings laid, the effects played */
function marked(marks?: MarksLook) {
	const rings: number[] = []
	const played: unknown[] = []
	const state = { reveals: [{ id: 1, x: 5, z: 5, radius: 4, left: 3, ours: true }], get: () => undefined }
	const kit = {
		terrain,
		state,
		ring: (_x: number, _z: number, _colour: unknown, _from: number, to: number) => void rings.push(to),
		fx: { play: (def: unknown) => (played.push(def), handle()) }
	} as unknown as LiteRenderKit
	const view = new LiteGroundMarks(kit, { marks })
	view.sync({ added: [], removed: [], changed: [], landed: [], events: [{ type: 'impact', x: 10, z: 10, radius: 2 }] as never })
	view.frame(1, 1 / 30)
	view.dispose()
	return { rings: rings.length, played }
}

describe('the marks on the ground on the kit', () => {
	it('of an impact are the client’s rings, in the game’s colour, none, or the game’s own', () => {
		expect(marked().rings).toBe(2)
		expect(marked({ impact: [0, 1, 0] }).rings).toBe(2)
		expect(marked({ impact: false }).rings).toBe(0)
		const hits: number[] = []
		expect(marked({ impact: (event) => void hits.push(event.radius) }).rings).toBe(0)
		expect(hits).toEqual([2])
	})

	it('of areas revealed are drawn the game’s way in place of the client’s', () => {
		const seen: number[] = []
		expect(marked({ reveal: (reveals) => void seen.push(reveals.length) }).played).toEqual([])
		expect(seen).toEqual([1])
		// the client's: its sparks and the ring at its edge, as an effect; none where the game says none
		expect(marked().played).toEqual([LITE_REVEAL_FX])
		expect(marked({ reveal: false }).played).toEqual([])
	})
})
