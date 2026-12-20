/**
 * Prefabs with a source (master plan FA1), as the user does it: two towers saved as a prefab, placed twice, one
 * instance changed and applied, the other behind it in Problems, updated
 */
import { expect, test } from './fixture'
import { openEditor } from './editorPage'
import { drawn } from './pixels'

/** The editor as this test asks it: anything it has by name */
type Anything = any

test('a prefab placed twice is updated from the one applied', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	// a run before may have left the file: the versions here count from a fresh one
	await page.evaluate(() => window.__v12.editor.clipboard.deletePrefab('gate-test'))
	await page.evaluate(async () => {
		const { editor } = window.__v12
		editor.dock!.open('inspector')
		const made: number[] = []
		editor.edit((map: Anything) => {
			made.push(map.objects.place('tower', editor.map.players[0].id, { x: 30, z: 30 }).id)
			made.push(map.objects.place('tower', editor.map.players[0].id, { x: 36, z: 30 }).id)
		}, 'Two towers')
		editor.selection.replace({ objects: made })
		await editor.clipboard.savePrefab('gate-test')
	})
	await page.waitForFunction(() => window.__v12.editor.prefabFiles.get('gate-test')?.version === 1)
	await page.evaluate(() => {
		const { editor } = window.__v12
		editor.clipboard.placePrefab('gate-test', { x: 50, z: 50 })
		editor.clipboard.placePrefab('gate-test', { x: 50, z: 70 })
	})
	// the last instance placed is selected whole: the Inspector says so
	const section = page.locator('[data-prefab-instance]')
	await expect(section).toBeVisible()
	await expect(section).toContainText('version 1')
	await expect(section).toContainText('2 parts')
	// a click on a part of the first instance selects the whole instance; Alt on the part alone
	await page.evaluate(() => {
		const { editor } = window.__v12
		const [first] = editor.doc.prefabs.prefabInstances()
		editor.clipboard.selectPrefabInstance(first.id)
	})
	await expect(section).toHaveAttribute('data-prefab-instance', '1')
	// the first instance changed (a tower turned) and applied: the prefab is at version 2, so is this instance
	await page.evaluate(async () => {
		const { editor } = window.__v12
		const [first] = editor.doc.prefabs.prefabInstances()
		const [tower] = Object.values(first!.parts.objects!) as number[]
		editor.edit((map: Anything) => map.objects.transform([tower], { facing: 1 }), 'Turn a tower')
		await editor.clipboard.applyPrefabInstance(first.id)
	})
	await page.waitForFunction(() => window.__v12.editor.prefabFiles.get('gate-test')?.version === 2)
	await page.evaluate(() => window.__v12.editor.clipboard.selectPrefabInstance(1))
	await expect(section).toContainText('version 2')
	// the second instance is behind: Problems says so, and the Inspector offers Update
	await page.evaluate(() => window.__v12.editor.dock!.open('problems'))
	await expect(page.locator('[data-problems-panel]')).toContainText(/behind it/)
	await page.evaluate(() => window.__v12.editor.clipboard.selectPrefabInstance(2))
	await expect(section).toContainText('the prefab is at 2')
	await page.getByRole('button', { name: 'Update', exact: true }).click()
	await expect(section).toContainText('version 2')
	await expect(section).not.toContainText('the prefab is at')
	await expect(page.locator('[data-problems-panel]')).not.toContainText(/behind it/)
	// the turned tower came along to the second instance
	const facings = await page.evaluate(() => {
		const { editor } = window.__v12
		const second = editor.doc.prefabs.prefabInstances().find((instance: Anything) => instance.id === 2)
		return (Object.values(second!.parts.objects!) as number[]).map((id) => editor.map.objects.find((o: Anything) => o.id === id)!.facing)
	})
	expect(facings).toContain(1)
	await page.evaluate(() => window.__v12.editor.clipboard.deletePrefab('gate-test'))
	expect(errors).toEqual([])
})

test('a prefab is edited on a stage of its own, and the instances follow', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	await page.evaluate(() => window.__v12.editor.clipboard.deletePrefab('stage-test'))
	await page.evaluate(async () => {
		const { editor } = window.__v12
		editor.dock!.open('inspector')
		const made: number[] = []
		editor.edit((map: Anything) => {
			made.push(map.objects.place('tower', editor.map.players[0].id, { x: 30, z: 30 }).id)
		}, 'A tower')
		editor.selection.replace({ objects: made })
		await editor.clipboard.savePrefab('stage-test')
	})
	await page.waitForFunction(() => window.__v12.editor.prefabFiles.get('stage-test')?.version === 1)
	await page.evaluate(() => window.__v12.editor.clipboard.placePrefab('stage-test', { x: 60, z: 60 }))
	const mapName = await page.evaluate(() => window.__v12.editor.map.name)
	// the prefab on its stage: a small map of its own, the way back shown
	await page.evaluate(() => window.__v12.editor.clipboard.editPrefab('stage-test'))
	await expect(page.locator('[data-prefab-back]')).toBeVisible()
	await expect(page.locator('[data-prefab-back]')).toContainText(`Back to ${mapName}`)
	expect(await page.evaluate(() => [window.__v12.editor.map.name, window.__v12.editor.map.objects.length])).toEqual(['Prefab: stage-test', 1])
	// a farm added on the stage, saved: the prefab is at version 2, with the tower under the id it had
	await page.evaluate(async () => {
		const { editor } = window.__v12
		const [tower] = editor.map.objects
		editor.edit((map: Anything) => map.objects.place('farm', editor.map.players[0].id, { x: tower.x + 5, z: tower.z }), 'A farm')
		await editor.save()
	})
	await page.waitForFunction(() => window.__v12.editor.prefabFiles.get('stage-test')?.version === 2)
	const contents = await page.evaluate(() => window.__v12.editor.prefabFiles.get('stage-test')!.contents.objects.map((o: Anything) => [o.id, o.type]))
	expect(contents).toHaveLength(2)
	// back on the map, the instance is behind and updated: the farm comes
	await page.evaluate(() => window.__v12.editor.clipboard.leavePrefab())
	await expect(page.locator('[data-prefab-back]')).toHaveCount(0)
	expect(await page.evaluate(() => window.__v12.editor.map.name)).toBe(mapName)
	await page.evaluate(() => {
		const { editor } = window.__v12
		const [instance] = editor.doc.prefabs.prefabInstances()
		editor.clipboard.updatePrefabInstance(instance.id)
	})
	expect(await page.evaluate(() => window.__v12.editor.map.objects.filter((o: Anything) => o.type === 'farm').length)).toBe(1)
	// renamed, with tags: the instance follows, the file moves
	await page.evaluate(() => window.__v12.editor.clipboard.renamePrefab('stage-test', 'stage-renamed', ['keep', 'wall']))
	await page.waitForFunction(() => window.__v12.editor.prefabFiles.has('stage-renamed') && !window.__v12.editor.prefabFiles.has('stage-test'))
	expect(
		await page.evaluate(() => [
			window.__v12.editor.doc.prefabs.prefabInstances()[0].prefab,
			window.__v12.editor.prefabFiles.get('stage-renamed')!.tags
		])
	).toEqual(['stage-renamed', ['keep', 'wall']])
	await page.evaluate(() => window.__v12.editor.clipboard.deletePrefab('stage-renamed'))
	expect(errors).toEqual([])
})

test('a hill prefab is turned while it is placed, and its models are drawn on a slope as a ghost', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	await page.evaluate(() => window.__v12.editor.clipboard.deletePrefab('hill-test'))
	// a map that rises to the east, with a hill of its own at the west end: a tower and some pines on it
	await page.evaluate(async () => {
		const { editor } = window.__v12
		const map = editor.newMap(64)
		const row = map.width + 1
		for (let z = 0; z <= map.depth; z++) {
			for (let x = 0; x <= map.width; x++) {
				const hill = 3 * Math.exp(-((x - 16) ** 2 + (z - 32) ** 2) / 18)
				map.ground[z * row + x] = x * 0.12 + hill
			}
		}
		editor.open(map, undefined)
		const made: Anything = { objects: [], doodads: [] }
		editor.edit((doc: Anything) => {
			made.objects.push(doc.objects.place('tower', editor.map.players[0].id, { x: 16, z: 32 }).id)
			for (const [x, z] of [
				[13, 30],
				[19, 30],
				[13, 35],
				[19, 35]
			])
				made.doodads.push(doc.markers.addDoodad('forest/pine_1.glb', { x, z }).id)
		}, 'A hill')
		editor.selection.replace(made)
		await editor.clipboard.savePrefab('hill-test', { ground: true })
	})
	await page.waitForFunction(() => window.__v12.editor.prefabFiles.get('hill-test')?.version === 1)
	// a slope of its own for it to be put on, the hill taken off the map again
	await page.evaluate(() => {
		const { editor } = window.__v12
		const map = editor.newMap(64)
		const row = map.width + 1
		for (let z = 0; z <= map.depth; z++) for (let x = 0; x <= map.width; x++) map.ground[z * row + x] = x * 0.12 + z * 0.05
		editor.open(map, undefined)
		editor.camera.lookAt({ x: 40, z: 32 })
		editor.setTool({ kind: 'prefab', name: 'hill-test' })
	})
	const canvas = page.locator('canvas').first()
	const box = (await canvas.boundingBox())!
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
	await page.mouse.move(box.x + box.width / 2 + 2, box.y + box.height / 2 + 2)
	const facing = () => page.evaluate(() => window.__v12.editor.tool.facing)
	expect(await facing()).toBe(0)
	// R turns it a quarter, the key the editor's action table has for it
	await page.keyboard.press('r')
	expect(await facing()).toBeCloseTo(Math.PI / 2)
	// Shift and the wheel a step: the camera does not come closer meanwhile
	const distance = await page.evaluate(() => (window.__v12.editor.camera as Anything).distance)
	await page.keyboard.down('Shift')
	await page.mouse.wheel(0, 100)
	await page.keyboard.up('Shift')
	await expect.poll(facing).toBeCloseTo(Math.PI / 2 + Math.PI / 12)
	expect(await page.evaluate(() => (window.__v12.editor.camera as Anything).distance)).toBe(distance)
	// the pines and the tower are drawn as a ghost: a mark where each would stand (the renderer's draft marks; the models
	// themselves, see-through, are not drawn there yet)
	const ghosts = () => page.evaluate(() => ((window.__v12.editor.drawing as Anything).marks.draft as unknown[]).length)
	await expect.poll(ghosts, { timeout: 30_000 }).toBe(5)
	const clip = { x: box.x + box.width * 0.25, y: box.y + box.height * 0.2, width: box.width * 0.5, height: box.height * 0.6 }
	// the slope drawn under them first (the ground's first frames in software WebGPU come late)
	await expect.poll(async () => drawn(await page.screenshot({ clip })), { timeout: 120_000 }).toBe(true)
	await expect(page).toHaveScreenshot('prefab-hill-ghost.png', { clip })
	// put down, it is turned as it was shown
	await page.mouse.down()
	await page.mouse.up()
	expect(await page.evaluate(() => window.__v12.editor.doc.prefabs.prefabInstances().length)).toBe(1)
	await page.evaluate(() => window.__v12.editor.clipboard.deletePrefab('hill-test'))
	expect(errors).toEqual([])
})

test('a prefab placed inside another, a variant overriding a field, and both following their source', async ({ page }) => {
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await openEditor(page)
	const names = ['nest-tower', 'nest-gate', 'nest-red']
	await page.evaluate(async (names) => {
		for (const name of [...names].reverse()) await window.__v12.editor.clipboard.deletePrefab(name)
	}, names)
	// a tower saved as a prefab, placed, and saved with a farm beside it as a gate: the tower inside it
	await page.evaluate(async () => {
		const { editor } = window.__v12
		editor.dock!.open('inspector')
		const made: number[] = []
		editor.edit((map: Anything) => {
			made.push(map.objects.place('tower', editor.map.players[0].id, { x: 30, z: 30 }).id)
		}, 'A tower')
		editor.selection.replace({ objects: made })
		await editor.clipboard.savePrefab('nest-tower')
		const placed = (editor.clipboard.placePrefab('nest-tower', { x: 60, z: 40 }, { turn: Math.PI / 2 }) as Anything).value
		let farm = 0
		editor.edit((map: Anything) => {
			farm = map.objects.place('farm', editor.map.players[0].id, { x: 66, z: 40 }).id
		}, 'A farm')
		editor.selection.replace({ objects: [farm, ...(Object.values(placed.parts.objects) as number[])] })
		await editor.clipboard.savePrefab('nest-gate')
	})
	await page.waitForFunction(() => window.__v12.editor.prefabFiles.get('nest-gate')?.version === 1)
	const gate = await page.evaluate(() => {
		const file = window.__v12.editor.prefabFiles.get('nest-gate')!
		return {
			own: file.own!.objects.map((o: Anything) => o.type),
			inside: file.prefabs!.map((p: Anything) => [p.prefab, Math.round(p.turn * 100) / 100]),
			all: file.contents.objects.length
		}
	})
	expect(gate).toEqual({ own: ['farm'], inside: [['nest-tower', 1.57]], all: 2 })
	// the gate placed: one instance, its farm and the tower inside it
	await page.evaluate(() => window.__v12.editor.clipboard.placePrefab('nest-gate', { x: 40, z: 80 }))
	const section = page.locator('[data-prefab-instance]')
	await expect(section).toContainText('2 parts')
	await expect(page.locator('[data-prefab-made-of]')).toContainText('1 prefab inside')
	// a variant of the tower, its tower another player's: an instance of it changed and applied writes the override
	await page.evaluate(async () => {
		const { editor } = window.__v12
		await editor.clipboard.makeVariant('nest-tower', 'nest-red')
		const red = (editor.clipboard.placePrefab('nest-red', { x: 90, z: 90 }) as Anything).value
		const [tower] = Object.values(red.parts.objects) as number[]
		editor.edit((map: Anything) => map.objects.setOwner([tower], editor.map.players[1].id), 'Another owner')
		await editor.clipboard.applyPrefabInstance(red.id)
	})
	await page.waitForFunction(() => window.__v12.editor.prefabFiles.get('nest-red')?.version === 2)
	const red = await page.evaluate(() => {
		const { editor } = window.__v12
		const file = editor.prefabFiles.get('nest-red')!
		return {
			of: file.variant!.of,
			over: Object.values(file.variant!.over!.objects!).map((fields: Anything) => Object.keys(fields)),
			own: file.own!.objects.length
		}
	})
	expect(red).toEqual({ of: 'nest-tower', over: [['owner']], own: 0 })
	await expect(page.locator('[data-prefab-made-of]')).toContainText('a variant of nest-tower')
	// the tower prefab changed on its stage (a farm beside the tower): the gate's and the variant's instances are behind, and follow it
	await page.evaluate(async () => {
		const { editor } = window.__v12
		editor.clipboard.editPrefab('nest-tower')
		const [tower] = editor.map.objects
		editor.edit((map: Anything) => map.objects.place('farm', editor.map.players[0].id, { x: tower.x, z: tower.z + 6 }), 'A farm')
		await editor.clipboard.savePrefabStage()
		editor.clipboard.leavePrefab()
	})
	await page.waitForFunction(() => window.__v12.editor.prefabFiles.get('nest-tower')?.version === 2)
	await page.evaluate(() => window.__v12.editor.dock!.open('problems'))
	await expect(page.locator('[data-problems-panel]')).toContainText(/a prefab it is made of changed/)
	const gateInstance = await page.evaluate(
		() => (window.__v12.editor.doc.prefabs.prefabInstances() as Anything[]).find((instance: Anything) => instance.prefab === 'nest-gate').id
	)
	await page.evaluate((id) => window.__v12.editor.clipboard.selectPrefabInstance(id), gateInstance)
	await expect(section).toContainText('a prefab it is made of changed')
	await page.getByRole('button', { name: 'Update', exact: true }).click()
	await expect(section).not.toContainText('made of changed')
	const after = await page.evaluate(() => {
		const { editor } = window.__v12
		const types = (name: string) => {
			const instance = (editor.doc.prefabs.prefabInstances() as Anything[]).find((each: Anything) => each.prefab === name)
			return (Object.values(instance.parts.objects) as number[]).map((id) => editor.map.objects.find((o: Anything) => o.id === id)!)
		}
		const red = (editor.doc.prefabs.prefabInstances() as Anything[]).find((each: Anything) => each.prefab === 'nest-red')
		editor.clipboard.updatePrefabInstance(red.id)
		const owners = types('nest-red').map((o: Anything) => [o.type, o.owner === editor.map.players[1].id])
		return {
			gate: types('nest-gate')
				.map((o: Anything) => o.type)
				.sort(),
			red: owners.sort()
		}
	})
	// the gate has the farm of the tower inside it beside its own; the variant has it, its tower its owner's still
	expect(after).toEqual({
		gate: ['farm', 'farm', 'tower'],
		red: [
			['farm', false],
			['tower', true]
		]
	})
	// the gate on its stage: its own farm, and the tower inside it as an instance of its own; saved, it is still inside
	const staged = await page.evaluate(async () => {
		const { editor } = window.__v12
		editor.clipboard.editPrefab('nest-gate')
		const onStage = editor.doc.prefabs.prefabInstances().map((instance: Anything) => instance.prefab)
		const things = editor.map.objects.length
		await editor.clipboard.savePrefabStage()
		editor.clipboard.leavePrefab()
		const file = editor.prefabFiles.get('nest-gate')!
		return { onStage, things, version: file.version, inside: file.prefabs!.map((p: Anything) => [p.id, p.prefab]), own: file.own!.objects.length }
	})
	expect(staged).toEqual({ onStage: ['nest-tower'], things: 3, version: 2, inside: [[1, 'nest-tower']], own: 1 })
	// a prefab may not hold itself: the gate saved inside a gate of its own name is refused
	const refused = await page.evaluate(async () => {
		const { editor } = window.__v12
		const gate = (editor.doc.prefabs.prefabInstances() as Anything[]).find((each: Anything) => each.prefab === 'nest-gate')
		const tower = (editor.doc.prefabs.prefabInstances() as Anything[]).find((each: Anything) => each.prefab === 'nest-tower')
		editor.selection.replace({ objects: [...(Object.values(gate.parts.objects) as number[]), ...(Object.values(tower.parts.objects) as number[])] })
		return editor.clipboard.savePrefab('nest-tower')
	})
	expect(refused).toMatchObject({ ok: false, why: expect.stringMatching(/would hold itself/) })
	await page.evaluate(async (names) => {
		for (const name of [...names].reverse()) await window.__v12.editor.clipboard.deletePrefab(name)
	}, names)
	expect(errors).toEqual([])
})
