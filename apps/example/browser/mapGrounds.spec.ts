/**
 * A ground of the map's own, made from a picture in the Terrain panel: brought by the map, a swatch with its picture,
 * picked to paint with, renamed and taken away from its right click
 */
import { expect, passed, test } from './fixture'
import sharp from 'sharp'
import { openEditor } from './editorPage'

/** The editor as these tests ask it: anything it has by name */
type Anything = any

test('a ground of the map’s own is made from a picture, painted with, renamed and taken away', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	await page.evaluate(() => window.__v12.editor.dock!.open('terrain'))
	// a picture of red stone
	const png = await sharp({ create: { width: 64, height: 64, channels: 3, background: { r: 200, g: 40, b: 30 } } })
		.png()
		.toBuffer()
	const chooser = page.waitForEvent('filechooser')
	await page.locator('[data-new-ground]').click()
	await (await chooser).setFiles({ name: 'Red Stone.png', mimeType: 'image/png', buffer: png })

	// made: its editor opens, to be adjusted, and closed for now
	await expect(page.locator('[data-ground-editor]')).toBeVisible()
	await page.getByRole('button', { name: 'Done' }).click()
	const swatch = page.locator('[data-terrain-panel] [data-own-ground="map-red-stone"]')
	await expect(swatch).toBeVisible()
	const made = await page.evaluate(() => {
		const { editor } = window.__v12
		return {
			tiles: editor.map.environment!.tiles,
			packed: Object.keys(editor.pack),
			brush: editor.tool.brush.tile,
			tool: editor.tool.picked,
			tileset: editor.map.tileset
		}
	})
	expect(made.tiles).toHaveLength(1)
	expect(made.tiles![0]).toMatchObject({ id: 'map-red-stone', name: 'Red Stone', texture: 'red-stone.png' })
	// coloured as the picture is
	expect(made.tiles![0].color[0]).toBeCloseTo(200 / 255, 1)
	expect(made.packed).toContain('textures/red-stone.png')
	// picked to paint with
	expect(made.brush).toBe(made.tileset.indexOf('map-red-stone') + 1)
	expect(made.tool).toMatchObject({ kind: 'brush', brush: 'paint' })
	await expect(swatch).toHaveAttribute('style', /url\(/)

	// renamed from its right click
	await swatch.click({ button: 'right' })
	await page.locator('[role=menu]:visible').getByRole('menuitem', { name: 'Rename…' }).click()
	const name = page.getByLabel('Its name')
	await name.fill('Crimson')
	await name.press('Enter')
	await expect.poll(() => page.evaluate(() => window.__v12.editor.map.environment!.tiles![0].name)).toBe('Crimson')

	// and taken away
	await swatch.click({ button: 'right' })
	await page.locator('[role=menu]:visible').getByRole('menuitem', { name: 'Remove' }).click()
	await page.getByRole('button', { name: 'Remove' }).click()
	await expect(swatch).toHaveCount(0)
	expect(await page.evaluate(() => window.__v12.editor.map.environment?.tiles)).toBeUndefined()
	expect(errors).toEqual([])
})

test('a texture taken in by the Assets panel is made a ground there, and painted with the mouse', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	// a JPEG of a checker, as the Assets window takes it into the map
	const size = 64
	const raw = Buffer.alloc(size * size * 3)
	for (let y = 0; y < size; y++)
		for (let x = 0; x < size; x++) raw.fill(((x >> 3) + (y >> 3)) % 2 ? 220 : 40, (y * size + x) * 3, (y * size + x) * 3 + 3)
	const jpeg = await sharp(raw, { raw: { width: size, height: size, channels: 3 } })
		.jpeg()
		.toBuffer()
	await page.evaluate(
		(bytes) => {
			const { editor } = window.__v12
			editor.mapFiles.addToPack('textures/slate.jpg', new Uint8Array(bytes))
			editor.openAssets('textures/slate.jpg')
		},
		[...jpeg]
	)
	// the Assets panel opens on it, picked
	await expect(page.locator('[data-asset-picked]')).toHaveText('textures/slate.jpg')
	await page.locator('[data-paint-ground]').click()
	// the ground is picked to paint with
	await expect.poll(() => page.evaluate(() => window.__v12.editor.map.tileset.indexOf('map-slate') + 1)).toBeGreaterThan(0)
	const index = await page.evaluate(() => window.__v12.editor.map.tileset.indexOf('map-slate') + 1)
	expect(await page.evaluate(() => [window.__v12.editor.tool.brush.tile, window.__v12.editor.tool.picked])).toEqual([
		index,
		{ kind: 'brush', brush: 'paint' }
	])

	// painted with the mouse
	const box = (await page.locator('canvas').first().boundingBox())!
	const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
	await page.mouse.move(at.x, at.y)
	await page.mouse.down()
	for (let i = 0; i < 10; i++) await page.mouse.move(at.x + i * 6, at.y)
	await page.mouse.up()
	await expect
		.poll(() => page.evaluate((index) => window.__v12.editor.map.tiles.filter((tile: number) => tile === index).length, index))
		.toBeGreaterThan(10)
	// and the same texture again is the same ground
	expect(await page.evaluate(() => window.__v12.editor.groundFromTexture('slate.jpg').then((made: Anything) => made.value.id))).toBe('map-slate')
	expect(await page.evaluate(() => window.__v12.editor.map.environment!.tiles!.length)).toBe(1)
	expect(errors).toEqual([])
})

test('many grounds: the swatches show some, the one picked among them, and a button lists them all to find one', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	await page.evaluate(() => {
		const { editor } = window.__v12
		editor.dock!.open('terrain')
		editor.edit((map: Anything) => {
			for (let i = 1; i <= 12; i++) map.look.addTile({ name: `Stone ${i}`, color: [i / 12, 0.3, 0.3] })
		})
	})
	const panel = page.locator('[data-terrain-panel]')
	const more = panel.locator('[data-more-grounds]')
	const total = await page.evaluate(() => window.__v12.editor.tiles.length)
	// 14 of them, and the rest behind the button
	await expect(more).toHaveText(`+${total - 14}`)
	await expect(panel.locator('[data-own-ground="map-stone-12"]')).toHaveCount(0)

	await more.click()
	const list = page.locator('[data-grounds-list]')
	await expect(list.getByRole('button', { name: 'Stone 12', exact: true }).first()).toBeVisible()
	await page.locator('[data-grounds-search]').fill('stone 12')
	await expect(list.locator('> div')).toHaveCount(1)
	await list.getByText('Stone 12').click()
	await expect(list).toHaveCount(0)
	// picked: painted with, and shown in the row in the place of the last
	const index = await page.evaluate(() => window.__v12.editor.map.tileset.indexOf('map-stone-12') + 1)
	expect(await page.evaluate(() => window.__v12.editor.tool.brush.tile)).toBe(index)
	await expect(panel.locator('[data-own-ground="map-stone-12"]')).toHaveCount(1)
	await page.screenshot({ path: process.env.SHOT ?? 'test-results/grounds.png' })
	expect(errors).toEqual([])
})

test('a ground’s picture is made larger and turned in its editor, and the map draws it so', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	await page.evaluate(() => window.__v12.editor.dock!.open('terrain'))
	// a checker, red and white, so that its size and turn can be seen
	const size = 64
	const raw = Buffer.alloc(size * size * 3)
	for (let y = 0; y < size; y++)
		for (let x = 0; x < size; x++) {
			const red = ((x >> 4) + (y >> 4)) % 2 === 0
			raw.set(red ? [210, 40, 30] : [240, 240, 240], (y * size + x) * 3)
		}
	const png = await sharp(raw, { raw: { width: size, height: size, channels: 3 } })
		.png()
		.toBuffer()
	const chooser = page.waitForEvent('filechooser')
	await page.locator('[data-new-ground]').click()
	await (await chooser).setFiles({ name: 'checker.png', mimeType: 'image/png', buffer: png })
	// made: its editor opens, to be adjusted
	const editor = page.locator('[data-ground-editor]')
	await expect(editor).toBeVisible()
	// painted all over the middle of the view
	await page.evaluate(() => {
		const { editor } = window.__v12
		const at = { ...editor.camera.focus }
		editor.doc.brushes.beginStroke('paint', at, { ...editor.tool.brush, radius: 14 })
		editor.doc.brushes.continueStroke(at, 1 / 30)
		editor.doc.brushes.endStroke()
		editor.changed()
	})
	const view = page.locator('canvas').first()
	const box = (await view.boundingBox())!
	const middle = { x: box.x + box.width / 2 - 150, y: box.y + box.height / 2 - 100, width: 300, height: 200 }
	await passed(page, { frames: 5 })
	const before = await page.screenshot({ clip: middle })

	// larger, from the keyboard, as a slider is moved: a step of the history when let go
	await editor.locator('[data-part=thumb]').first().focus()
	for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowRight')
	await expect.poll(() => page.evaluate(() => window.__v12.editor.map.environment!.tiles![0].scale)).toBe(8)
	// turned
	await editor.locator('[data-part=thumb]').nth(1).focus()
	await page.keyboard.press('PageUp')
	await expect.poll(() => page.evaluate(() => window.__v12.editor.map.environment!.tiles![0].turn)).toBeGreaterThan(0)
	await passed(page, { frames: 5 })
	const after = await page.screenshot({ clip: middle })
	expect(after.equals(before)).toBe(false)

	// darker, and greyer: the map draws it so, the picture kept as it was
	await editor.locator('[data-ground-knob=brightness] [data-part=thumb]').focus()
	for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowLeft')
	await editor.locator('[data-ground-knob=saturation] [data-part=thumb]').focus()
	await page.keyboard.press('Home')
	await expect.poll(() => page.evaluate(() => window.__v12.editor.map.environment!.tiles![0].adjust)).toEqual({ brightness: -0.3, saturation: -1 })
	await passed(page, { frames: 5 })
	const adjusted = await page.screenshot({ clip: middle })
	expect(adjusted.equals(after)).toBe(false)
	// its colour follows: the swatch's and the minimap's
	const color = await page.evaluate(() => window.__v12.editor.tiles.find((tile: Anything) => tile.own)!.color)
	expect(color[0]).toBeCloseTo(color[1], 3)
	await expect(page.locator('[data-terrain-panel] [data-own-ground="map-checker"]')).toHaveCSS('filter', /saturate\(0\)/)
	await page.screenshot({ path: process.env.SHOT ?? 'test-results/ground-adjusted.png' })

	// and back as at first, in one press
	await page.getByRole('button', { name: 'As at first' }).click()
	expect(await page.evaluate(() => window.__v12.editor.map.environment!.tiles![0])).not.toHaveProperty('scale')
	expect(await page.evaluate(() => window.__v12.editor.map.environment!.tiles![0])).not.toHaveProperty('adjust')
	expect(errors).toEqual([])
})

test('a ground’s picture is made to repeat without a seam, from its editor', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	await page.evaluate(() => window.__v12.editor.dock!.open('terrain'))
	// dark on the left, light on the right: a hard line where one copy meets the next
	const size = 64
	const raw = Buffer.alloc(size * size * 3)
	for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) raw.set([Math.round((x / (size - 1)) * 220), 120, 40], (y * size + x) * 3)
	const png = await sharp(raw, { raw: { width: size, height: size, channels: 3 } })
		.png()
		.toBuffer()
	const chooser = page.waitForEvent('filechooser')
	await page.locator('[data-new-ground]').click()
	await (await chooser).setFiles({ name: 'gradient.png', mimeType: 'image/png', buffer: png })
	const editor = page.locator('[data-ground-editor]')
	await expect(editor).toBeVisible()
	await page.evaluate(() => {
		const { editor } = window.__v12
		const at = { ...editor.camera.focus }
		editor.doc.brushes.beginStroke('paint', at, { ...editor.tool.brush, radius: 14 })
		editor.doc.brushes.continueStroke(at, 1 / 30)
		editor.doc.brushes.endStroke()
		editor.changed()
	})
	const box = (await page.locator('canvas').first().boundingBox())!
	const middle = { x: box.x + box.width / 2 + 120, y: box.y + box.height / 2 - 100, width: 160, height: 200 }
	await passed(page, { frames: 5 })
	const before = await page.screenshot({ clip: middle })
	const preview = await editor.locator('[data-ground-preview]').evaluate((element) => getComputedStyle(element).backgroundImage)

	await editor.locator('[data-ground-knob=seamless] [data-part=trigger]').click()
	await page.locator('[data-part=item]:visible', { hasText: 'Blend its edges' }).click()
	await expect.poll(() => page.evaluate(() => window.__v12.editor.map.environment!.tiles![0].seamless)).toBe('blend')
	// the preview shows the picture as the ground draws it now
	await expect.poll(() => editor.locator('[data-ground-preview]').evaluate((element) => getComputedStyle(element).backgroundImage)).not.toBe(preview)
	await passed(page, { frames: 5 })
	expect((await page.screenshot({ clip: middle })).equals(before)).toBe(false)
	await page.screenshot({ path: process.env.SHOT ?? 'test-results/ground-seamless.png' })
	expect(errors).toEqual([])
})

test('a ground made in code: a pattern in colours of one’s own, another way of it, and kept as a picture', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	await page.evaluate(() => window.__v12.editor.dock!.open('terrain'))
	await page.locator('[data-new-pattern]').click()
	const editor = page.locator('[data-ground-editor]')
	await expect(editor).toBeVisible()
	const tile = () => page.evaluate(() => window.__v12.editor.map.environment!.tiles![0])
	expect(await tile()).toMatchObject({ pattern: { kind: 'grass' } })
	expect((await tile()).texture).toBeUndefined()
	// its swatch is a picture of it
	await expect(page.locator('[data-terrain-panel] [data-own-ground]')).toHaveAttribute('style', /data:image\/png/)
	await page.evaluate(() => {
		const { editor } = window.__v12
		const at = { ...editor.camera.focus }
		editor.doc.brushes.beginStroke('paint', at, { ...editor.tool.brush, radius: 14 })
		editor.doc.brushes.continueStroke(at, 1 / 30)
		editor.doc.brushes.endStroke()
		editor.changed()
	})

	// sand, with a second colour and specks
	await editor.locator('[data-ground-knob=pattern] [data-scope=select][data-part=trigger]').click()
	await page.locator('[data-part=item]:visible', { hasText: 'Sand' }).click()
	await editor.getByText('and', { exact: true }).click()
	await editor.locator('[data-ground-knob=speckles] [data-part=thumb]').focus()
	for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight')
	await expect.poll(async () => (await tile()).pattern).toMatchObject({ kind: 'sand', speckles: 0.3, second: expect.any(Array) })
	// another way of it: a new seed
	const seed = (await tile())!.pattern!.seed
	await editor.getByRole('button', { name: 'Another' }).click()
	await expect.poll(async () => (await tile())!.pattern!.seed).not.toBe(seed)
	await passed(page, { frames: 5 })
	await page.screenshot({ path: process.env.SHOT ?? 'test-results/ground-pattern.png' })

	// kept as a picture of the map's: the ground is that picture from then on
	await editor.getByRole('button', { name: 'Save as a picture' }).click()
	await expect.poll(async () => (await tile()).texture).toBe('pattern.png')
	expect((await tile()).pattern).toBeUndefined()
	expect(await page.evaluate(() => Object.keys(window.__v12.editor.pack))).toContain('textures/pattern.png')
	expect(errors).toEqual([])
})

test('a ground mixed of two others, in patches: what of, how much of each, drawn so', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	await page.evaluate(() => window.__v12.editor.dock!.open('terrain'))
	await page.locator('[data-new-mix]').click()
	const editor = page.locator('[data-ground-editor]')
	await expect(editor).toBeVisible()
	const tile = () => page.evaluate(() => window.__v12.editor.map.environment!.tiles![0])
	expect((await tile()).mix).toMatchObject({ first: 'grass', second: 'darkGrass' })
	// its preview: the two, mixed as the ground mixes them
	await expect(editor.locator('[data-ground-preview]')).toHaveCSS('background-image', /data:image\/png/)
	// of dirt and snow, mostly snow
	const pick = async (label: string, name: string) => {
		await editor.getByRole('combobox', { name: label }).click()
		await page.locator('[data-part=item]:visible', { hasText: name }).first().click()
	}
	await pick('The first', 'Dirt')
	await pick('The second', 'Snow')
	await editor.locator('[data-ground-knob=balance] [data-part=thumb]').focus()
	for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight')
	await expect.poll(async () => (await tile()).mix).toMatchObject({ first: 'dirt', second: 'snow', balance: 0.8 })
	// its colour between theirs, the snow's more
	const color = (await tile()).color
	expect(color[2]).toBeGreaterThan(0.6)
	await page.evaluate(() => {
		const { editor } = window.__v12
		const at = { ...editor.camera.focus }
		editor.doc.brushes.beginStroke('paint', at, { ...editor.tool.brush, radius: 14 })
		editor.doc.brushes.continueStroke(at, 1 / 30)
		editor.doc.brushes.endStroke()
		editor.changed()
	})
	await passed(page, { frames: 7 })
	await page.screenshot({ path: process.env.SHOT ?? 'test-results/ground-mix.png' })
	expect(errors).toEqual([])
})

test('a border and the cliffs are adjusted in the Ground editor, from the Look panel', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	// a cliff in the middle of the view, to see its faces
	await page.evaluate(() => {
		const { editor } = window.__v12
		const at = { ...editor.camera.focus }
		editor.doc.brushes.beginStroke('cliffUp', at, { ...editor.tool.brush, radius: 6 })
		editor.doc.brushes.endStroke()
		editor.changed()
		editor.dock!.open('look')
	})
	const look = page.locator('[data-look-panel]')
	const fold = async (name: string) => {
		const at = look.locator(`[data-fold="${name}"]`)
		if ((await at.getAttribute('data-state')) !== 'open') await at.locator('[data-part=trigger]').first().click()
	}
	const editor = page.locator('[data-ground-editor]')
	const environment = () => page.evaluate(() => window.__v12.editor.map.environment)

	// a border: its Adjust… opens the Ground editor on it
	await fold('Borders of tiles')
	await look.getByRole('button', { name: 'Add a border' }).click()
	await look.locator('[data-border-adjust]').click()
	await expect(page.getByRole('dialog')).toContainText('Border:')
	await editor.locator('[data-ground-knob=scale] [data-part=thumb]').focus()
	for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight')
	await expect.poll(async () => (await environment())!.transitions![0]!.scale).toBe(6)
	// a border has no recipe of its own: its kind and colour alone
	await expect(editor.locator('[data-ground-knob=strength]')).toHaveCount(0)
	await page.getByRole('button', { name: 'Done' }).click()

	// the cliffs: their own, larger, greyer, and no turn
	await fold('Cliffs')
	await look.locator('[data-look-cliffs]').getByRole('button', { name: 'Adjust…' }).click()
	await expect(page.getByRole('dialog')).toContainText('Cliffs')
	await expect(editor.locator('[data-ground-knob=turn]')).toHaveCount(0)
	await editor.locator('[data-ground-knob=scale] [data-part=thumb]').focus()
	for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowRight')
	await editor.locator('[data-ground-knob=saturation] [data-part=thumb]').focus()
	await page.keyboard.press('Home')
	await expect.poll(async () => (await environment())!.cliff).toEqual({ scale: 8, adjust: { saturation: -1 } })
	await passed(page, { frames: 5 })
	await page.screenshot({ path: process.env.SHOT ?? 'test-results/ground-cliffs.png' })
	await page.getByRole('button', { name: 'Done' }).click()
	// and the game's rock again
	await look.locator('[data-look-cliffs]').getByRole('button', { name: "As the game's" }).click()
	expect((await environment())?.cliff).toBeUndefined()
	expect(errors).toEqual([])
})
