/**
 * The theme's typefaces come with the client (S59): a stylesheet a page imports (`@v12-engine/client/fonts.css`) and the
 * files it names, where a page asked a font service for them, and a game with no network had none
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { classicTheme } from '#client/client/theme'

const FONTS = 'src/ui/fonts'
const sheet = readFileSync(join(FONTS, 'fonts.css'), 'utf8')
const faces = [...sheet.matchAll(/@font-face \{([^}]+)\}/g)].map(([, face]) => ({
	family: /font-family: '([^']+)'/.exec(face)![1],
	weight: Number(/font-weight: (\d+)/.exec(face)![1]),
	file: /url\(\.\/([^)]+)\)/.exec(face)![1],
	range: /unicode-range:\s*([^;]+);/.exec(face)?.[1]
}))

/** Every file under a folder that might name an address: source, pages, stylesheets */
const files = (folder: string): string[] =>
	readdirSync(folder, { withFileTypes: true }).flatMap((entry) =>
		entry.name === 'node_modules' || entry.name.startsWith('dist') || entry.name === 'target'
			? []
			: entry.isDirectory()
				? files(join(folder, entry.name))
				: /\.(tsx?|css|html|mjs)$/.test(entry.name)
					? [join(folder, entry.name)]
					: []
	)

describe("the theme's typefaces", () => {
	it('are the ones the theme names, in the weights the interface uses, each with its file', () => {
		const has = (family: string, weight: number) => faces.some((face) => face.family === family && face.weight === weight)
		for (const weight of [500, 700]) expect(has('Alegreya', weight), `Alegreya ${weight}`).toBe(true)
		for (const weight of [400, 500, 700]) expect(has('Alegreya Sans', weight), `Alegreya Sans ${weight}`).toBe(true)
		for (const weight of [400, 500, 600, 700]) expect(has('Barlow Semi Condensed', weight), `Barlow Semi Condensed ${weight}`).toBe(true)
		for (const weight of [600, 700]) expect(has('Cinzel', weight), `Cinzel ${weight}`).toBe(true)
		// the theme's first choice of each is one of them
		for (const token of ['typeface-display', 'typeface-text'] as const) {
			const first = /^'([^']+)'/.exec(classicTheme[token])![1]
			expect(
				faces.some((face) => face.family === first),
				first
			).toBe(true)
		}
		expect(faces.length).toBeGreaterThan(0)
		for (const face of faces) {
			expect(existsSync(join(FONTS, face.file)), face.file).toBe(true)
			// each a part of the alphabet, so that a browser takes only what the page's words need
			expect(face.range, face.file).toBeTruthy()
		}
		// and no file is left that the stylesheet does not name
		expect(readdirSync(join(FONTS, 'files')).sort()).toEqual(faces.map((face) => face.file.replace('files/', '')).sort())
	})

	it('come with their licence, which asks to go where they go', () => {
		const licence = readFileSync(join(FONTS, 'OFL.txt'), 'utf8')
		expect(licence).toMatch(/SIL OPEN FONT LICENSE Version 1\.1/)
		expect(licence).toMatch(/The Alegreya Project Authors/)
		expect(licence).toMatch(/The Alegreya Sans Project Authors/)
		expect(licence).toMatch(/The Barlow Project Authors/)
		expect(licence).toMatch(/The Cinzel Project Authors/)
	})

	// a walk of the whole repository: under a second alone, but longer than vitest's five while every workspace's tests run at once
	it('are asked of nobody else: no page or stylesheet of the repository names a font service', { timeout: 30_000 }, () => {
		const root = join(import.meta.dirname, '../../..')
		const asking = ['packages', 'apps', 'scripts']
			.flatMap((folder) => files(join(root, folder)))
			.filter((file) => !file.endsWith('fonts.test.ts'))
			.filter((file) => /fonts\.(googleapis|gstatic)\.com|use\.typekit\.net|fonts\.bunny\.net/.test(readFileSync(file, 'utf8')))
		expect(asking).toEqual([])
	})
})
