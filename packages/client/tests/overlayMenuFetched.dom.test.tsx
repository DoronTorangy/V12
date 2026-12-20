/**
 * The kit's menu is fetched as the first one opens (B25: 35 KB off every start page): `openMenu` still shows it, with
 * everything it had, and nothing under the overlays blinks while it comes. In this order: the first test is the first menu
 */
import { afterEach, describe, expect, it } from 'vitest'
import { Suspense } from 'solid-js'
import { createOverlays } from '#client/ui/kit/overlays'
import { OverlayRoot } from '#client/ui/kit/OverlayRoot.tsx'
import { render } from '#client/ui/kit/plain'

async function until<T>(found: () => T | null | undefined | false): Promise<T> {
	const end = Date.now() + 5000
	for (;;) {
		const value = found()
		if (value) return value
		if (Date.now() > end) throw new Error('waited too long')
		await new Promise((resolve) => setTimeout(resolve, 5))
	}
}

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

describe('the first menu of a page', () => {
	it('opens from code, as asked, and a Suspense over the overlays does not hide what is under it meanwhile', async () => {
		const game = document.body.appendChild(document.createElement('div'))
		const overlays = createOverlays()
		let hidden = 0
		const Page = () => (
			<Suspense
				fallback={
					<i
						ref={() => {
							hidden++
						}}
					/>
				}
			>
				<b data-under>under</b>
				<OverlayRoot overlays={overlays} mount={game} />
			</Suspense>
		)
		undo.push(render(game, Page, {}))
		expect(game.querySelector('[role="menu"]')).toBeNull()
		overlays.openMenu({ x: 40, y: 60 }, [{ label: 'Rename' }])
		expect(game.querySelector('[data-under]')).not.toBeNull()
		const menu = await until(() => game.querySelector<HTMLElement>('[role="menu"]'))
		const line = await until(() => menu.querySelector<HTMLElement>('[role="menuitem"]'))
		expect(line.textContent).toBe('Rename')
		expect(hidden).toBe(0)
		expect(game.querySelector('[data-under]')).not.toBeNull()
		overlays.closeMenu()
		await until(() => !game.querySelector('[role="menu"]'))
	})

	it('closed before its code comes, or after, stays closed', async () => {
		const game = document.body.appendChild(document.createElement('div'))
		const overlays = createOverlays()
		undo.push(render(game, OverlayRoot, { overlays, mount: game }))
		overlays.openMenu({ x: 1, y: 1 }, [{ label: 'Gone' }])
		overlays.closeMenu()
		await new Promise((resolve) => setTimeout(resolve, 50))
		expect(game.querySelector('[role="menu"]')).toBeNull()
	})
})
