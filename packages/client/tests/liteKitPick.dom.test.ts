/**
 * The kit's shapes as things to point at (`lite/kit`): a panel's face carries the whole picture upright; a look with a
 * picture is drawn by a kind of its own, a set for each picture; a ray finds the nearest pickable copy, through its
 * turn and its size, and nothing painted clear or let go of; and the pointer (`KitPointer`) tells a copy it was come
 * over, pressed, let go of and clicked, keeping the press from the game's hands under it
 */
import { describe, expect, it, vi } from 'vitest'
import { createKitDraw, KIT_PICTURED, KIT_SHAPES, type KitHit, type KitPointerHandlers, KitPointer, type KitRenderer, panel, plane } from '#client/lite/kit/index'

/** A renderer as far as the kit asks, pictures too */
function fakeRenderer() {
	const materials: { kind: unknown; flags: string; resources: Record<string, unknown> }[] = []
	const renderer: KitRenderer = {
		geometry: (data) => ({ vertices: data.positions.length / 3, uvs: data.uvs, dispose() {} }) as never,
		kindMaterial(kind, options) {
			const material = { kind, flags: options.flags ?? '', resources: options.resources }
			materials.push(material)
			return material as never
		},
		batch: () => ({ touch() {}, touchExtra() {}, dispose() {} }) as never,
		picture: async (source) => ({ resource: { source }, view: {}, sampler: 'sampler', dispose: vi.fn() }) as never
	}
	return { renderer, materials }
}

/** A ray from a point along a way (of length 1) */
const ray = (x: number, y: number, z: number, dx = 0, dy = 0, dz = 1) => ({ origin: { x, y, z }, direction: { x: dx, y: dy, z: dz } })

describe('a panel', () => {
	it('is a slab of its size, its face towards -z carrying the picture upright', () => {
		const shape = panel({ width: 2, height: 1, depth: 0.5, radius: 0.25 })
		const vertices = shape.positions.length / 3
		expect(shape.uvs).toHaveLength(vertices * 2)
		const xs = [...shape.positions].filter((_, i) => i % 3 === 0)
		const ys = [...shape.positions].filter((_, i) => i % 3 === 1)
		const zs = [...shape.positions].filter((_, i) => i % 3 === 2)
		expect([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys), Math.min(...zs), Math.max(...zs)]).toEqual([-1, 1, -0.5, 0.5, -0.25, 0.25])
		// on the face: the right edge is u 1, the top v 0
		let faced = 0
		for (let i = 0; i < vertices; i++) {
			const [x, y, z] = [shape.positions[i * 3], shape.positions[i * 3 + 1], shape.positions[i * 3 + 2]]
			if (z !== -0.25 || shape.normals[i * 3 + 2] !== -1) continue
			faced++
			expect(shape.uvs![i * 2]).toBeCloseTo((x + 1) / 2)
			expect(shape.uvs![i * 2 + 1]).toBeCloseTo(0.5 - y)
		}
		expect(faced).toBeGreaterThan(4)
	})

	it('has square corners at a radius of none', () => {
		const shape = panel({ width: 1, height: 1, radius: 0 })
		// the face and the back four corners and a middle each, and four sides of four
		expect(shape.positions.length / 3).toBe(5 + 5 + 16)
	})
})

describe('a picture on a shape', () => {
	it('is drawn by the pictured kind, its own set for each picture', async () => {
		const { renderer, materials } = fakeRenderer()
		const draw = createKitDraw(renderer)
		const [one, two] = await Promise.all([draw.picture(new ImageData(4, 2)), draw.picture(new ImageData(8, 8))])
		expect([one.width, one.height]).toEqual([4, 2])
		const a = draw.shape('button', () => panel(), { picture: one })
		const b = draw.shape('button', () => panel(), { picture: two })
		const plain = draw.shape('button', () => panel())
		expect(new Set([a, b, plain]).size).toBe(3)
		expect(draw.shape('button', () => panel(), { picture: one })).toBe(a)
		const pictured = materials.filter((material) => material.kind === KIT_PICTURED)
		expect(pictured.map((material) => material.resources.pictureSampler)).toEqual(['sampler', 'sampler'])
		expect(materials.at(-1)!.kind).toBe(KIT_SHAPES)
		// seen through, its alpha is how much shows: a variant of its own
		draw.shape('button', () => panel(), { picture: one, seenThrough: true })
		expect(materials.at(-1)!.flags).toContain('through')
	})

	it('goes with the kit', async () => {
		const { renderer } = fakeRenderer()
		const draw = createKitDraw(renderer)
		const picture = await draw.picture(new ImageData(2, 2))
		const freed = ((picture as unknown as { picture: { dispose: () => void } }).picture.dispose = vi.fn())
		draw.dispose()
		expect(freed).toHaveBeenCalledOnce()
	})
})

describe('picking', () => {
	it('finds the nearest pickable copy along a ray, where on it, and nothing past its edge', () => {
		const draw = createKitDraw(fakeRenderer().renderer)
		const set = draw.shape('card', () => panel({ width: 2, height: 1, depth: 0.2, radius: 0.1 }))
		const near = set.add({ x: 0, y: 1, z: 5 })
		const far = set.add({ x: 0, y: 1, z: 9 })
		set.add({ x: 0, y: 1, z: 2 }) // in front of both, but nothing to point at
		near.on({})
		far.on({})
		expect(draw.pickable).toBe(2)
		const hit = draw.pick(ray(0.5, 1.2, 0))!
		expect(hit.copy).toBe(near)
		expect(hit.distance).toBeCloseTo(4.9)
		expect(hit.local.x).toBeCloseTo(0.5)
		expect(hit.local.y).toBeCloseTo(0.2)
		expect(draw.pick(ray(1.1, 1, 0))).toBeUndefined()
	})

	it('meets a copy as it is turned and sized', () => {
		const draw = createKitDraw(fakeRenderer().renderer)
		const copy = draw.shape('card', () => plane({ size: 1 })).add({ x: 0, y: 0, z: 5, yaw: Math.PI / 2, scale: [4, 1, 1] })
		copy.on({})
		// turned a quarter about y, its four wide face is along z: met from the side, along x
		expect(draw.pick(ray(-10, 0, 6.5, 1, 0, 0))?.copy).toBe(copy)
		expect(draw.pick(ray(-10, 0, 7.5, 1, 0, 0))).toBeUndefined()
	})

	it('finds nothing painted clear, unpicked or taken away', () => {
		const draw = createKitDraw(fakeRenderer().renderer)
		const set = draw.shape('card', () => panel())
		const copy = set.add({ x: 0, y: 0, z: 3 })
		const leave = vi.fn()
		const off = copy.on({ leave })
		copy.paint({ alpha: 0 })
		expect(draw.pick(ray(0, 0, 0))).toBeUndefined()
		copy.paint({ alpha: 1 })
		expect(draw.pick(ray(0, 0, 0))?.copy).toBe(copy)
		off()
		// (the pointer says it left, where it was over it: the draw does not)
		expect(leave).not.toHaveBeenCalled()
		expect(draw.pick(ray(0, 0, 0))).toBeUndefined()
		copy.on({})
		copy.remove()
		expect(draw.pickable).toBe(0)
	})
})

describe('the pointer', () => {
	/** A canvas in a page, a copy under its left half, and what the game's hands under it heard */
	function page() {
		const root = document.createElement('div')
		const canvas = document.createElement('canvas')
		root.append(canvas)
		document.body.append(root)
		canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100, x: 0, y: 0, toJSON() {} })
		canvas.setPointerCapture = () => {}
		canvas.hasPointerCapture = () => false
		const said: string[] = []
		const handlers: KitPointerHandlers = {
			cursor: 'pointer',
			enter: () => void said.push('enter'),
			leave: () => void said.push('leave'),
			down: () => void said.push('down'),
			up: (over) => void said.push(`up ${over}`),
			click: () => void said.push('click')
		}
		const copy = {} as KitHit['copy']
		const draw = {
			pickable: 1,
			pick: (r: { origin: { x: number } }) =>
				r.origin.x < 100 ? { copy, handlers, distance: 1, point: { x: 0, y: 0, z: 0 }, local: { x: 0, y: 0, z: 0 } } : undefined
		}
		const pointer = new KitPointer(canvas, draw, (x) => ray(x, 0, 0))
		const game: string[] = []
		canvas.addEventListener('pointerdown', () => game.push('down'))
		canvas.addEventListener('pointerup', () => game.push('up'))
		canvas.addEventListener('pointermove', () => game.push('move'))
		const send = (type: string, x: number, button = 0) =>
			canvas.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: 50, button, pointerId: 1, bubbles: true, cancelable: true }))
		return { canvas, pointer, said, game, send, done: () => (pointer.dispose(), root.remove()) }
	}

	it('says a copy was come over and left, its cursor while over it, and lets the game follow the pointer still', () => {
		const { pointer, said, game, send, done } = page()
		send('pointermove', 20)
		expect(said).toEqual(['enter'])
		expect(pointer.cursor).toBe('pointer')
		send('pointermove', 40)
		send('pointermove', 150)
		expect(said).toEqual(['enter', 'leave'])
		expect(pointer.cursor).toBeUndefined()
		expect(game).toEqual(['move', 'move', 'move'])
		done()
	})

	it('keeps a press on a copy from the game, and a press let go on it is a click', () => {
		const { said, game, send, done } = page()
		send('pointerdown', 20)
		send('pointerup', 30)
		expect(said).toEqual(['enter', 'down', 'up true', 'click'])
		expect(game).toEqual([])
		done()
	})

	it('lets go of a press dragged off with no click, and leaves a press elsewhere to the game', () => {
		const { said, game, send, done } = page()
		send('pointerdown', 20)
		send('pointerup', 150)
		expect(said).toEqual(['enter', 'down', 'up false', 'leave'])
		send('pointerdown', 150)
		send('pointerup', 150)
		// (a button the copy does not take is the game's too)
		send('pointerdown', 20, 2)
		expect(game).toEqual(['down', 'up', 'down'])
		done()
	})
})

describe('what is taken away', () => {
	it('is told once that the pointer left it, by the pointer, when the copy it was over goes', () => {
		const draw = createKitDraw(fakeRenderer().renderer)
		const copy = draw.shape('card', () => panel()).add({ x: 0, y: 0, z: 3 })
		const leave = vi.fn()
		copy.on({ leave })
		const canvas = document.createElement('canvas')
		document.body.append(canvas)
		canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100, x: 0, y: 0, toJSON() {} })
		const pointer = new KitPointer(canvas, draw, () => ray(0, 0, 0))
		canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: 10, clientY: 10, bubbles: true }))
		copy.remove()
		pointer.frame()
		pointer.frame()
		expect(leave).toHaveBeenCalledOnce()
		pointer.dispose()
		canvas.remove()
	})

	it('a picture takes the sets drawn with it along, and their copies do nothing after', async () => {
		const draw = createKitDraw(fakeRenderer().renderer)
		const picture = await draw.picture(new ImageData(2, 2))
		const set = draw.shape('card', () => panel(), { picture })
		const copy = set.add({ x: 0, y: 0, z: 3 })
		copy.on({})
		expect(draw.stats.sets).toBe(1)
		picture.dispose()
		expect(draw.stats.sets).toBe(0)
		expect(draw.pickable).toBe(0)
		copy.on({})
		copy.remove()
		expect(draw.pickable).toBe(0)
		expect(set.add().on({})).toBeTypeOf('function')
		expect(draw.pickable).toBe(0)
	})
})
