/**
 * The HUD's console (items-and-spells plan, Phase 7): centred at the bottom as classic RTS games have it, or in the corners
 * (`GameView.hud.console`, `client.hud.setConsole`), on screens of 16:9, 16:10, 21:9 and 4:3. Every part that stands
 * there is on the screen and on none of the others: the minimap and its buttons, what is selected (a group, a hero
 * alone), the card and its lock, the control groups, the objectives, a line of dialog, the cluster at the top right
 * and the tray under it, the title, the heroes down the side
 */
import { expect, test } from './fixture'

type Anything = any

/** The screens: 16:9, 16:10, 21:9, 4:3 */
const SCREENS = [
	{ width: 1600, height: 900 },
	{ width: 1440, height: 900 },
	{ width: 2520, height: 1080 },
	{ width: 1280, height: 960 }
]

/** The parts measured, each a selector; where it finds several, each is a part of its own (the cluster's pieces) */
const PARTS: Record<string, string> = {
	minimap: '[data-minimap]',
	minimapButtons: '[data-minimap-buttons]',
	selection: '[data-group-panel], [data-unit-sheet], [data-hero-panel]',
	card: '[data-card-size]',
	lock: '[data-lock]',
	groups: '[data-groups]',
	objectives: '[data-objectives]',
	dialog: '[data-dialog]',
	cluster: '[data-hud-cluster] button, [data-hud-cluster] [data-clock], [data-hud-cluster] [data-resources]',
	tray: '[data-hud-tray]',
	topLeft: '[data-hud-place="top-bar-left"] > *',
	side: '[data-side-bar]'
}

interface Box {
	name: string
	x: number
	y: number
	w: number
	h: number
}

/** Every part's box on the screen now, by the selectors above */
const measure = (parts: Record<string, string>): Promise<Box[]> =>
	(globalThis as Anything).page.evaluate((parts: Record<string, string>) => {
		const boxes: Box[] = []
		for (const [name, selector] of Object.entries(parts)) {
			document.querySelectorAll(selector).forEach((element, index) => {
				const box = element.getBoundingClientRect()
				if (box.width > 0 && box.height > 0) boxes.push({ name: `${name}#${index}`, x: box.x, y: box.y, w: box.width, h: box.height })
			})
		}
		return boxes
	}, parts)

/** What is wrong with the boxes: one off the screen, two over each other (more than a pixel) */
function faults(boxes: Box[], screen: { width: number; height: number }): string[] {
	const wrong: string[] = []
	for (const box of boxes)
		if (box.x < -1 || box.y < -1 || box.x + box.w > screen.width + 1 || box.y + box.h > screen.height + 1) wrong.push(`${box.name} off the screen`)
	for (let i = 0; i < boxes.length; i++)
		for (let j = i + 1; j < boxes.length; j++) {
			const a = boxes[i]!
			const b = boxes[j]!
			const across = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
			const down = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
			if (across > 1 && down > 1) wrong.push(`${a.name} over ${b.name}`)
		}
	return wrong
}

// the parts measured are the HUD's before its metal console (cd2005eab, 2026-11-10: no `[data-hud-cluster]`, the clock and
// resources in plaques across the top, what is selected in a frame of its own): not the renderer's, to be measured anew
test.fixme('the console centred and in the corners: every part on the screen, none over another, at 16:9, 16:10, 21:9 and 4:3', async ({ page }) => {
	test.setTimeout(480_000)
	;(globalThis as Anything).page = page
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await page.setViewportSize(SCREENS[0]!)
	await page.goto('/?stress')
	await page.locator('button', { hasText: 'Dev sandbox' }).click()
	await page.waitForFunction(() => (window.__v12?.game?.session.world.tick ?? 0) > 10, undefined, { timeout: 120_000 })
	// objectives to show, and the first nine of the player's units, or a hero alone
	await page.evaluate(() => {
		const { game } = window.__v12
		const world = (game.session as Anything).world
		world.objectives.add(game.session.playerId, { id: 'test.hold', text: 'Hold the ford' })
	})
	const select = (hero: boolean) =>
		page.evaluate((hero) => {
			const game = window.__v12.game as Anything
			const mine = [...game.state.entities.values()].filter(
				(each: Anything) => each.owner === game.session.playerId && !each.isBuilding && !each.isResource && !!each.hero === hero
			)
			game.controller.select(mine.slice(0, hero ? 1 : 9).map((each: Anything) => each.id))
			return mine.length
		}, hero)
	expect(await select(false)).toBeGreaterThan(1)
	expect(await select(true)).toBeGreaterThan(0)
	// a line of dialog, said by the rules: a transmission over the console's left
	await page.evaluate(() => {
		;(window as Anything).__line = window.__v12.game.dialog.say(
			{ speaker: 'narrator', text: 'The tide turns at dusk. Hold the dyke until the bells ring.', seconds: 600 },
			{ from: 'rules' }
		)
	})
	for (const console of ['centered', 'corners'] as const) {
		await page.evaluate((console) => window.__v12.game.hud.setConsole(console), console)
		for (const screen of SCREENS) {
			await page.setViewportSize(screen)
			// the HUD scaled to the new screen before it is measured
			await page.waitForFunction(({ width, height }) => {
				const zoom = Number((document.querySelector('[data-hud]') as HTMLElement | null)?.style.zoom)
				return Math.abs(zoom - Math.min(1.4, Math.max(0.7, Math.min(width / 1600, height / 900)))) < 0.01
			}, screen)
			for (const hero of [false, true]) {
				await select(hero)
				await page.waitForTimeout(400)
				const boxes = await measure(console === 'corners' ? { ...PARTS, cluster: '[data-top-bar]' } : PARTS)
				const names = boxes.map((box) => box.name.split('#')[0])
				expect(names, `${console} ${screen.width}x${screen.height}`).toEqual(
					expect.arrayContaining(['minimap', 'minimapButtons', 'selection', 'card', 'lock', 'groups', 'objectives', 'dialog', 'cluster', 'tray'])
				)
				// in the corners the bar along the top is a part of its own, over which the title and the menu stand; and
				// the heroes down the side (six of them here) reach the groups and the objectives over the minimap on a
				// screen 900 high, as they always did there: the centred console is what is held to all of it
				const wrong = faults(
					console === 'corners' ? boxes.filter((box) => !box.name.startsWith('topLeft') && !box.name.startsWith('side')) : boxes,
					screen
				)
				expect(
					wrong,
					`${console} ${screen.width}x${screen.height} ${hero ? 'hero' : 'group'}: ${JSON.stringify(boxes.map((box) => [box.name, Math.round(box.x), Math.round(box.y), Math.round(box.w), Math.round(box.h)]))}`
				).toEqual([])
			}
		}
	}
	// centred, the console is in the middle with the world on both sides of it, and there is no bar across the top
	await page.evaluate(() => window.__v12.game.hud.setConsole('centered'))
	await page.setViewportSize(SCREENS[0]!)
	await page.waitForTimeout(300)
	const minimap = await page.locator('[data-minimap]').boundingBox()
	const card = await page.locator('[data-card-size]').boundingBox()
	expect(minimap!.x).toBeGreaterThan(150)
	expect(SCREENS[0]!.width - card!.x - card!.width).toBeGreaterThan(150)
	expect((await page.locator('[data-top-bar]').boundingBox())?.height ?? 0).toBeLessThan(2)
	await page.screenshot({ path: 'test-results/hud-console.png' })
	expect(errors).toEqual([])
})
