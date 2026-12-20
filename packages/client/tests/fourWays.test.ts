/**
 * Four ways for every piece of the interface (S45): declared, in code, a component in its place, an element of the
 * game's own. Here: everything the HUD draws is a part with a name, so that it can be hidden and replaced, and the
 * guide's table says so of each
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { HUD_WIDGETS, HUD_PLACE_NAMES } from '#client/client/view'
import { clientWidgets } from '#client/ui/hud/widgets.tsx'

describe('the parts of the HUD', () => {
	const read = (path: string) => readFileSync(join(import.meta.dirname, '..', path), 'utf8')
	const ids = clientWidgets().map((part) => part.id)

	it('are each one of the client’s list, once, under its name', () => {
		expect([...ids].sort()).toEqual([...HUD_WIDGETS].sort())
	})

	it('are all there is: the HUD draws its places, and what is at each is a part', () => {
		// what `Hud` and `Play` draw is the places (and the frames that lay them out), never one of the HUD's own components
		const hud = read('src/ui/hud/Hud.tsx')
		const body = hud.slice(hud.indexOf('export function Hud('))
		const drawn = [...body.matchAll(/<([A-Z]\w+)\b/g)].map((match) => match[1]).filter((name) => !name.endsWith('Props'))
		// (and the words of the player's language and the sounds of its menus, which it gives its parts)
		expect([...new Set(drawn)].sort()).toEqual(['Column', 'HudWidgets', 'Key', 'Play', 'Show', 'UiSoundContext', 'WidgetsAt', 'WordsContext'])
		// and the top bar draws its three places alone: as a bar, or as the cluster where the console is centred
		const bar = read('src/ui/hud/widgets.tsx')
		const barBody = bar.slice(bar.indexOf('export function TopBar('))
		expect([...new Set([...barBody.matchAll(/<([A-Z]\w+)\b/g)].map((match) => match[1]))].sort()).toEqual(['Show', 'WidgetsAt'])
	})

	it('are each named in the guide, with the places they go in', () => {
		const guide = readFileSync(join(import.meta.dirname, '../../../docs/ui/hud.md'), 'utf8')
		for (const part of HUD_WIDGETS) expect(guide, `docs/ui/hud.md does not name the part "${part}"`).toContain(`\`${part}\``)
		for (const place of HUD_PLACE_NAMES) expect(guide, `docs/ui/hud.md does not name the place "${place}"`).toContain(`\`${place}\``)
	})
})
