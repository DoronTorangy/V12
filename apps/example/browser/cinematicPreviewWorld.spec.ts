/**
 * The Cinematic panel's preview runs a world (E2E plan CN3): a game of the map as it is being edited, with no screen
 * of its own, drawn on the editor's stage. A footman named on the map is the world's: a move item of the units lane
 * walks it east as the preview plays, the director puts a second one down (the melee game's director plays in its
 * intro alone, but the preview's seat is a debug seat, and may say any cinematic plays), a scrub back puts the footman
 * where the map has it, and a scrub on runs the world again from the nearest checkpoint to where it had come
 */
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

/** The page's editor as this test asks it: anything it has by name */
type Anything = any

const SHOTS = process.env.SHOTS

const preview = <T>(page: Anything, read: (preview: Anything) => T) =>
	page.evaluate(
		(code: string) => new Function('preview', `return (${code})(preview)`)(window.__v12.editor.panels.api('cinematic')!.preview),
		read.toString()
	) as Promise<T>

test('the preview’s world: a move order walks the footman, the director puts one down, a scrub puts it back and runs on again', async ({ page }) => {
	test.setTimeout(240_000)
	const errors: string[] = []
	page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
	await openEditor(page)
	const start = await page.evaluate(async () => {
		const { editor } = window.__v12
		let id = 0
		const [one, two] = editor.map.players
		editor.edit((map: Anything) => {
			// somewhere for each side to start, so that it can be played here
			map.players.setStart(one.id, { x: 20, z: 20 })
			map.players.setStart(two.id, { x: 100, z: 100 })
			id = map.objects.place('footman', one.id, { x: 50, z: 50 }).id
		}, 'A footman')
		editor.setName({ object: id }, 'hero')
		await editor.files.write('cinematics/cn3.world.json', {
			id: 'cn3.world',
			lanes: [
				{
					id: 'units',
					kind: 'units',
					items: [
						{ at: 0.2, unit: 'newcomer', spawn: 'footman', owner: one.id, place: { x: 46, z: 54 } },
						{ at: 0.5, unit: 'hero', order: 'move', to: { x: 70, z: 50 } }
					]
				}
			],
			markers: [],
			length: 6,
			play: { letterbox: false }
		})
		editor.dock!.open('cinematic')
		await editor.panels.when('cinematic')
		await editor.panels.api('cinematic')!.open('cn3.world')
		return { x: 50, z: 50 }
	})
	// the world made of the map, its units drawn in the place of the map's: the hero by its name, where the map has it
	await page.waitForFunction(() => !window.__v12.editor.panels.api('cinematic')!.preview.catchingUp, undefined, { timeout: 60_000 })
	expect(await page.evaluate(() => window.__v12.editor.drawing.worldShown)).toBe(true)
	const hero = await preview(page, (p) => p.stage.named('hero'))
	expect(typeof hero).toBe('number')
	expect(await preview(page, (p) => p.stage.where(p.stage.named('hero')))).toEqual(start)
	expect(await preview(page, (p) => p.stage.world !== null)).toBe(true)
	// played: the newcomer is put down by the director, the hero walks east
	await page.locator('[data-cinematic-panel]').focus()
	await page.keyboard.press('Space')
	// (past the tick after 3 s, where the third checkpoint is taken)
	await page.waitForFunction(() => window.__v12.editor.panels.api('cinematic')!.preview.time > 3.2, undefined, { timeout: 60_000 })
	await page.keyboard.press('Space')
	expect(await preview(page, (p) => p.running())).toBe(false)
	const played = await preview(page, (p) => ({
		time: p.time,
		hero: p.stage.where(p.stage.named('hero')),
		newcomer: p.stage.named('newcomer'),
		busy: p.stage.world.unit(p.stage.named('hero')).busy,
		checkpoints: p.world.saved.map((each: Anything) => each.at)
	}))
	expect(played.hero.x).toBeGreaterThan(start.x + 4)
	expect(typeof played.newcomer).toBe('number')
	expect(played.busy).toBe(true)
	expect(played.checkpoints.length).toBeGreaterThanOrEqual(3)
	process.stdout.write(
		`the preview's world: the hero at (${played.hero.x.toFixed(2)}, ${played.hero.z.toFixed(2)}) after ${played.time.toFixed(2)} s, checkpoints at ${played.checkpoints.map((at: number) => at.toFixed(2)).join(', ')}\n`
	)
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/cn3-played.png` })
	// a scrub back to the start: the world made anew, the hero where the map has it, the newcomer not yet there
	await preview(page, (p) => p.seek(0))
	await page.waitForFunction(() => !window.__v12.editor.panels.api('cinematic')!.preview.catchingUp, undefined, { timeout: 60_000 })
	expect(await preview(page, (p) => p.stage.where(p.stage.named('hero')))).toEqual(start)
	expect(await preview(page, (p) => p.stage.named('newcomer'))).toBeUndefined()
	// a scrub on to where it was played to: from the checkpoint before, the world run again to the same spot
	await preview(page, (p) => p.seek(3))
	await page.waitForFunction(() => !window.__v12.editor.panels.api('cinematic')!.preview.catchingUp, undefined, { timeout: 60_000 })
	const again = await preview(page, (p) => ({ time: p.time, hero: p.stage.where(p.stage.named('hero')), newcomer: p.stage.named('newcomer') }))
	expect(again.time).toBeCloseTo(3, 5)
	expect(typeof again.newcomer).toBe('number')
	// (the hero walks 2.5 cells a second east along a line: where it was at 3 s is a hair short of where it was at `played.time`)
	expect(again.hero.z).toBeCloseTo(played.hero.z, 1)
	expect(again.hero.x).toBeLessThanOrEqual(played.hero.x + 0.01)
	expect(again.hero.x).toBeGreaterThan(start.x + 4)
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/cn3-scrubbed.png` })
	// the preview off (the eye): the map's things are drawn again
	await page.locator('[data-cinematic-panel] [data-cinematic-preview]').click()
	await expect.poll(() => page.evaluate(() => window.__v12.editor.drawing.worldShown)).toBe(false)
	expect(errors).toEqual([])
	await page.evaluate(() => window.__v12.editor.files.discard('cinematics/cn3.world.json'))
})
