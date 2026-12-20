/**
 * Hot reload (64): melee's data.json saved while the editor is open and a game is played over it, in the dev server:
 * both take the new version as it is, without a new page
 */
import { readFile, writeFile } from 'node:fs/promises'
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

/** The editor and the game played over it, as this test asks them */
type Anything = any
declare const window: Window & { stillThePage?: boolean }

const DATA = new URL('../src/games/melee/data.json', import.meta.url)

test('a game’s data saved while it runs is taken by the editor and the game played here, with no new page', async ({ page }) => {
	// (Play here's game starts in software WebGPU: its shaders made, half a minute and more on CI)
	test.setTimeout(300_000)
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	const before = await readFile(DATA, 'utf8')
	try {
		await openEditor(page)
		await page.evaluate(() => {
			window.stillThePage = true
			const { editor } = window.__v12
			editor.playRevealed = true
			editor.edit((map: Anything) => {
				map.objects.place('townhall', editor.map.players[0].id, { x: 40, z: 40 })
				map.objects.place('footman', editor.map.players[0].id, { x: 46, z: 40 })
			})
		})
		await page.locator('[data-play-here]').click()
		await expect.poll(() => page.evaluate(() => window.__v12.editor.playState), { timeout: 150_000 }).toBe('running')
		const health = () =>
			page.evaluate(() => {
				const footman = [...window.__v12.editor.played!.session.world.entities.values()].find((entity: Anything) => entity.def.id === 'footman')
				return { editor: window.__v12.editor.registry.unit('footman').stats.health, game: footman?.maxHealth }
			})
		expect(await health()).toEqual({ editor: 480, game: 480 })

		await writeFile(DATA, `${JSON.stringify({ units: { footman: { stats: { health: 999 } } } }, null, '\t')}\n`)
		await expect.poll(health, { timeout: 20_000 }).toEqual({ editor: 999, game: 999 })
		// the same page: nothing was loaded again
		expect(await page.evaluate(() => window.stillThePage)).toBe(true)
		expect(await page.evaluate(() => window.__v12.editor.playState)).toBe('running')
	} finally {
		await writeFile(DATA, before)
	}
	// and back, as the file was
	await expect.poll(() => page.evaluate(() => window.__v12.editor.registry.unit('footman').stats.health), { timeout: 20_000 }).toBe(480)
	expect(errors).toEqual([])
})

test('a game in a worker takes its data saved while it runs: the worker loads the game again, the screen with it', async ({ page }) => {
	// (its first frames in software WebGPU are its shaders made: half a minute and more on CI)
	test.setTimeout(240_000)
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	const before = await readFile(DATA, 'utf8')
	try {
		await page.goto('/launch.html?worker')
		await page.waitForFunction(() => (window as Anything).launched !== undefined)
		await page.evaluate(async () => {
			window.stillThePage = true
			;(window as Anything).played = await (window as Anything).launched.ready
		})
		// one of the player's buildings, as the worker's world has it (its health comes with what the screen is told)
		const building = await page.waitForFunction(
			() => {
				const game = (window as Anything).played
				const found = [...game.state.entities.values()].find((entity: Anything) => entity.maxHealth && entity.def.kind === 'building')
				return found && { id: found.id, type: found.def.id, maxHealth: found.maxHealth }
			},
			undefined,
			{ timeout: 30_000 }
		)
		const { id, type, maxHealth } = (await building.jsonValue()) as { id: number; type: string; maxHealth: number }
		const health = maxHealth + 777
		await writeFile(DATA, `${JSON.stringify({ units: { [type]: { stats: { health } } } }, null, '\t')}\n`)
		await expect
			.poll(
				() =>
					page.evaluate(
						({ id, type }) => {
							const game = (window as Anything).played
							return { world: game.state.entities.get(id)?.maxHealth, screen: game.session.registry.unit(type).stats.health }
						},
						{ id, type }
					),
				{ timeout: 20_000 }
			)
			.toEqual({ world: health, screen: health })
		expect(await page.evaluate(() => window.stillThePage)).toBe(true)
	} finally {
		await writeFile(DATA, before)
	}
	expect(errors).toEqual([])
})
