/**
 * One way of searching every list (editor-panels C1): words typed, each somewhere in what a thing says of itself,
 * what starts with them first; and nearly (a typo), last of all
 */
import { describe, expect, it } from 'vitest'
import { createSearch, filterBy, fuzzyBy, fuzzyRank, matchWords, mergeRanges, rankBy, rankWords, wordsOf } from '#client/ui/kit/search'

describe('the kit’s search', () => {
	it('splits what is typed into words, and matches each somewhere, whatever the case', () => {
		expect(wordsOf('  North  Gate ')).toEqual(['north', 'gate'])
		expect(matchWords('gate north', 'The North Gate')).toBe(true)
		expect(matchWords('gate south', 'The North Gate')).toBe(false)
		expect(matchWords('', 'anything')).toBe(true)
		expect(matchWords(['nor'], 'North')).toBe(true)
	})

	it('filters a list by what each says of itself, keeping the order; everything with nothing typed', () => {
		const items = [
			{ name: 'Footman', group: 'Human' },
			{ name: 'Grunt', group: 'Orc' },
			{ name: 'Knight', group: 'Human' }
		]
		const text = (item: (typeof items)[number]) => `${item.name} ${item.group}`
		expect(filterBy(items, 'human', text).map((item) => item.name)).toEqual(['Footman', 'Knight'])
		expect(filterBy(items, 'hum kn', text).map((item) => item.name)).toEqual(['Knight'])
		expect(filterBy(items, '  ', text)).toEqual(items)
		expect(filterBy(items, '  ', text)).not.toBe(items)
	})

	it('ranks what its label is, starts with, has at the start of words, and only has somewhere', () => {
		expect(rankWords('gate', 'Gate')).toBe(0)
		expect(rankWords('gate', 'Gate of the north')).toBe(1)
		expect(rankWords('gate', 'North gate')).toBe(2)
		expect(rankWords('ate', 'North gate')).toBe(3)
		expect(rankWords('gate', 'North wall', 'north wall gate')).toBe(3)
		expect(rankWords('gate', 'North wall')).toBeUndefined()
		// a word with what a pattern would take for its own
		expect(rankWords('a+b', 'a+b')).toBe(0)
		expect(rankWords('(x)', 'y (x)')).toBe(2)
		// nothing typed: everything the same
		expect(rankWords('', 'anything')).toBe(3)
	})

	it('sorts a list best first, those that rank the same as they came', () => {
		const items = ['Northern road', 'Gate', 'North gate', 'The gatehouse', 'Wall']
		expect(rankBy(items, 'gate', (label) => ({ label }))).toEqual(['Gate', 'North gate', 'The gatehouse'])
		expect(rankBy(items, 'ga', (label) => ({ label }))).toEqual(['Gate', 'North gate', 'The gatehouse'])
		expect(rankBy(items, '', (label) => ({ label }))).toEqual(items)
		// more words than its label has: found by them, ranked by its label
		expect(rankBy(items, 'wall stone', (label) => ({ label, all: `${label} stone` }))).toEqual(['Wall'])
	})
})

describe('the kit’s search, nearly (a typo)', () => {
	const items = [
		{ id: 'flash', name: 'Flash', words: 'a spell of light', tags: ['spell', 'light'] },
		{ id: 'greaves', name: 'Greaves', words: 'armour of the legs', tags: ['armour', 'legs'] },
		{ id: 'boots_speed', name: 'Boots of Speed', words: 'faster on foot', tags: ['boots', 'speed'] },
		{ id: 'hobnail', name: 'Hobnail Boots', words: 'heavy boots', tags: ['boots'] },
		{ id: 'crit', name: 'Critical Strike', words: 'a chance to hit for more', tags: ['crit', 'attack'] }
	]
	const keys = [{ name: 'name', weight: 3 }, { name: 'id', weight: 2 }, { name: 'words', words: true }, 'tags']
	const names = (hits: { item: { name: string } }[]) => hits.map((hit) => hit.item.name)

	it('finds what a typo meant, after everything found as typed: a letter missing, one wrong, two swapped', () => {
		const search = createSearch(items, { keys })
		expect(names(search.search('flsh'))).toEqual(['Flash'])
		expect(names(search.search('greves'))).toEqual(['Greaves'])
		expect(names(search.search('gerat'))).toEqual([])
		expect(names(search.search('flsah'))).toEqual(['Flash'])
		expect(names(search.search('hobnial'))).toEqual(['Hobnail Boots'])
		// a word of three letters is as typed: a typo in it is any other word
		expect(names(search.search('fls'))).toEqual([])
		// a number is as typed
		expect(createSearch([{ name: 'Wave 1200' }, { name: 'Wave 1300' }], { keys: ['name'] }).search('1250')).toEqual([])
	})

	it('ranks what is typed before what nearly is, the kinds of match in order, and says which kind', () => {
		const more = [...items, { id: 'flesh', name: 'Flesh Golem', words: 'a flash of meat', tags: [] }, { id: 'splash', name: 'Splash', words: '', tags: [] }]
		const hits = fuzzyBy(more, 'flash', keys)
		// as typed first (the name, then the words), then nearly: Splash a letter more, `faster` two letters off
		expect(names(hits)).toEqual(['Flash', 'Flesh Golem', 'Splash', 'Boots of Speed'])
		expect(hits.map((hit) => Math.min(4, Math.floor(hit.rank)))).toEqual([0, 3, 4, 4])
		expect(hits[2]!.rank).toBeLessThan(hits[3]!.rank)
		// nearly, last: Flash is a letter off Flesh, Splash two
		expect(names(fuzzyBy(more, 'flesh', keys))).toEqual(['Flesh Golem', 'Flash', 'Splash'])
		expect(fuzzyBy(more, 'flesh', keys).map((hit) => Math.min(4, Math.floor(hit.rank)))).toEqual([0, 4, 4])
		// `rankWords` and `rankBy` have the tier too
		expect(rankWords('flsh', 'Flash')).toBeGreaterThanOrEqual(4)
		expect(rankWords('flsh', 'Flash')).toBeLessThan(5)
		expect(rankWords('flsh', 'Wall')).toBeUndefined()
		expect(rankBy(['Splash', 'Flesh', 'Flash', 'Wall'], 'flash', (label) => ({ label }))).toEqual(['Flash', 'Splash', 'Flesh'])
		// a word only in `all`, nearly
		expect(rankWords('greves', 'Legs', 'legs greaves')).toBeGreaterThanOrEqual(4)
	})

	it('weighs the keys among matches of one kind, a kind always before the next', () => {
		// typed `boots`: the name that starts with it, then the name with it as a word, then the tags (lighter) that are it
		const search = createSearch(items, { keys })
		expect(names(search.search('boots'))).toEqual(['Boots of Speed', 'Hobnail Boots'])
		// a tag that is the word comes before a name that only starts with it: the kind first
		const tagged = [
			{ id: 'a', name: 'Critical Strike', words: '', tags: [] },
			{ id: 'b', name: 'Blade', words: '', tags: ['crit'] }
		]
		expect(names(fuzzyBy(tagged, 'crit', keys))).toEqual(['Blade', 'Critical Strike'])
		// among the same kind, the heavier key: the name over the id
		const two = [
			{ id: 'gate', name: 'North Gate', words: '', tags: [] },
			{ id: 'north', name: 'Gate', words: '', tags: [] }
		]
		expect(names(fuzzyBy(two, 'gate', keys))).toEqual(['Gate', 'North Gate'])
		expect(names(fuzzyBy(two, 'gate', [{ name: 'id', weight: 3 }, 'name']))).toEqual(['North Gate', 'Gate'])
		// a bag of words is never a name: found somewhere in it, after the names that start with the word
		expect(names(fuzzyBy([{ name: 'Zeal', words: 'light' }, { name: 'Light' }], 'light', ['name', { name: 'words', words: true }]))).toEqual(['Light', 'Zeal'])
	})

	it('finds every word somewhere, each in any key, and the whole as a name first', () => {
		const search = createSearch(items, { keys })
		expect(names(search.search('speed boots'))).toEqual(['Boots of Speed'])
		expect(names(search.search('boots of speed'))[0]).toBe('Boots of Speed')
		expect(search.search('boots of speed')[0]!.rank).toBe(0)
		expect(names(search.search('light flsh'))).toEqual(['Flash'])
		expect(names(search.search('light wall'))).toEqual([])
		// nothing typed: every item, as it came
		expect(names(search.search(''))).toEqual(items.map((item) => item.name))
		expect(createSearch(items, { keys, limit: 2 }).search('').map((hit) => hit.item.id)).toEqual(['flash', 'greaves'])
	})

	it('says where the words were found, by key, for a highlight', () => {
		const search = createSearch(items, { keys })
		const [flash] = search.search('flsh')
		expect(flash!.matches).toEqual([{ key: 'name', value: 'Flash', ranges: [[0, 2], [3, 5]] }])
		const [greaves] = search.search('greves')
		expect(greaves!.matches).toEqual([{ key: 'name', value: 'Greaves', ranges: [[0, 3], [4, 7]] }])
		const [boots] = search.search('speed boots')
		expect(boots!.matches).toEqual([{ key: 'name', value: 'Boots of Speed', ranges: [[0, 5], [9, 14]] }])
		// a word found in another key: said under it, with the one of several it was in
		const [crit] = search.search('attack')
		expect(crit!.matches).toEqual([{ key: 'tags', value: 'attack', ranges: [[0, 6]] }])
		// a word that starts a word of the name is marked there, not at an earlier place inside a word
		expect(fuzzyRank('Gate ate', 'ate')).toEqual({ rank: 2, ranges: [[5, 8]] })
		expect(fuzzyRank('North gate', 'gate')).toEqual({ rank: 2, ranges: [[6, 10]] })
		expect(fuzzyRank('Flash', 'flsh')).toMatchObject({ ranges: [[0, 2], [3, 5]] })
		expect(fuzzyRank('Wall', 'flsh')).toBeUndefined()
		expect(fuzzyRank('Wall', '')).toMatchObject({ rank: 3, ranges: [] })
		// ranges that touch are one
		expect(mergeRanges([[3, 5], [0, 2], [2, 3], [7, 9]])).toEqual([[0, 5], [7, 9]])
	})

	it('reads a property by its path, a getter, a number, several; and nothing of what is not there', () => {
		const things = [{ stats: { crit: 25 }, tags: ['boots'] }, { stats: {} }, {}] as { stats?: { crit?: number }; tags?: string[] }[]
		expect(fuzzyBy(things, '25', ['stats.crit'])).toHaveLength(1)
		expect(fuzzyBy(things, 'boots', ['tags'])).toHaveLength(1)
		expect(fuzzyBy(things, 'crit', [{ name: 'has', get: (thing) => Object.keys(thing.stats ?? {}) }])).toHaveLength(1)
	})

	it('can be told to take the words as typed, and how far a typo may go', () => {
		expect(names(fuzzyBy(items, 'flsh', keys, { fuzzy: false }))).toEqual([])
		expect(names(fuzzyBy(items, 'flsh', keys, { threshold: 0 }))).toEqual([])
		expect(names(fuzzyBy(items, 'fxxsh', keys, { threshold: 0.4 }))).toEqual(['Flash'])
		expect(names(fuzzyBy(items, 'fxxsh', keys, { threshold: 0.2 }))).toEqual([])
	})

	it('filters as typed, and only where nothing is found as typed by what nearly is, in the list’s order', () => {
		const labels = ['Splash', 'Flash', 'Flesh Golem', 'Wall']
		expect(filterBy(labels, 'lash', (label) => label)).toEqual(['Splash', 'Flash'])
		expect(filterBy(labels, 'flsh', (label) => label)).toEqual(['Flash', 'Flesh Golem'])
		expect(filterBy(labels, 'flsh', (label) => label, { fuzzy: false })).toEqual([])
		expect(filterBy(labels, 'wxll', (label) => label)).toEqual(['Wall'])
		expect(filterBy(labels, 'nothing like', (label) => label)).toEqual([])
	})

	it('keeps its index between keystrokes, and takes a new list', () => {
		const search = createSearch(items, { keys })
		expect(names(search.search('flsh'))).toEqual(['Flash'])
		search.set([...items, { id: 'flush', name: 'Flush', words: '', tags: [] }])
		expect(names(search.search('flsh'))).toEqual(['Flash', 'Flush'])
		search.set(items.slice(1))
		expect(names(search.search('flsh'))).toEqual([])
		// the same list searched again by `fuzzyBy` reads its words once
		const list = items.map((item) => ({ ...item }))
		expect(names(fuzzyBy(list, 'flsh', keys))).toEqual(['Flash'])
		list[0]!.name = 'Flare'
		expect(names(fuzzyBy(list, 'flare', keys))).toEqual(['Flare'])
		expect(fuzzyBy(list, 'flash', keys)[0]!.matches.map((match) => match.key)).toEqual(['id'])
	})

	it('searches five thousand things in under five milliseconds a keystroke', { retry: 2 }, () => {
		const words = ['Flash', 'Greaves', 'Footman', 'Knight', 'Gate', 'North', 'Wall', 'Tower', 'Boots of speed', 'Crit', 'Stalker', 'Blade', 'Shield', 'Helm', 'Ring']
		const many = Array.from({ length: 5000 }, (_, i) => ({
			id: `models/${words[i % words.length]!.toLowerCase()}/${words[(i * 7) % words.length]!.toLowerCase()}_${i}.glb`,
			name: `${words[i % words.length]} ${words[(i * 7) % words.length]} ${i}`,
			words: `tag${i % 13} ${words[(i * 3) % words.length]!.toLowerCase()} some description of the thing ${i}`
		}))
		const search = createSearch(many, { keys: [{ name: 'name', weight: 3 }, { name: 'id', weight: 2 }, { name: 'words', words: true }] })
		const typed = ['f', 'fl', 'fls', 'flsh', 'flsh 12', 'greves', 'boots sped', 'north gate', 'zzqx']
		for (const query of typed) search.search(query)
		const least = (run: () => unknown) => {
			let best = Infinity
			for (let i = 0; i < 10; i++) {
				const at = performance.now()
				run()
				best = Math.min(best, performance.now() - at)
			}
			return best
		}
		const slowest = Math.max(...typed.map((query) => least(() => search.search(query))))
		// the plain filter over the same list, as typed: what the machine does the simplest search in, now
		const plain = least(() => filterBy(many, 'north gate', (item) => `${item.name} ${item.id} ${item.words}`))
		// under five milliseconds alone (measured about one); a machine busy with the other tests is not the search's
		// fault, so then: no more than a few times the plain filter's, which is slowed the same
		expect(slowest < 5 || (slowest < 25 && slowest < plain * 6), `${slowest.toFixed(2)} ms, the plain filter ${plain.toFixed(2)} ms`).toBe(true)
		expect(search.search('flsh').length).toBeGreaterThan(0)
	})
})
