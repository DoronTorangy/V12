/**
 * The editor's themes are in its stylesheet (`src/ui/editor.css`) as `@v12-engine/client`'s code says them: Dark over
 * the engine's, and Light, Classic and Orange over Dark. And the editor's stylesheet is the client's whole, with the
 * editor's own rules and the dock's after it
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { editorClassicTheme, editorLightTheme, editorOrangeTheme, editorTheme, type Tokens, classicTheme } from '@v12-engine/client'

describe("the editor's stylesheet", () => {
	it("has the editor's themes as in code: Dark over the engine's, Light, Classic and Orange over Dark", () => {
		const css = readFileSync('src/ui/editor.css', 'utf8')
		const block = (selector: string) => {
			const at = css.indexOf(`${selector} {`)
			expect(at, selector).toBeGreaterThan(-1)
			const body = css.slice(at, css.indexOf('}', at))
			return Object.fromEntries([...body.matchAll(/--vg-([a-z-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value.trim()]))
		}
		const differs = (theme: Readonly<Tokens>, over: Readonly<Tokens>) =>
			Object.fromEntries(Object.entries(theme).filter(([name, value]) => name !== 'motion' && over[name as keyof Tokens] !== value))
		expect(block("[data-theme='editor']")).toEqual(differs(editorTheme, classicTheme))
		expect(block("[data-theme='editor'][data-editor-theme='light']")).toEqual(differs(editorLightTheme, editorTheme))
		expect(block("[data-theme='editor'][data-editor-theme='classic']")).toEqual(differs(editorClassicTheme, editorTheme))
		expect(block("[data-theme='editor'][data-editor-theme='orange']")).toEqual(differs(editorOrangeTheme, editorTheme))
	})

	it("is the client's whole, then the editor's rules and the dock's, and looks for classes in the editor's code", () => {
		const sheet = readFileSync('src/ui/styles.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
		const imports = [...sheet.matchAll(/@import '([^']+)'/g)].map(([, path]) => path)
		expect(imports).toEqual(['@v12-engine/client/tailwind.css', './editor.css', './dockview.css'])
		expect(sheet).toContain('@source "..";')
	})
})
