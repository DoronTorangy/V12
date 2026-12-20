/**
 * What the editor does across its parts (S33b), asked of it by name as a game's code would (`window.__v12?.editor`): the
 * selection, copying, the view, what is drawn over the map, its checks, another map opened. Each goes through more than
 * one part of `EditorClient`, so that a part that lost its way to another is seen here
 */
import type { Page } from '@playwright/test'
import { expect, passed, test } from './fixture'
import { openEditor } from './editorPage'

/** The editor as these tests ask it: anything it has by name */
type Anything = any

/** Two footmen put down side by side, as code puts them: their ids */
const twoFootmen = (page: Page): Promise<number[]> =>
	page.evaluate(() => {
		const { editor } = window.__v12
		const owner = editor.map.players[0].id
		const made: number[] = []
		editor.edit((map: Anything) => {
			for (const x of [40, 44]) made.push(map.objects.place('footman', owner, { x, z: 40 }).id)
		}, 'Two footmen')
		return made
	})

test('what is selected is copied, pasted, deleted and brought back', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	const before = await page.evaluate(() => window.__v12.editor.map.objects.length)
	const ids = await twoFootmen(page)

	const pasted = await page.evaluate(async (made) => {
		const { editor } = window.__v12
		editor.selection.replace({ objects: made })
		editor.clipboard.copySelection()
		await editor.clipboard.paste()
		return { objects: editor.map.objects.length, selected: [...editor.selection.ids('objects')], status: editor.status }
	}, ids)
	expect(pasted.objects).toBe(before + 4)
	// the copies are what is selected now, not what they were copied from
	expect(pasted.selected).toHaveLength(2)
	expect(pasted.selected).not.toContain(ids[0])
	expect(pasted.status).toBe('Pasted 2')

	const deleted = await page.evaluate(() => {
		const { editor } = window.__v12
		editor.selection.deleteSelection()
		return { objects: editor.map.objects.length, selected: editor.selection.ids('objects').size, dirty: editor.mapFiles.dirty }
	})
	expect(deleted).toEqual({ objects: before + 2, selected: 0, dirty: true })

	const undone = await page.evaluate(() => {
		const { editor } = window.__v12
		editor.undo()
		return editor.map.objects.length
	})
	expect(undone).toBe(before + 4)
	expect(errors).toEqual([])
})

test('the view, what is shown over the map and what is hidden follow what they are told', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	const ids = await twoFootmen(page)

	const seen = await page.evaluate((made) => {
		const { editor } = window.__v12
		const nothing = editor.framing.frameSelection()
		editor.selection.replace({ objects: made })
		const something = editor.framing.frameSelection()
		const near = editor.selection.whereIs({ object: made[0] })
		// the view looks between the two
		const focus = { ...editor.camera.focus }
		editor.framing.closeLook()
		const close = editor.camera.pose().distance
		editor.framing.closeLook()
		const back = editor.camera.pose().distance
		editor.toggleOverlay('walkable')
		editor.toggleOverlay('grid')
		const overlays = [...editor.overlays].sort()
		editor.selection.setHidden('units', true)
		const picked = editor.selection.takes({ object: made[0] })
		editor.selection.setHidden('units', false)
		editor.screen.hear(true)
		const hearing = editor.screen.hearing
		editor.screen.hear(false)
		return { nothing, something, near, focus, close, back, overlays, picked, hearing, after: editor.screen.hearing }
	}, ids)
	expect(seen.nothing).toBe(false)
	expect(seen.something).toBe(true)
	expect(seen.near).toMatchObject({ x: 40, z: 40 })
	expect(seen.focus.x).toBeCloseTo(42, 0)
	expect(seen.close).toBe(7)
	expect(seen.back).toBeGreaterThan(7)
	expect(seen.overlays).toEqual(['grid', 'names', 'walkable'])
	expect(seen.picked).toBe(false)
	expect(seen.hearing).toBe(true)
	expect(seen.after).toBe(false)

	// frames are drawn through all of it
	await passed(page, { frames: 2 })
	expect(errors).toEqual([])
})

test('a thing is shown from the checks, and another map is opened in the place of this one', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	const ids = await twoFootmen(page)

	const shown = await page.evaluate((made) => {
		const { editor } = window.__v12
		const problems = editor.problems
		editor.checks.showProblem({ message: 'Look here', about: { object: made[1] }, at: { x: 44, z: 40 } })
		return {
			problems: Array.isArray(problems),
			selected: [...editor.selection.ids('objects')],
			focus: { ...editor.camera.focus },
			tiles: editor.tiles.length,
			picture: editor.previewPicture(32).slice(0, 22),
			ground: editor.screen.groundAt(document.querySelector('canvas')!.clientWidth / 2, document.querySelector('canvas')!.clientHeight / 2)
		}
	}, ids)
	expect(shown.problems).toBe(true)
	expect(shown.selected).toEqual([ids[1]])
	expect(shown.focus.x).toBeCloseTo(44, 0)
	expect(shown.tiles).toBeGreaterThan(0)
	expect(shown.picture).toBe('data:image/png;base64,')
	expect(shown.ground).not.toBeNull()

	const opened = await page.evaluate(() => {
		const { editor } = window.__v12
		const ok = editor.open(editor.newMap(64), undefined)
		return {
			ok,
			width: editor.map.width,
			objects: editor.map.objects.length,
			selected: editor.selection.ids('objects').size,
			dirty: editor.mapFiles.dirty,
			undo: editor.doc.canUndo,
			state: editor.playState
		}
	})
	expect(opened).toEqual({ ok: true, width: 64, objects: 0, selected: 0, dirty: true, undo: false, state: 'stopped' })

	// the new ground is drawn, and the editor stops and goes on as a game played over it has it do
	await page.evaluate(() => {
		window.__v12.editor.plays.pause()
		window.__v12.editor.plays.resume()
	})
	await passed(page, { frames: 2 })
	expect(errors).toEqual([])
})
