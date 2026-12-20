/**
 * The kit's stylesheet leaves the page alone (L17): it reset every element of the page (Tailwind's preflight), set the
 * body's font, scrolling and selection, and named its variables as shadcn/ui does, so a page a game was put in was
 * restyled by it. Its rules are for a game's element now (`[data-vg]`), and its variables are its own (`--vg-`)
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { classicTheme } from '#client/client/theme'

const kit = readFileSync('src/ui/tailwind.css', 'utf8')
const preflight = readFileSync('src/ui/preflight.css', 'utf8').replaceAll('\r\n', '\n')
/** The rules of a stylesheet, comments left out, as `selector {` */
const selectors = (css: string) => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{};]+)\{/g)].map(([, selector]) => selector.trim())

describe('the kit’s stylesheet', () => {
	it('takes Tailwind without its reset of the whole page, and resets a game’s element alone', () => {
		expect(kit).not.toMatch(/@import ['"]tailwindcss['"]/)
		expect(preflight).toContain(':where([data-vg]) {')
		// every rule of the reset is inside the one for a game's element
		const outer = preflight.replace(/\/\*[\s\S]*?\*\//g, '').trim()
		expect(outer.startsWith('@layer base {\n\t:where([data-vg]) {')).toBe(true)
	})

	it('says nothing of the page itself', () => {
		for (const selector of selectors(kit)) expect(selector, selector).not.toMatch(/(^|[\s,])(html|body|#root)\b/)
	})

	it('has variables of its own, by a name no other library has', () => {
		for (const name of Object.keys(classicTheme)) {
			expect(kit).toContain(`--vg-${name}:`)
			expect(kit).not.toMatch(new RegExp(`(?<![\\w-])--${name}:`))
		}
	})

	it("has nothing of the map editor: its rules and classes are the editor's stylesheet's (@v12-engine/editor/styles.css)", () => {
		expect(kit).not.toContain("[data-theme='editor']")
		expect(kit).not.toContain('data-editor-dock')
		expect(kit).not.toMatch(/@source ['"][^'"]*editor/)
	})

	it('brings its cursors with it, wherever the game is served from', () => {
		expect(kit).not.toMatch(/url\(['"]?\//)
		expect(kit).toContain("url('./cursors/arrow.svg')")
	})
})
