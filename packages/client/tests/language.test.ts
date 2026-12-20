/**
 * The player's language (campaign plan LO1): a key is said in the language chosen, then in the game's first, then as
 * the view, the engine and the client say it, then as it is; names are keys with the definition's name under them;
 * plurals by the language's rules; the setting that chooses one
 */
import { describe, expect, it } from 'vitest'
import { Registry } from '@v12-engine/engine'
import { formatWords } from '#client/client/formatWords'
import { HUD_WORDS } from '#client/client/hudWords'
import { languageName, matchLanguage, type MessagesFile, Words } from '#client/client/language'
import { CLIENT_WORDS } from '#client/client/messages'
import { settingDefs } from '#client/client/settings'

const registry = new Registry()
registry.units.define({ id: 'footman', name: 'Footman', kind: 'unit' } as never)
registry.units.define({ id: 'knight', name: 'Knight', kind: 'unit' } as never)

const he: MessagesFile = {
	dir: 'rtl',
	messages: {
		queueFull: 'התור מלא',
		'hud.idle': 'ממתין',
		'ui.menu.resume': 'המשך',
		trained: '{count, plural, one {אומן חייל אחד} two {אומנו שני חיילים} other {אומנו # חיילים}}',
		requires: 'נדרש: {units, unit}'
	},
	names: { 'unit.footman': 'רגלי', 'unit.footman.description': 'חייל פשוט' }
}

describe('words put in', () => {
	it('put each param in, and leave a blank with none as it is written', () => {
		expect(formatWords('Give {player} {amount}', { player: 'Ann', amount: 5 })).toBe('Give Ann 5')
		expect(formatWords('Hello {who}', {})).toBe('Hello {who}')
	})

	it('say a plural by the rules of the language, `#` the number, an exact one first', () => {
		const text = '{count, plural, =0 {no units} one {# unit} other {# units}}'
		expect(formatWords(text, { count: 0 })).toBe('no units')
		expect(formatWords(text, { count: 1 })).toBe('1 unit')
		expect(formatWords(text, { count: 3 })).toBe('3 units')
		// Hebrew has a form for two of something, which English has not
		const two = '{count, plural, one {one} two {two} other {many}}'
		expect(formatWords(two, { count: 2 }, { locale: 'he' })).toBe('two')
		expect(formatWords(two, { count: 2 }, { locale: 'en' })).toBe('many')
	})

	it('say one of a few, a number as the language writes it, and the names of ids joined as it joins them', () => {
		expect(formatWords('{race, select, undead {bones} other {farms}}', { race: 'undead' })).toBe('bones')
		expect(formatWords('{race, select, undead {bones} other {farms}}', { race: 'human' })).toBe('farms')
		expect(formatWords('{gold, number}', { gold: 12000 })).toBe('12,000')
		expect(formatWords('Requires {units, unit}', { units: ['footman', 'knight'] }, { registry })).toBe('Requires Footman and Knight')
		// an id the game has not is said as it is
		expect(formatWords('{unit, unit}', { unit: 'ogre' }, { registry })).toBe('ogre')
	})

	it('take a plural with a name in it', () => {
		const text = '{count, plural, one {{unit, unit}} other {# {unit, unit}}}'
		expect(formatWords(text, { count: 1, unit: 'knight' }, { registry })).toBe('Knight')
		expect(formatWords(text, { count: 4, unit: 'knight' }, { registry })).toBe('4 Knight')
	})
})

describe('the language a player reads', () => {
	it('is the first of the browser’s the game has, by the whole id or the language alone, else the game’s first', () => {
		expect(matchLanguage(['he-IL', 'en'], ['en', 'he'])).toBe('he')
		expect(matchLanguage(['pt'], ['en', 'pt-BR'])).toBe('pt-BR')
		expect(matchLanguage(['fr'], ['en', 'he'])).toBe('en')
		expect(matchLanguage([], ['de'])).toBe('de')
		expect(matchLanguage(['en'], [])).toBeUndefined()
	})

	it('is called by what it is called in itself', () => {
		expect(languageName('he')).toBe('עברית')
		expect(languageName('xx', { name: 'Test' })).toBe('Test')
	})
})

describe('the words of a game in a language', () => {
	const words = () =>
		new Words({
			languages: { en: {}, he: () => Promise.resolve({ default: he }) },
			messages: () => ({ gatherHint: 'Gather: click a gold mine' }),
			registry: () => registry
		})

	it('are the game’s first until another is put to use, and the language’s once its table is here', async () => {
		const shown = words()
		expect(shown.languages).toEqual(['en', 'he'])
		expect(shown.language()).toBe('en')
		expect(shown.text('queueFull')).toBe('The queue is full')
		await shown.use('he')
		expect(shown.language()).toBe('he')
		expect(shown.dir()).toBe('rtl')
		expect(shown.text('queueFull')).toBe('התור מלא')
		expect(shown.text('ui.menu.resume')).toBe('המשך')
		expect(shown.text('trained', { count: 2 })).toBe('אומנו שני חיילים')
		expect(shown.text('trained', { count: 5 })).toBe('אומנו 5 חיילים')
		// names in the language where it has them, as the game defines them where it has not
		// (Hebrew joins a list with ו, and a dash before a word in another script)
		expect(shown.text('requires', { units: ['footman', 'knight'] })).toBe('נדרש: רגלי ו-Knight')
	})

	it('fall back to the view’s, the engine’s, the client’s and the key itself, so plain text is its own key', async () => {
		const shown = words()
		await shown.use('he')
		expect(shown.text('gatherHint')).toBe('Gather: click a gold mine')
		expect(shown.message({ key: 'notEnough', params: { resource: 'gold' } })).toBe('Not enough gold')
		expect(shown.text('card.move')).toBe('Move')
		expect(shown.text('The bridge has fallen')).toBe('The bridge has fallen')
		expect(shown.textOr('setting.blood', 'Blood')).toBe('Blood')
	})

	it('call what the game defines by its key, its definition’s name under it', async () => {
		const shown = words()
		expect(shown.name('unit', 'footman')).toBe('Footman')
		await shown.use('he')
		expect(shown.name('unit', 'footman')).toBe('רגלי')
		expect(shown.name('unit', 'knight')).toBe('Knight')
		expect(shown.name('speaker', 'arthur', 'Arthur')).toBe('Arthur')
		expect(shown.description('unit', 'footman', 'A soldier')).toBe('חייל פשוט')
		expect(shown.description('unit', 'knight', 'On a horse')).toBe('On a horse')
	})

	it('give the HUD’s words in the language, over the view’s', async () => {
		const shown = words()
		await shown.use('he')
		const hud = shown.hudWords(HUD_WORDS)
		expect(hud.idle).toBe('ממתין')
		expect(hud.fighting).toBe(HUD_WORDS.fighting)
		expect(hud.orders.move).toBe('Moving')
	})

	it('take a language the game has not as its first, and tell who listens of a change', async () => {
		const shown = words()
		const told: string[] = []
		shown.onChange((id) => told.push(id))
		await shown.use('he')
		await shown.use('fr')
		expect(shown.language()).toBe('en')
		expect(told).toEqual(['he', 'en'])
	})

	it('take a table in the place of a language’s, said at once where it is in use (the editor, as it writes one)', async () => {
		const shown = words()
		await shown.use('he')
		const told: string[] = []
		shown.onChange((id) => told.push(id))
		shown.lay('he', { ...he, messages: { ...he.messages, queueFull: 'אין מקום בתור' } })
		expect(shown.text('queueFull')).toBe('אין מקום בתור')
		expect(told).toEqual(['he'])
		shown.lay('fr', { messages: { queueFull: 'non' } })
		await shown.use('en')
		await shown.use('he')
		expect(shown.text('queueFull')).toBe('אין מקום בתור')
	})

	it('are the client’s English in a game with no languages', async () => {
		const shown = new Words()
		await shown.use('he')
		expect(shown.language()).toBe('en')
		expect(shown.dir()).toBe('ltr')
		expect(shown.text('ui.menu.resume')).toBe(CLIENT_WORDS['ui.menu.resume'])
	})
})

describe('the setting of the language', () => {
	it('is there for a game with languages, on the screen with two or more, each called as it calls itself', () => {
		expect(settingDefs(undefined).some((def) => def.id === 'language')).toBe(false)
		const one = settingDefs(undefined, { en: {} }).find((def) => def.id === 'language')!
		expect(one.hidden).toBe(true)
		const two = settingDefs(undefined, { en: {}, he: () => Promise.resolve(he) }).find((def) => def.id === 'language')!
		expect(two.hidden).toBe(false)
		expect(two.kind === 'choice' && two.options.map((option) => option.label)).toEqual(['English', 'עברית'])
	})
})
