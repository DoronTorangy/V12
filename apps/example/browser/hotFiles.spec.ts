/**
 * Models and textures hot-reloaded (MF3): a `.glb` saved in the project's `public/models` while a game is played in the
 * page is loaded anew and its units drawn from it; a texture saved while the editor is open is drawn again from it, with
 * no new page. The dev server's file events carry it
 */
import { copyFile, mkdir, rm, rmdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

/** The editor, as this test asks it */
type Anything = any
declare const window: Window & { stillThePage?: boolean }

const ASSETS = fileURLToPath(new URL('../../../packages/assets/groups/characters/models/characters/', import.meta.url))
const OVERRIDE = new URL('../public/models/characters/', import.meta.url)

test('a game played in the page takes a model saved on disk the same way: loaded anew, its units drawn from it', async ({ page }) => {
	// (its first frames in software WebGPU are its shaders made: half a minute and more on CI)
	test.setTimeout(240_000)
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	try {
		await page.goto('/launch.html')
		await page.waitForFunction(() => (window as Anything).launched !== undefined)
		await page.evaluate(async () => {
			window.stillThePage = true
			;(window as Anything).played = await (window as Anything).launched.ready
		})
		const file = () =>
			page.evaluate(() => {
				// the triangles of the models the knights are drawn with (the units' view's bodies), each once
				const units = (window as Anything).played.world.units
				const knights = [...(units?.records?.values() ?? [])].filter((record: Anything) => record.body?.def?.src === 'characters/knight.glb')
				return [...new Set(knights.map((record: Anything) => record.body.model.triangles as number))].sort().join(' ')
			})
		await expect.poll(file, { timeout: 60_000 }).not.toBe('')
		const before = await file()
		await mkdir(OVERRIDE, { recursive: true })
		await copyFile(`${ASSETS}mage.glb`, new URL('knight.glb', OVERRIDE))
		await expect.poll(file, { timeout: 60_000 }).not.toBe(before)
		await copyFile(`${ASSETS}knight.glb`, new URL('knight.glb', OVERRIDE))
		await expect.poll(file, { timeout: 60_000 }).toBe(before)
		expect(await page.evaluate(() => window.stillThePage)).toBe(true)
	} finally {
		await rm(OVERRIDE, { recursive: true, force: true })
		await rmdir(new URL('../public/models/', import.meta.url)).catch(() => undefined)
	}
	expect(errors).toEqual([])
})

const TEXTURES = new URL('../public/textures/', import.meta.url)
/** A picture of one pixel */
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64')

test('a texture saved on disk while the editor is open is asked for at another address, and the ground is drawn again from it', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	try {
		await openEditor(page)
		await page.evaluate(() => {
			const { drawing } = window.__v12.editor as Anything
			const looks = drawing.terrainView.setLooks.bind(drawing.terrainView)
			;(window as Anything).groundDrawn = 0
			drawing.terrainView.setLooks = (next: unknown) => {
				;(window as Anything).groundDrawn++
				looks(next)
			}
		})
		const url = () => page.evaluate(() => (window.__v12.editor as Anything).assets.textureUrl('mf3-probe.png') as string)
		expect(await url()).toBe('/textures/mf3-probe.png')
		await mkdir(TEXTURES, { recursive: true })
		await writeFile(new URL('mf3-probe.png', TEXTURES), PIXEL)
		await expect.poll(url, { timeout: 30_000 }).toMatch(/^\/textures\/mf3-probe\.png\?v=\d+$/)
		expect(await page.evaluate(() => (window as Anything).groundDrawn)).toBeGreaterThan(0)
		// saved again: another address again
		const once = await url()
		await writeFile(new URL('mf3-probe.png', TEXTURES), Buffer.concat([PIXEL, Buffer.alloc(4)]))
		await expect.poll(url, { timeout: 30_000 }).not.toBe(once)
	} finally {
		await rm(TEXTURES, { recursive: true, force: true })
	}
	expect(errors).toEqual([])
})
