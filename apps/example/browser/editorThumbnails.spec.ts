/**
 * Model pictures face front and stand up (EDF2). A model faces +Z (glTF's front, a unit with facing 0), and the pictures of
 * the Content drawer, and the editor's other previews (the brush scatter, the cinematic's), were taken from -Z: from behind.
 * A fixture model has a front of two colours (red above green) and a back of blue; its picture, on each renderer, shows red
 * above green and no blue. A Z-up copy of it is stood upright by `ModelDef.up`. The renderer's preview is read the right
 * way up (its rows in the order WebGPU gives them). `SHOTS=<folder>` saves the Content tiles of the characters
 * and the nature models, for the eye (`docs/screenshots/edf2`)
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'
import { openEditor, rail } from './editorPage'

/** The page as these tests ask it: anything it has by name */
type Anything = any
declare const window: Window & { fixtureGlb?: (zUp: boolean) => string; classify?: (url: string) => Promise<Shares> }

const SHOTS = process.env.SHOTS

interface Shares {
	/** Pixels drawn, and the share of red, green and blue among them in the upper half and the lower */
	drawn: number
	upper: { red: number; green: number; blue: number }
	lower: { red: number; green: number; blue: number }
	/** The drawn pixels' box, tall over wide */
	aspect: number
}

/** Puts on the page a fixture GLB maker (a blob address of a model) and a reader of a picture's colours */
async function tools(page: Page): Promise<void> {
	await page.evaluate(() => {
		window.fixtureGlb = (zUp) => {
			// a quad at depth z across x -half..half, from y0 to y1, facing +Z (or -Z); one colour each
			const quad = (z: number, y0: number, y1: number, color: number[], front: boolean, half = 1) => {
				const corners = [
					[-half, y0, z],
					[half, y0, z],
					[half, y1, z],
					[-half, y1, z]
				]
				// (the file is turned for Z-up: its up is +Z, its front -Y)
				const place = ([x, y, d]: number[]) => (zUp ? [x, -d, y] : [x, y, d])
				return { positions: corners.map(place), indices: front ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2], color }
			}
			const parts = [quad(0.5, 0, 1, [1, 0, 0, 1], true), quad(0.5, -1, 0, [0, 1, 0, 1], true), quad(-0.5, -0.5, 0.5, [0, 0, 1, 1], false, 0.3)]
			const positions = new Float32Array(parts.flatMap((part) => part.positions.flat()))
			const indices = new Uint16Array(parts.flatMap((part) => part.indices))
			const bounds = (part: { positions: number[][] }) => [0, 1, 2].map((axis) => part.positions.map((p) => p[axis]))
			const json = {
				asset: { version: '2.0' },
				scene: 0,
				scenes: [{ nodes: [0] }],
				nodes: [{ name: 'fixture', mesh: 0 }],
				meshes: [
					{
						primitives: parts.map((_, i) => ({ attributes: { POSITION: i }, indices: parts.length + i, material: i }))
					}
				],
				materials: parts.map((part) => ({
					pbrMetallicRoughness: { baseColorFactor: part.color, metallicFactor: 0, roughnessFactor: 1 },
					doubleSided: true
				})),
				accessors: [
					...parts.map((part, i) => ({
						bufferView: 0,
						byteOffset: i * 48,
						componentType: 5126,
						count: 4,
						type: 'VEC3',
						min: bounds(part).map((values) => Math.min(...values)),
						max: bounds(part).map((values) => Math.max(...values))
					})),
					...parts.map((_, i) => ({ bufferView: 1, byteOffset: i * 12, componentType: 5123, count: 6, type: 'SCALAR' }))
				],
				bufferViews: [
					{ buffer: 0, byteOffset: 0, byteLength: positions.byteLength },
					{ buffer: 0, byteOffset: positions.byteLength, byteLength: indices.byteLength }
				],
				buffers: [{ byteLength: positions.byteLength + indices.byteLength }]
			}
			const pad = (bytes: Uint8Array, fill: number) => {
				const out = new Uint8Array(Math.ceil(bytes.length / 4) * 4).fill(fill)
				out.set(bytes)
				return out
			}
			const text = pad(new TextEncoder().encode(JSON.stringify(json)), 0x20)
			const bin = new Uint8Array(positions.byteLength + indices.byteLength)
			bin.set(new Uint8Array(positions.buffer), 0)
			bin.set(new Uint8Array(indices.buffer), positions.byteLength)
			const body = pad(bin, 0)
			const file = new Uint8Array(12 + 8 + text.length + 8 + body.length)
			const view = new DataView(file.buffer)
			view.setUint32(0, 0x46546c67, true)
			view.setUint32(4, 2, true)
			view.setUint32(8, file.length, true)
			view.setUint32(12, text.length, true)
			view.setUint32(16, 0x4e4f534a, true)
			file.set(text, 20)
			view.setUint32(20 + text.length, body.length, true)
			view.setUint32(24 + text.length, 0x004e4942, true)
			file.set(body, 28 + text.length)
			return URL.createObjectURL(new Blob([file], { type: 'model/gltf-binary' }))
		}
		window.classify = async (url) => {
			const image = new Image()
			image.src = url
			await image.decode()
			const canvas = document.createElement('canvas')
			canvas.width = image.width
			canvas.height = image.height
			const context = canvas.getContext('2d')!
			context.drawImage(image, 0, 0)
			const { data } = context.getImageData(0, 0, image.width, image.height)
			const upper = { red: 0, green: 0, blue: 0 }
			const lower = { red: 0, green: 0, blue: 0 }
			let drawn = 0
			let [x0, x1, y0, y1] = [image.width, 0, image.height, 0]
			for (let y = 0; y < image.height; y++)
				for (let x = 0; x < image.width; x++) {
					const [r, g, b, a] = data.subarray((y * image.width + x) * 4, (y * image.width + x) * 4 + 4)
					// the picture's own ground (grey, or clear) is not the model
					const strong = Math.max(r, g, b) - Math.min(r, g, b) > 50
					if (!strong || a < 128) continue
					drawn++
					x0 = Math.min(x0, x)
					x1 = Math.max(x1, x)
					y0 = Math.min(y0, y)
					y1 = Math.max(y1, y)
					const half = y < image.height / 2 ? upper : lower
					if (r > g && r > b) half.red++
					else if (g > r && g > b) half.green++
					else if (b > r && b > g) half.blue++
				}
			const share = (half: typeof upper) => ({
				red: half.red / Math.max(drawn, 1),
				green: half.green / Math.max(drawn, 1),
				blue: half.blue / Math.max(drawn, 1)
			})
			return { drawn, upper: share(upper), lower: share(lower), aspect: (y1 - y0 + 1) / Math.max(x1 - x0 + 1, 1) }
		}
	})
}

/** The front of the fixture seen: red over green, none of the blue back */
function expectFront(seen: Shares): void {
	expect(seen.drawn).toBeGreaterThan(200)
	expect(seen.upper.red).toBeGreaterThan(0.15)
	expect(seen.lower.green).toBeGreaterThan(0.1)
	// (the camera looks down a little: the line between them is not the picture's middle exactly)
	expect(seen.upper.red).toBeGreaterThan(seen.lower.red * 1.5)
	expect(seen.lower.green).toBeGreaterThan(seen.upper.green * 1.5)
	expect(seen.upper.blue + seen.lower.blue).toBeLessThan(0.05)
}

/** The Content drawer's picture of the fixture, Z-up or not, stood up by `up` where given */
const picture = (page: Page, zUp: boolean, up?: 'z') =>
	page.evaluate(
		async ([flag, upright]) => {
			const editor = window.__v12.editor as Anything
			const src = window.fixtureGlb!(flag as boolean)
			const url = await editor.pictures.picture({ src, scale: 1, ...(upright && { up: upright }) })
			return window.classify!(url)
		},
		[zUp, up] as const
	)

test('the picture of a model in the Content drawer shows its front, upright', async ({ page }) => {
	await openEditor(page)
	await tools(page)
	expectFront(await picture(page, false))
	// a Z-up copy not told: it lies on its back, no red over green
	const lying = await picture(page, true)
	expect(lying.upper.red + lying.lower.green).toBeLessThan(0.3)
})

test('the previews on the main renderer show the front, the right way up', async ({ page }) => {
	await openEditor(page)
	await tools(page)
	const seen = await page.evaluate(async () => {
		const editor = window.__v12.editor as Anything
		return window.classify!(await editor.drawing.modelPreview(window.fixtureGlb!(false)))
	})
	expectFront(seen)
})

test('the Content tiles of the characters and the nature models, saved for the eye', async ({ page }) => {
	test.skip(!SHOTS, 'SHOTS=<folder> saves them')
	test.setTimeout(240_000)
	await openEditor(page)
	await rail(page, 'content').click()
	const panel = page.locator('[data-content-panel]')
	const shoot = async (words: string, name: string) => {
		await page.locator('[data-content-search]').fill(words)
		await page.waitForTimeout(500)
		await expect.poll(() => panel.locator('[data-content-item] img').count(), { timeout: 60_000 }).toBeGreaterThan(0)
		// every picture drawn: no more of them in eight seconds (a tile of a model that cannot be drawn keeps its letters)
		let last = -1
		for (let still = 0; still < 8;) {
			await page.waitForTimeout(1000)
			const now = await panel.locator('[data-content-item] img').count()
			still = now === last ? still + 1 : 0
			last = now
		}
		// every tile has its picture: none kept its letters (a texture let go under a model still showing it hung the drawing: B4)
		expect(await panel.locator('[data-content-item] img').count()).toBe(await panel.locator('[data-content-item]').count())
		await panel.screenshot({ path: `${SHOTS}/${name}.png` })
	}
	await shoot('common_tree', 'nature')
	await shoot('characters', 'characters')
})
