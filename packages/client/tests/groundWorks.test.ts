/**
 * Where a ground's texture made in code is made, and kept (world plan T4): kept once made, made in the page's worker
 * for the client's patterns where there is one, here for a game's own, and here again where the worker fails
 */
import { MessageChannel, type MessagePort } from 'node:worker_threads'
import { afterEach, describe, expect, it } from 'vitest'
import { definePattern, groundTexture, heightNormals } from '#client/client/groundTextures'
import { GroundWorks, serveGroundTextures } from '#client/client/groundWorks'
import { skyClouds } from '#client/client/skyClouds'
import { ClientRuntime } from '#client/client/runtime'

type Rgb = [number, number, number]
const COLOR: Rgb = [0.4, 0.5, 0.3]
const ports: MessagePort[] = []

afterEach(() => {
	for (const port of ports.splice(0)) port.close()
})

/** A worker as the page has one: the two ends of a channel, the far one serving as a worker's file does */
function worker(serve = true) {
	const { port1, port2 } = new MessageChannel()
	ports.push(port1, port2)
	const asked: unknown[] = []
	port2.on('message', (message) => asked.push(message))
	if (serve) serveGroundTextures(port2)
	const page = {
		postMessage: (message: unknown, transfer?: Transferable[]) => port1.postMessage(message, transfer as never),
		addEventListener: (_type: 'message', listener: (event: { data: unknown }) => void) => port1.on('message', (data) => listener({ data }))
	}
	return { page, asked, far: port2 }
}

describe('a texture made in code', () => {
	it('is made once for what it is made of, and kept', () => {
		const works = new GroundWorks()
		const first = works.pixelsNow('gravel', COLOR, 7, 64)!
		expect(first).toEqual(groundTexture('gravel', COLOR, 7, 64))
		expect(works.pixelsNow('gravel', COLOR, 7, 64)).toBe(first)
		expect(works.count).toBe(1)
		expect(works.bytes).toBe(64 * 64 * 4)
		// another colour, seed, size or recipe is another texture
		expect(works.pixelsNow('gravel', [0.5, 0.5, 0.5], 7, 64)).not.toBe(first)
		expect(works.pixelsNow('gravel', COLOR, 8, 64)).not.toBe(first)
		expect(works.pixelsNow('gravel', COLOR, 7, 32)).not.toBe(first)
		expect(works.pixelsNow('gravel', COLOR, 7, 64, { params: { seams: 1 } })).not.toBe(first)
		expect(works.count).toBe(5)
	})

	it('of a game’s own pattern is kept by the pattern itself, whatever it is called', async () => {
		const works = new GroundWorks()
		const stripes = definePattern({ name: 'Stripes', shade: () => (_u, v) => 0.8 + (Math.floor(v * 4) % 2) * 0.3 })
		const other = definePattern({ name: 'Stripes', shade: () => (u) => 0.8 + (Math.floor(u * 4) % 2) * 0.3 })
		const a = works.pixelsNow('stripes', COLOR, 1, 32, undefined, { stripes })!
		expect(works.pixelsNow(stripes, COLOR, 1, 32)).toBe(a)
		expect(works.pixelsNow('stripes', COLOR, 1, 32, undefined, { stripes: other })).not.toBe(a)
		expect(await works.pixels(stripes, COLOR, 1, 32)).toBe(a)
	})
})

describe('with a worker of the page’s', () => {
	it('makes the client’s patterns there, the same pixels as here, and keeps them', async () => {
		const { page, asked } = worker()
		const works = new GroundWorks(page)
		expect(works.pixelsNow('cobbles', COLOR, 3, 64)).toBeUndefined()
		const made = await works.pixels('cobbles', COLOR, 3, 64)
		expect(made).toEqual(groundTexture('cobbles', COLOR, 3, 64))
		// asked once, for both: the second asked while it was being made
		expect(asked).toHaveLength(1)
		expect(asked[0]).toMatchObject({ job: { pattern: 'cobbles', color: COLOR, seed: 3, size: 64 } })
		expect(works.pixelsNow('cobbles', COLOR, 3, 64)).toBe(made)
		expect(asked).toHaveLength(1)
	})

	it('is made when the first texture is asked of it, when given what makes it', async () => {
		const { page, asked } = worker()
		let made = 0
		const works = new GroundWorks(() => {
			made++
			return page
		})
		expect(made).toBe(0)
		const [first, second] = await Promise.all([works.pixels('cobbles', COLOR, 4, 64), works.pixels('gravel', COLOR, 4, 64)])
		expect(first).toEqual(groundTexture('cobbles', COLOR, 4, 64))
		expect(second).toEqual(groundTexture('gravel', COLOR, 4, 64))
		expect(made).toBe(1)
		expect(asked).toHaveLength(2)
	})

	it('makes a game’s own pattern here: its code is the page’s', async () => {
		const { page, asked } = worker()
		const works = new GroundWorks(page)
		const stripes = definePattern({ name: 'Stripes', shade: () => (_u, v) => 0.8 + (Math.floor(v * 4) % 2) * 0.3 })
		expect(works.pixelsNow(stripes, COLOR, 1, 32)).toEqual(groundTexture(stripes, COLOR, 1, 32))
		expect(works.pixelsNow('stripes', COLOR, 1, 32, undefined, { stripes })).toBeDefined()
		await new Promise((resolve) => setTimeout(resolve, 20))
		expect(asked).toHaveLength(0)
	})

	it('makes it here where the worker cannot', async () => {
		const { page, far } = worker(false)
		far.on('message', (message: { id: number }) => far.postMessage({ id: message.id, error: 'no' }))
		const works = new GroundWorks(page)
		expect(await works.pixels('ice', COLOR, 2, 32)).toEqual(groundTexture('ice', COLOR, 2, 32))
		expect(works.pixelsNow('ice', COLOR, 2, 32)).toEqual(groundTexture('ice', COLOR, 2, 32))
	})

	it('is made here when the works are let go of before the worker answers (RV27)', async () => {
		const { page } = worker(false)
		const works = new GroundWorks(page)
		const asked = works.pixels('gravel', COLOR, 3, 32)
		// the app's runtime gone: the worker will answer nobody
		works.dispose()
		expect(await asked).toEqual(groundTexture('gravel', COLOR, 3, 32))
		expect(works.count).toBe(0)
	})
})

describe('the normals of the ground’s layers', () => {
	it('are made in the worker where there is one, as they are here, the pixels handed over as a copy', async () => {
		const { page } = worker()
		const size = 16
		const pixels = groundTexture('cobbles', COLOR, 3, size)
		const both = new Uint8Array(pixels.length * 2)
		both.set(pixels)
		both.set(groundTexture('gravel', COLOR, 4, size), pixels.length)
		const made = new GroundWorks(page).normals(both, 2, size, [false, true])
		expect(made).toBeInstanceOf(Promise)
		// (the page's pixels still there, its own)
		expect(both.length).toBe(pixels.length * 2)
		expect(await made).toEqual(heightNormals(both, 2, size, undefined, (layer) => layer === 1))
		// at once without a worker
		expect(new GroundWorks().normals(both, 2, size, [false, false])).toEqual(heightNormals(both, 2, size))
	})
})

describe('the picture of a sky’s clouds', () => {
	it('is made in the worker where there is one, as it is here, and kept for the app', async () => {
		const { page, asked } = worker()
		const works = new GroundWorks(page)
		const made = works.clouds(0.35, 64, 32)
		expect(made).toBeInstanceOf(Promise)
		const pixels = await made
		expect(pixels).toEqual(skyClouds(0.35, 64, 32))
		expect(works.clouds(0.35, 64, 32)).toBe(pixels)
		expect(asked).toHaveLength(1)
		// at once without a worker
		expect(new GroundWorks().clouds(0.35, 64, 32)).toEqual(pixels)
	})
})

describe('an app’s ground works (C8)', () => {
	it('are its runtime’s: two apps of a page each keep their own, each with its worker', async () => {
		const { page, asked } = worker()
		const withWorker = new ClientRuntime({ groundWorker: page })
		const without = new ClientRuntime()
		expect(withWorker.ground).not.toBe(without.ground)
		await withWorker.ground.pixels('cobbles', COLOR, 5, 32)
		without.ground.pixelsNow('cobbles', COLOR, 5, 32)
		expect(asked).toHaveLength(1)
		expect([withWorker.ground.count, without.ground.count]).toEqual([1, 1])
	})
})
