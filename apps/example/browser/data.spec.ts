/**
 * The game's data in the editor (S61): the Data panel lists the definitions the game lets be changed, shows their
 * fields by kind, marks a change until it is kept, keeps it in the game's data.json (answered here, so nothing is
 * written), and a game played here starts with it. Opened from a unit selected on the map too
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'
import { openEditor, rail } from './editorPage'

/** The editor's data, which the page's handle does not name */
type DataOfEditor = { data: { show(kind: string, id: string): void; remove(kind: string, id: string): void; showing(): unknown } }

const health = (page: Page) => page.evaluate(() => window.__v12.editor.registry.unit('footman').stats.health)

test('a unit’s numbers changed in the Data panel, marked until kept, kept in data.json, and played with', async ({ page }) => {
	// (Play here's game starts in software WebGPU: its shaders made, half a minute and more on CI)
	test.setTimeout(300_000)
	const kept: { url: string; body: string }[] = []
	await page.route('**/__editor/data?**', async (route) => {
		if (route.request().method() !== 'PUT') return route.fallback()
		kept.push({ url: route.request().url(), body: route.request().postData() ?? '' })
		await route.fulfill({ json: { file: 'src/games/melee/data.json', values: JSON.parse(route.request().postData() ?? '{}') } })
	})
	await openEditor(page)
	await rail(page, 'data').click()
	const panel = page.locator('[data-data-panel]')
	await expect(panel).toBeVisible()
	await panel.locator('[data-data-find]').fill('footman')
	await panel.locator('[data-data-def="footman"]').click()
	const field = panel.locator('[data-data-field="stats.health"]')
	await expect(field.locator('input')).toHaveValue('480')
	// the code's names in words (EDF12)
	await expect(panel.locator('[data-data-field="stats.attackDamage"]')).toContainText('Attack damage')
	await expect(panel.locator('[data-data-field="stats.attackDamage"]')).not.toContainText('attackDamage')
	await expect(panel.locator('[data-data-field="buildTime"]')).toContainText('Build time')
	if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/after-20-data-names-in-words.png` })
	await field.locator('input').fill('500')
	await field.locator('input').press('Enter')
	await expect.poll(() => health(page)).toBe(500)
	await expect(field).toHaveAttribute('data-changed', '')
	await expect(panel.locator('[data-data-keep]')).toHaveText('Keep 1')

	await panel.locator('[data-data-keep]').click()
	await expect.poll(() => kept.length).toBe(1)
	expect(kept[0].url).toContain('kind=units&id=footman')
	expect(JSON.parse(kept[0].body)).toEqual({ stats: { health: 500 } })
	await expect(field).not.toHaveAttribute('data-changed', '')
	await expect(panel.locator('[data-data-keep]')).toBeDisabled()

	// a unit on the map: its type's data, from the Inspector
	await page.evaluate(() => {
		const editor = window.__v12.editor
		editor.playRevealed = true
		editor.edit((map) => {
			map.objects.place('townhall', editor.map.players[0].id, { x: 40, z: 40 })
			map.objects.place('footman', editor.map.players[0].id, { x: 46, z: 40 })
		})
		editor.selection.replace({ objects: [editor.map.objects[1].id] })
	})
	// (the Inspector opens by itself as something is selected: opened, not toggled)
	await page.evaluate(() => (window.__v12?.editor as unknown as { dock: { open(id: string): void } }).dock.open('inspector'))
	await page.locator('[data-inspector-data]').click()
	await expect(panel.locator('[data-data-field="stats.health"] input')).toHaveValue('500')

	// a game played here is made of the data as changed
	await page.locator('[data-play-here]').click()
	await expect.poll(() => page.evaluate(() => window.__v12.editor.playState), { timeout: 150_000 }).toBe('running')
	expect(await page.evaluate(() => window.__v12.editor.played!.session.world.registry.unit('footman').stats.health)).toBe(500)
	await page.keyboard.press('Control+KeyP')
	await expect.poll(() => page.evaluate(() => window.__v12.editor.playState)).toBe('stopped')
})

test('a unit copied as new in the Data panel, given an ability and a place in what trains, kept, put down and played with', async ({ page }) => {
	// (Play here's game starts in software WebGPU: its shaders made, half a minute and more on CI)
	test.setTimeout(300_000)
	const kept: { url: string; body: unknown }[] = []
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await page.route('**/__editor/data?**', async (route) => {
		if (route.request().method() !== 'PUT') return route.fallback()
		const body = JSON.parse(route.request().postData() ?? '{}')
		kept.push({ url: route.request().url(), body })
		await route.fulfill({ json: { file: 'src/games/melee/data.json', values: body } })
	})
	await openEditor(page)
	await rail(page, 'data').click()
	const panel = page.locator('[data-data-panel]')
	await panel.locator('[data-data-find]').fill('footman')
	await panel.locator('[data-data-def="footman"]').click()

	// copied as a Champion
	await panel.locator('[data-data-copy]').click()
	const form = panel.locator('[data-data-copy-form]')
	await form.getByLabel('The id of the copy').fill('champion')
	await form.getByLabel('The name of the copy').fill('Champion')
	await form.locator('[data-data-copy-make]').click()
	await expect(panel.locator('[data-data-copy-of="footman"]')).toBeVisible()
	const unit = (id: string) =>
		page.evaluate((id) => (window.__v12?.editor as unknown as { registry: { unit(id: string): unknown } }).registry.unit(id), id)
	expect(await unit('champion')).toMatchObject({ name: 'Champion', basedOn: 'footman', abilities: ['defend'] })

	// given an aura, the footman's ability taken out
	const abilities = panel.locator('[data-data-list-field="abilities"]')
	await abilities.getByRole('combobox', { name: 'Add to abilities' }).click()
	await page.getByRole('option', { name: 'Dawnlight Aura (dawnlightAura)' }).click()
	await abilities.getByRole('button', { name: 'Take defend out' }).click()
	await expect.poll(async () => ((await unit('champion')) as { abilities: string[] }).abilities).toEqual(['dawnlightAura'])

	// trained in the barracks
	await panel.locator('[data-data-find]').fill('barracks')
	await panel.locator('[data-data-def="barracks"]').click()
	await panel.locator('[data-data-list-field="trains"]').getByRole('combobox', { name: 'Add to trains' }).click()
	await page.getByRole('option', { name: 'Champion (champion)' }).click()
	await expect.poll(async () => ((await unit('barracks')) as { trains: string[] }).trains.at(-1)).toBe('champion')

	await panel.locator('[data-data-keep]').click()
	await expect.poll(() => kept.length).toBe(2)
	const keptOf = (id: string) => kept.find((each) => each.url.includes(`id=${id}`))?.body
	expect(keptOf('champion')).toEqual({ copyOf: 'footman', name: 'Champion', abilities: ['dawnlightAura'] })
	expect(keptOf('barracks')).toEqual({ trains: ['footman', 'rifleman', 'priest', 'sorceress', 'catapult', 'champion'] })

	// put down, drawn as a footman; and in a game played here
	const looks = () =>
		page.evaluate(() => {
			const editor = window.__v12?.editor as unknown as { options: { view: { units: { looks: Record<string, unknown> } } } }
			return editor.options.view.units.looks.champion === editor.options.view.units.looks.footman
		})
	expect(await looks()).toBe(true)
	await page.evaluate(() => {
		const editor = window.__v12.editor
		editor.playRevealed = true
		editor.edit((map) => {
			map.objects.place('townhall', editor.map.players[0].id, { x: 40, z: 40 })
			map.objects.place('champion', editor.map.players[0].id, { x: 46, z: 40 })
		})
	})
	await page.locator('[data-play-here]').click()
	await expect.poll(() => page.evaluate(() => window.__v12.editor.playState), { timeout: 150_000 }).toBe('running')
	expect(
		await page.evaluate(() => {
			const played = (
				window.__v12?.editor as unknown as {
					played: { session: { world: { entities: Map<number, { def: { id: string; basedOn?: string } }> } } }
				}
			).played
			return [...played.session.world.entities.values()].find((entity) => entity.def.id === 'champion')?.def.basedOn
		})
	).toBe('footman')
	await page.keyboard.press('Control+KeyP')
	await expect.poll(() => page.evaluate(() => window.__v12.editor.playState)).toBe('stopped')
	expect(errors).toEqual([])
})

test('the tech tree, drawn by tier from the Data panel: a click shows a thing’s definition (OH13)', async ({ page }) => {
	await openEditor(page)
	await rail(page, 'data').click()
	const panel = page.locator('[data-data-panel]')
	await panel.locator('[data-tech-open]').click()
	const tree = page.locator('[data-tech-tree]')
	await expect(tree).toBeVisible()
	await expect(tree.locator('[data-tech-node="townhall"]')).toBeVisible()
	await expect(tree.locator('[data-tech-edge="townhall>peasant"]')).toHaveCount(1)
	// the hall stands left of the peasant it trains
	const hall = await tree.locator('[data-tech-node="townhall"]').boundingBox()
	const peasant = await tree.locator('[data-tech-node="peasant"]').boundingBox()
	expect(hall!.x).toBeLessThan(peasant!.x)
	await tree.locator('[data-tech-node="peasant"]').click()
	await expect(tree).toBeHidden()
	await expect(panel.locator('[data-data-def="peasant"]')).toBeVisible()
})

test('the tech tree one can read: zoomed, fitted, a hovered thing lights its lines, fewer lines cross than in name order (EDF11)', async ({
	page
}) => {
	await openEditor(page)
	await rail(page, 'data').click()
	await page.locator('[data-data-panel] [data-tech-open]').click()
	const tree = page.locator('[data-tech-tree]')
	const zoom = page.locator('[data-tech-zoom]')
	await expect(tree).toBeVisible()
	// it opens as large as it reads, all its width in the frame, its height scrolling (never cut with no way to reach it)
	const inFrame = async () => {
		const frame = (await tree.boundingBox())!
		const drawing = (await tree.locator('svg').boundingBox())!
		return drawing.x + drawing.width <= frame.x + frame.width + 1 && drawing.y + drawing.height <= frame.y + frame.height + 1
	}
	await expect.poll(() => tree.evaluate((frame) => frame.scrollWidth <= frame.clientWidth + 1)).toBe(true)
	expect(await tree.evaluate((frame) => frame.scrollHeight > frame.clientHeight)).toBe(true)
	const fitted = await zoom.innerText()
	await page.screenshot({ path: '../../docs/screenshots/edf11/after-fitted.png' })
	// zoomed in it grows and scrolls; Fit brings it back
	await page.locator('[data-tech-zoom-in]').click()
	await page.locator('[data-tech-zoom-in]').click()
	await expect(zoom).not.toHaveText(fitted)
	const grown = await tree.evaluate((frame) => frame.scrollHeight > frame.clientHeight || frame.scrollWidth > frame.clientWidth)
	expect(grown).toBe(true)
	await page.screenshot({ path: '../../docs/screenshots/edf11/after-zoomed.png' })
	const zoomed = await zoom.innerText()
	await tree.hover()
	await page.mouse.wheel(0, 400)
	await expect(zoom).not.toHaveText(zoomed)
	// a hovered thing lights its lines and dims the rest
	const hall = tree.locator('[data-tech-node="townhall"]')
	await hall.hover()
	const lines = await tree
		.locator('[data-tech-edge]')
		.evaluateAll((all) => all.map((line) => ({ id: line.getAttribute('data-tech-edge')!, opacity: Number(line.getAttribute('opacity')) })))
	for (const line of lines) {
		const touches = line.id.split('>').includes('townhall')
		expect(line.opacity === 1).toBe(touches)
	}
	await page.screenshot({ path: '../../docs/screenshots/edf11/after-hover.png' })
	await page.locator('[data-tech-fit]').click()
	await expect.poll(inFrame).toBe(true)
	await page.screenshot({ path: '../../docs/screenshots/edf11/after-whole.png' })
	await tree.evaluate((frame) => frame.scrollTo(0, 0))
	// the lines that say what needs what are switched off, and nothing of what makes what with them
	const dashed = await tree.locator('[data-tech-edge][stroke-dasharray]').count()
	const all = await tree.locator('[data-tech-edge]').count()
	await page.locator('[data-tech-needs]').click()
	await expect(tree.locator('[data-tech-edge]')).toHaveCount(all - dashed)
	// the crossings between neighbouring columns, counted on the drawing, against the order of kind and name
	const crossings = await tree.evaluate((frame) => {
		const places = new Map<string, { x: number; y: number; kind: string; name: string }>()
		for (const node of frame.querySelectorAll('[data-tech-node]')) {
			const [, x, y] = /translate\(([\d.]+) ([\d.]+)\)/.exec(node.getAttribute('transform')!)!
			places.set(node.getAttribute('data-tech-node')!, {
				x: +x!,
				y: +y!,
				kind: node.getAttribute('data-tech-kind')!,
				name: node.getAttribute('aria-label')!
			})
		}
		const byColumn = new Map<number, string[]>()
		for (const [id, place] of places) byColumn.set(place.x, [...(byColumn.get(place.x) ?? []), id])
		const naive = new Map<string, number>()
		for (const ids of byColumn.values())
			ids
				.sort((a, b) => places.get(a)!.kind.localeCompare(places.get(b)!.kind) || places.get(a)!.name.localeCompare(places.get(b)!.name))
				.forEach((id, row) => naive.set(id, row))
		const edges = [...frame.querySelectorAll('[data-tech-edge]')].map((line) => line.getAttribute('data-tech-edge')!.split('>') as [string, string])
		const next = edges.filter(([from, to]) => places.get(to)!.x - places.get(from)!.x === 188)
		const count = (row: (id: string) => number) => {
			let total = 0
			for (let i = 0; i < next.length; i++)
				for (let j = i + 1; j < next.length; j++) {
					const [a, b] = [next[i]!, next[j]!]
					if (places.get(a[0])!.x !== places.get(b[0])!.x) continue
					if ((row(a[0]) - row(b[0])) * (row(a[1]) - row(b[1])) < 0) total++
				}
			return total
		}
		return { naive: count((id) => naive.get(id)!), laid: count((id) => places.get(id)!.y), nodes: places.size, edges: edges.length }
	})
	console.log(
		`EDF11 crossings between neighbouring columns: ${crossings.naive} in kind and name order, ${crossings.laid} laid out (${crossings.nodes} things, ${crossings.edges} lines)`
	)
	expect(crossings.laid).toBeLessThan(crossings.naive)
	// the node does what it did: a click shows its definition
	await tree.locator('[data-tech-node="peasant"]').click()
	await expect(tree).toBeHidden()
})

test('an ability’s effects as rows in the Data panel: one added by type, one taken out, kept as the list (campaign plan RC2)', async ({ page }) => {
	const kept: { url: string; body: unknown }[] = []
	await page.route('**/__editor/data?**', async (route) => {
		if (route.request().method() !== 'PUT') return route.fallback()
		const body = JSON.parse(route.request().postData() || '{}')
		kept.push({ url: route.request().url(), body })
		await route.fulfill({ json: { file: 'src/games/melee/data.json', values: body } })
	})
	await openEditor(page)
	await rail(page, 'data').click()
	const panel = page.locator('[data-data-panel]')
	await page.evaluate(() => (window.__v12.editor as unknown as DataOfEditor).data.show('abilities', 'graveLash'))
	const effects = panel.locator('[data-data-rows="effects"]')
	await expect(effects.locator(':scope > [data-data-row]')).toHaveCount(2)
	await expect(effects.locator('[data-data-field="effects.1.buff"]')).toBeVisible()
	const effectsNow = () =>
		page.evaluate(() => window.__v12.editor.registry.ability('graveLash').effects!.map((effect: { type: string }) => effect.type))

	await effects.getByRole('combobox', { name: 'Add to effects' }).click()
	await page.getByRole('option', { name: 'heal', exact: true }).click()
	await expect.poll(effectsNow).toEqual(['damage', 'buff', 'heal'])
	await expect(effects.locator('[data-data-field="effects.2.amount"]')).toBeVisible()
	await effects.locator(':scope > [data-data-row="1"] [data-data-row-remove]').click()
	await expect.poll(effectsNow).toEqual(['damage', 'heal'])
	await expect(effects).toHaveAttribute('data-changed', '')

	await panel.locator('[data-data-keep]').click()
	await expect.poll(() => kept.length).toBe(1)
	expect(kept[0].url).toContain('kind=abilities&id=graveLash')
	expect((kept[0].body as { effects: { type: string }[] }).effects.map((effect) => effect.type)).toEqual(['damage', 'heal'])
})

test('a unit made new of nothing and one deleted in the Data panel, kept; what still names it is a problem gone to (campaign plan RC3)', async ({
	page
}) => {
	const kept: string[] = []
	await page.route('**/__editor/data?**', async (route) => {
		if (route.request().method() !== 'PUT') return route.fallback()
		kept.push(decodeURIComponent(route.request().url().split('?')[1]))
		await route.fulfill({ json: { file: 'src/games/melee/data.json', values: {} } })
	})
	await openEditor(page)
	await rail(page, 'data').click()
	const panel = page.locator('[data-data-panel]')
	await panel.locator('[data-data-find]').fill('footman')
	await panel.locator('[data-data-def="footman"]').click()

	// new, of nothing
	await panel.locator('[data-data-new]').click()
	const form = panel.locator('[data-data-new-form]')
	await form.getByLabel('The id of the new one').fill('recruit')
	await form.getByLabel('The name of the new one').fill('Recruit')
	await form.locator('[data-data-new-make]').click()
	const unit = (id: string) => page.evaluate((id) => window.__v12.editor.registry.units.find(id) ?? null, id)
	await expect.poll(() => unit('recruit')).toMatchObject({ name: 'Recruit', kind: 'unit', stats: { health: 100 } })
	await expect(panel.locator('[data-data-field="stats.health"] input')).toHaveValue('100')

	// deleted: out of what trains it
	await panel.locator('[data-data-find]').fill('rifleman')
	await panel.locator('[data-data-def="rifleman"]').click()
	await panel.locator('[data-data-delete]').click()
	await expect.poll(() => unit('rifleman')).toBeNull()
	await expect
		.poll(() => page.evaluate(() => window.__v12.editor.registry.unit('barracks').trains))
		.toEqual(['footman', 'priest', 'sorceress', 'catapult'])

	// a buff deleted that an ability names: a problem, a click on it shows where
	await page.evaluate(() => (window.__v12.editor as unknown as DataOfEditor).data.remove('buffs', 'graveChill'))
	const problem = panel.locator('[data-data-problem="abilities.graveLash.effects[1].buff"]')
	await expect(problem).toBeVisible()
	await problem.click()
	await expect(panel.locator('[data-data-rows="effects"]')).toBeVisible()
	expect(await page.evaluate(() => (window.__v12.editor as unknown as DataOfEditor).data.showing())).toEqual({ kind: 'abilities', id: 'graveLash' })

	await panel.locator('[data-data-keep]').click()
	await expect.poll(() => kept.length).toBeGreaterThanOrEqual(4)
	expect(kept).toEqual(
		expect.arrayContaining([
			expect.stringContaining('kind=units&id=recruit'),
			expect.stringContaining('kind=units&id=barracks'),
			expect.stringContaining('kind=units&id=rifleman&removed=1'),
			expect.stringContaining('kind=buffs&id=graveChill&removed=1')
		])
	)
})

test('a race’s AI in the Data panel: its build order, army and placement as the code has them, changed and kept in ai.races (campaign plan AR4)', async ({
	page
}) => {
	const kept: { url: string; body: string }[] = []
	await page.route('**/__editor/data?**', async (route) => {
		if (route.request().method() !== 'PUT') return route.fallback()
		kept.push({ url: route.request().url(), body: route.request().postData() ?? '' })
		await route.fulfill({ json: { file: 'src/games/melee/data.json', values: {} } })
	})
	await openEditor(page)
	await rail(page, 'data').click()
	const panel = page.locator('[data-data-panel]')
	await page.evaluate(() => (window.__v12.editor as unknown as DataOfEditor).data.show('races', 'undead'))
	const ai = panel.locator('[data-race-ai="undead"]')
	await expect(ai).toBeVisible()
	// the code's profile: the build order, the army, the buildings on blight
	await expect(ai.locator('[data-build-item]')).toHaveCount(6)
	await expect(ai.locator('[data-race-ai-share]')).toHaveCount(4)
	await expect(ai.locator('[data-race-ai-place="crypt"]')).toBeVisible()
	await ai.locator('[data-race-ai-share="ghoul"] input').fill('6')
	await ai.locator('[data-race-ai-share="ghoul"] input').press('Enter')
	// (Ark's lists pick what the pointer is over: over it first)
	await ai.getByRole('combobox', { name: 'Personality' }).click()
	const rusher = page.getByRole('option', { name: /^rusher/ }).first()
	await rusher.hover()
	await rusher.click()
	await expect(panel.locator('[data-data-keep]')).toHaveText('Keep 1')
	await ai.scrollIntoViewIfNeeded()
	await panel.screenshot({ path: 'test-results/race-ai.png' })

	await panel.locator('[data-data-keep]').click()
	await expect.poll(() => kept.length).toBe(1)
	expect(kept[0].url).toContain('section=ai&race=undead')
	const profile = JSON.parse(kept[0].body)
	expect(profile).toMatchObject({ personality: 'rusher', plans: { production: { composition: { ghoul: 6, cryptCrawler: 2 } } } })
	// what was not changed goes with it whole: the build order and the placements
	expect(profile.plans.order).toHaveLength(6)
	expect(profile.plans.build.placement.crypt).toBe('onLayer:blight')
	await expect(panel.locator('[data-data-keep]')).toHaveText('Keep')
})

test('a footman of this map alone: the Data panel kept in the map’s definitions, and played with them (campaign plan RC8)', async ({ page }) => {
	// (the game played starts in software WebGPU: its shaders made, half a minute and more on CI)
	test.setTimeout(300_000)
	const kept: string[] = []
	await page.route('**/__editor/data?**', async (route) => {
		if (route.request().method() === 'PUT') kept.push(route.request().url())
		return route.fallback()
	})
	await openEditor(page)
	await page.evaluate(() => {
		const { editor } = window.__v12
		const [one, two] = editor.map.players
		editor.edit((map: any) => {
			map.players.setStart(one.id, { x: 30, z: 30 })
			map.players.setStart(two.id, { x: 96, z: 96 })
			map.objects.place('footman', one.id, { x: 34, z: 30 })
		})
	})
	await rail(page, 'data').click()
	const panel = page.locator('[data-data-panel]')
	await panel.getByRole('combobox', { name: 'Keep in' }).click()
	const option = page.getByRole('option', { name: 'This map' })
	await option.hover()
	await option.click()
	await panel.locator('[data-data-find]').fill('footman')
	await panel.locator('[data-data-def="footman"]').click()
	const field = panel.locator('[data-data-field="stats.health"] input')
	await field.fill('777')
	await field.press('Enter')
	await panel.locator('[data-data-keep]').click()
	await expect
		.poll(() => page.evaluate(() => (window.__v12.editor.map as any).definitions))
		.toEqual({ units: { footman: { stats: { health: 777 } } } })
	expect(kept).toEqual([])
	await page.evaluate(() => window.__v12.editor.plays.play())
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 5, undefined, { timeout: 150_000 })
	const health = await page.evaluate(
		() => [...(window.__v12.game.session as any).world.entities.values()].find((entity: any) => entity.def.id === 'footman')?.maxHealth
	)
	expect(health).toBe(777)
})
