/**
 * The look of the interface as CSS variables: the stylesheet and the code agree on the engine's, a theme is named,
 * given or worked out, and what is written onto the page is only what differs, taken off again at the end
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
	editorClassicTheme,
	editorLightTheme,
	editorOrangeTheme,
	editorTheme,
	registerTheme,
	resolveTheme,
	ThemeControl,
	themeNamed,
	themeNames,
	type Tokens,
	classicTheme
} from '#client/client/theme'
import { RaceLooks } from '#client/client/raceLooks'
import { withRaceWords, wordsFor } from '#client/client/messages'
import { createRegistry } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'

/** An element as far as a theme needs one: its style's variables and its data */
function element() {
	const vars = new Map<string, string>()
	return {
		vars,
		style: { setProperty: (name: string, value: string) => vars.set(name, value), removeProperty: (name: string) => vars.delete(name) },
		dataset: {} as Record<string, string>
	}
}

describe('theme', () => {
	it('is the same in the stylesheet as in code, every variable of it', () => {
		const css = readFileSync('src/ui/tailwind.css', 'utf8')
		const root = css.slice(css.indexOf(':root {'), css.indexOf('}', css.indexOf(':root {')))
		const declared = new Map([...root.matchAll(/--vg-([a-z-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value.trim()]))
		for (const [name, value] of Object.entries(classicTheme)) expect(declared.get(name), name).toBe(value)
		for (const name of declared.keys()) expect(name in classicTheme, name).toBe(true)
		// and Tailwind's colours are all of them
		for (const name of Object.keys(classicTheme).filter(
			(key) =>
				!['radius', 'typeface-display', 'typeface-text', 'typeface-mono', 'motion', 'texture', 'ornament'].includes(key) && !key.startsWith('key-')
		)) {
			expect(css, name).toContain(`--color-${name}: var(--vg-${name});`)
		}
	})

	it("names the editor's themes, which its stylesheet has too (@v12-engine/editor, editorThemes.test)", () => {
		expect(themeNamed('editor')).toBe(editorTheme)
		expect(themeNamed('editor-light')).toBe(editorLightTheme)
		expect(themeNamed('editor-classic')).toBe(editorClassicTheme)
		expect(themeNamed('editor-orange')).toBe(editorOrangeTheme)
	})

	it('is named, given over the default, or worked out from it', () => {
		expect(themeNames()).toEqual(expect.arrayContaining(['classic', 'moonlight', 'plain', 'editor']))
		expect(resolveTheme('plain').tokens.radius).toBe('6px')
		const given = resolveTheme({ accent: '#00ff00' })
		expect(given.name).toBeUndefined()
		expect(given.tokens.accent).toBe('#00ff00')
		expect(given.tokens.panel).toBe(classicTheme.panel)
		expect(resolveTheme((base) => ({ ring: base.danger })).tokens.ring).toBe(classicTheme.danger)
		expect(() => resolveTheme('nope')).toThrow(/classic/)

		registerTheme('orc', { accent: '#c0392b' })
		expect(themeNamed('orc').accent).toBe('#c0392b')
		expect(themeNamed('orc').panel).toBe(classicTheme.panel)
	})

	it('writes onto the page only what differs from the stylesheet, follows code, and takes it all off at the end', () => {
		const page = element()
		const theme = new ThemeControl('moonlight', page as unknown as HTMLElement)
		expect(theme.current).toBe('moonlight')
		expect(page.dataset.theme).toBe('moonlight')
		expect(page.vars.get('--vg-accent')).toBe(themeNamed('moonlight').accent)
		// the same as the engine's: not written
		expect(page.vars.has('--vg-gold')).toBe(false)

		const heard: Tokens[] = []
		theme.onChange((tokens) => heard.push({ ...tokens }))
		theme.set({ gold: '#ffffff' })
		expect(page.vars.get('--vg-gold')).toBe('#ffffff')
		expect(page.vars.get('--vg-accent')).toBe(themeNamed('moonlight').accent)
		expect(theme.current).toBeUndefined()
		expect(heard.at(-1)!.gold).toBe('#ffffff')

		theme.set('classic')
		expect(page.vars.size).toBe(0)
		theme.reset()
		expect(theme.current).toBe('moonlight')

		theme.dispose()
		expect(page.vars.size).toBe(0)
		expect(page.dataset.theme).toBeUndefined()
	})
})

describe('a race’s look (campaign plan RC5)', () => {
	it('puts on the theme of the race played, the game’s back for a race without one, and its music where the map has none', () => {
		registerTheme('test.restless', { accent: '#9ccf6a' })
		const page = element()
		const theme = new ThemeControl('classic', page as unknown as HTMLElement)
		const played: string[][] = []
		const looks = new RaceLooks(
			{ undead: { theme: 'test.restless', music: ['dirge.ogg'] }, orc: { music: ['drums.ogg'] } },
			{ theme, music: (tracks) => played.push(tracks), gameMusic: ['theme.ogg'] }
		)
		// a random race not settled yet: the game's look
		looks.follow(undefined)
		expect(theme.current).toBe('classic')
		looks.follow('undead')
		expect(theme.current).toBe('test.restless')
		expect(page.vars.get('--vg-accent')).toBe('#9ccf6a')
		// the same race again: nothing put on again
		looks.follow('undead')
		expect(played).toEqual([['dirge.ogg']])
		// a race without a theme: the game's back, its own music
		looks.follow('orc')
		expect(theme.current).toBe('classic')
		looks.follow('human')
		expect(played).toEqual([['dirge.ogg'], ['drums.ogg'], ['theme.ogg']])
		// a map with music of its own keeps it
		const mapped: string[][] = []
		new RaceLooks({ undead: { music: ['dirge.ogg'] } }, { theme, music: (tracks) => mapped.push(tracks), mapMusic: true }).follow('undead')
		expect(mapped).toEqual([])
		theme.dispose()
	})

	it('says a race’s own words to a player of it, the game’s to anyone else', () => {
		const registry = createRegistry(fixtureGame())
		const words = withRaceWords(
			{ supplyBlocked: 'Build more farms', night: 'Night' },
			{ undead: { messages: { supplyBlocked: 'Build more bone spires' } } }
		)
		expect(wordsFor({ key: 'supplyBlocked' }, registry, words, { race: 'undead' })).toBe('Build more bone spires')
		expect(wordsFor({ key: 'supplyBlocked' }, registry, words, { race: 'human' })).toBe('Build more farms')
		expect(wordsFor({ key: 'supplyBlocked' }, registry, words)).toBe('Build more farms')
		expect(wordsFor({ key: 'night' }, registry, words, { race: 'undead' })).toBe('Night')
		// a word the game has none of: the race's, else the engine's
		const engine = withRaceWords(undefined, { orc: { messages: { notEnough: 'Need more {resource}' } } })
		expect(wordsFor({ key: 'notEnough', params: { resource: 'gold' } }, registry, engine, { race: 'orc' })).toBe('Need more gold')
		expect(wordsFor({ key: 'notEnough', params: { resource: 'gold' } }, registry, engine)).toBe(
			wordsFor({ key: 'notEnough', params: { resource: 'gold' } }, registry)
		)
		// no race says anything: the game's words as they are
		const own = { night: 'Night' }
		expect(withRaceWords(own, { orc: {} })).toBe(own)
	})
})
