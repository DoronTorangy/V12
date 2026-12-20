/**
 * The docs' reference pages made from the engine's data, so they cannot fall behind it (items-and-spells plan, phase 10):
 *
 *     docs/reference/default-items.md   every item of the default set: tier, cost, parts, what it builds, stats, tags, suits, what it does
 *     docs/reference/hero-spells.md     every hero spell of the default set, with the buffs it puts on
 *     docs/reference/callings.md        every calling, and the heroes of the melee starter that have it
 *     docs/reference/heroes.md          the melee starter's eight heroes: callings, innate, abilities, spells, stats
 *     docs/reference/buffs.md           every field of `BuffDef`, as its doc comment says it, with a MOBA-style and an RTS-style example
 *     docs/reference/effects.md         every type of effect (`EffectTypes`), its fields, as its doc comment says it
 *
 * The fields and their words come from the doc comments of `packages/engine/src/defs.ts` (read with the TypeScript
 * compiler), the definitions from the built engine (`npm run build -w @v12-engine/engine`) and the melee game's
 * `heroes.ts` (the example's, the source the melee starter is synced from; the starter's where the example has none).
 * The examples beside the buff fields are this file's (`BUFF_EXAMPLES`): a field without one fails the check.
 *
 *     node scripts/docsReference.mjs           writes the pages
 *     node scripts/docsReference.mjs --check   says whether they are as the data makes them, and fails where not
 *
 * `apps/example/tests/docsReference.test.ts` runs the same check from the sources, so the pages are checked with the
 * tests without a build (the melee game's heroes are the example's own)
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const DEFS = `${root}packages/engine/src/defs.ts`
const OUT = `${root}docs/reference/`

/** The pages, by their file name under `docs/reference/` */
export const PAGES = ['default-items.md', 'hero-spells.md', 'callings.md', 'heroes.md', 'buffs.md', 'effects.md']
/** The pages made from the melee game's heroes too (`heroes.ts`), not from the engine alone */
export const HERO_PAGES = ['callings.md', 'heroes.md']

const HEADER = '<!-- Made by scripts/docsReference.mjs from the engine’s data: do not edit, run `node scripts/docsReference.mjs` -->\n\n'

// ---- words

/** Text in a table cell: no `|`, no line breaks, `<` safe for Vue outside code */
function cell(text) {
	const flat = String(text ?? '')
		.replace(/\s*\n\s*/g, ' ')
		.replace(/\|/g, '\\|')
		.trim()
	// `<` is a tag to Vue outside code; inside backticks it is shown as it is
	return flat
		.split('`')
		.map((part, index) => (index % 2 ? part : part.replace(/<(?=[A-Za-z/])/g, '&lt;')))
		.join('`')
}

/** A stat's id as words: `attackDamage` is attack damage, `healShieldPower` heal and shield power */
const STAT_WORDS = {
	attackDamage: 'attack damage',
	attackSpeed: 'attack speed',
	attackRange: 'attack range',
	health: 'health',
	healthRegen: 'health regen',
	mana: 'mana',
	manaRegen: 'mana regen',
	armor: 'armor',
	magicResist: 'magic resist',
	moveSpeed: 'move speed',
	sight: 'sight',
	abilityPower: 'ability power',
	abilityHaste: 'ability haste',
	critChance: 'crit chance',
	critDamage: 'crit damage',
	lethality: 'lethality',
	armorPenetration: 'armor penetration',
	magicPenetration: 'magic penetration',
	magicPenetrationPercent: 'magic penetration',
	lifeSteal: 'life steal',
	omnivamp: 'omnivamp',
	tenacity: 'tenacity',
	slowResist: 'slow resist',
	healShieldPower: 'heal and shield power',
	incomingDamage: 'damage taken',
	incomingPhysicalDamage: 'physical damage taken',
	incomingMagicDamage: 'magic damage taken',
	incomingTrueDamage: 'true damage taken',
	outgoingDamage: 'damage dealt',
	incomingHealing: 'healing taken'
}
/** Stats that are shares, 0..1, shown as percents */
const SHARES = new Set([
	'critChance',
	'critDamage',
	'armorPenetration',
	'magicPenetrationPercent',
	'lifeSteal',
	'omnivamp',
	'tenacity',
	'slowResist',
	'healShieldPower',
	'incomingDamage',
	'incomingPhysicalDamage',
	'incomingMagicDamage',
	'incomingTrueDamage',
	'outgoingDamage',
	'incomingHealing'
])

const statWords = (id) => STAT_WORDS[id] ?? id.replace(/([A-Z])/g, ' $1').toLowerCase()
const signed = (value) => (value > 0 ? `+${value}` : `${value}`)
const percent = (value) => `${signed(Math.round(value * 1000) / 10)}%`

/** A stat change as words: `+10 attack damage, +2.5% omnivamp, +10% move speed` */
export function statChangeWords(change, { signs = true } = {}) {
	if (!change) return ''
	const parts = []
	const plain = (value) => (signs ? signed(value) : String(value))
	for (const [stat, value] of Object.entries(change.stats ?? {})) {
		if (typeof value !== 'number') continue
		parts.push(SHARES.has(stat) ? `${percent(value)} ${statWords(stat)}` : `${plain(value)} ${statWords(stat)}`)
	}
	for (const [stat, value] of Object.entries(change.percent ?? {})) if (typeof value === 'number') parts.push(`${percent(value)} ${statWords(stat)}`)
	return parts.join(', ')
}

/** A number, or one a level, as words: `60/100/140` */
const scaled = (value) => (Array.isArray(value) ? value.join('/') : value === undefined ? '' : String(value))

/** A list of words with `and` */
const listed = (words) => (words.length <= 1 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`)

/** An id as the docs show it: in code, quoted as a game writes it (`'healingDraught'`), which is data and no name of the API */
const id = (text) => `\`'${text}'\``

const gold = (cost) => Object.entries(cost ?? {}).map(([kind, amount]) => `${amount} ${kind}`).join(', ') || '—'

// ---- the doc comments of defs.ts (read with no compiler: the file is written one way, a tab a member)

/** Where the `{` of an interface's body closes, with comments and strings skipped: the index after the `}` */
function bodyEnd(text, open) {
	let depth = 0
	for (let i = open; i < text.length; i++) {
		const two = text.slice(i, i + 2)
		if (two === '/*') {
			i = text.indexOf('*/', i + 2) + 1
			continue
		}
		if (two === '//') {
			i = text.indexOf('\n', i)
			continue
		}
		const char = text[i]
		if (char === "'" || char === '"' || char === '`') {
			for (i++; i < text.length && text[i] !== char; i++) if (text[i] === '\\') i++
			continue
		}
		if (char === '{') depth++
		else if (char === '}' && --depth === 0) return i + 1
	}
	throw new Error('an interface body that does not close')
}

/** Names a doc comment says that the API does not have under that name: shown as what it has (a slip of the comment's) */
const SLIPS = {}

/** The words of a doc comment: its lines without their stars, its tags (`@beta`) left out */
function commentWords(comment) {
	return Object.entries(SLIPS).reduce((text, [slip, right]) => text.replaceAll(slip, right), words(comment))
}

/** A doc comment's lines as one line of words */
function words(comment) {
	return comment
		.trim()
		.replace(/^\/\*\*|\*\/$/g, '')
		.split('\n')
		.map((line) => line.replace(/^\s*\*\s?/, '').trim())
		.filter((line) => line && !line.startsWith('@'))
		.join(' ')
		.replace(/\s+/g, ' ')
		.trim()
}

/**
 * The members of an interface of `defs.ts` by name: the type as written, and the doc comment's words. A member is a
 * property at one tab (`\tname?: type`), its type running to the next member's doc comment or the body's end
 */
function membersOf(text, name) {
	const head = new RegExp(`^export interface ${name}\\b[^{]*\\{`, 'm').exec(text)
	if (!head) throw new Error(`defs.ts has no interface ${name}`)
	const open = head.index + head[0].length - 1
	const body = text.slice(open + 1, bodyEnd(text, open) - 1)
	const starts = [...body.matchAll(/^\t(\/\*\*[\s\S]*?\*\/\s*)?([A-Za-z_$][\w$]*)(\?)?:/gm)]
	return starts.map((match, index) => {
		const [, comment = '', member, optional] = match
		const from = match.index + match[0].length
		const to = index + 1 < starts.length ? starts[index + 1].index : body.length
		return { name: member, optional: !!optional, type: body.slice(from, to).trim(), comment: commentWords(comment) }
	})
}

/** A type alias of `defs.ts` that is a union of strings, as its strings */
function stringsOfAlias(text, name) {
	const match = new RegExp(`^export type ${name} =([^\\n]+)`, 'm').exec(text)
	return match ? [...match[1].matchAll(/'([^']+)'/g)].map((each) => each[1]) : []
}

/** A type as the docs show it: `Scaled | BuffCheck` in code, long functions shortened */
function typeWords(type) {
	const text = type.replace(/\s+/g, ' ')
	return text.length > 60 ? `${text.slice(0, 57)}…` : text
}

/** The fields an effect type reads, from its type: what it picks of `EffectFields` (`AmountFormula` as its formulas), and its own, in braces */
function effectFields(type, formulas) {
	const names = []
	for (const pick of type.matchAll(/Pick<\s*EffectFields\s*,([\s\S]*?)>/g)) {
		for (const each of pick[1].matchAll(/'([^']+)'|\bAmountFormula\b/g)) names.push(...(each[1] ? [each[1]] : formulas))
	}
	let depth = 0
	let own = ''
	for (const char of type.replace(/Pick<[\s\S]*?>/g, '')) {
		if (char === '{') depth++
		else if (char === '}') depth--
		else if (depth === 1) own += char
		if (depth === 0) own += ';'
	}
	for (const each of own.matchAll(/([A-Za-z_$][\w$]*)(\?)?:/g)) names.push(each[1] + (each[2] ?? ''))
	return names
}

// ---- the examples beside the buff fields: one as a MOBA might have it, then one as a classic RTS might

/** For every field of `BuffDef` (and the stat change it extends): a MOBA-style example and an RTS-style one */
export const BUFF_EXAMPLES = {
	stats: ['an item’s ability power while carried', 'an aura’s armor'],
	percent: ['an item’s attack speed', 'an aura’s move and attack speed'],
	id: ["`'ignite'`", "`'frostArmor'`"],
	name: ['Ignite', 'Frost Armor'],
	basedOn: ['a `data.json` copy of Ignite with other numbers', 'a copy of Frost Armor for a second hero'],
	description: ['“Burns for true damage over 5 seconds”', '“Slows whoever strikes the carrier”'],
	duration: ['Ignite, 5 seconds', 'Bloodlust, 40 seconds'],
	harmful: ['Ignite on an enemy', 'a poisoned arrow’s slow'],
	tags: ['`fire` on Ignite, so Cleanse’s code finds it', '`poison` on a poisoned blade’s debuff'],
	stun: ['a fire mage’s fourth spell stunning', 'a hurled hammer'],
	airborne: ['a charging giant’s knock-up', 'a thunderclap’s fling'],
	down: ['a bull’s headbutt landing', 'a war stomp (the knocked down get up)'],
	grounds: ['—', 'a net bringing a flyer down'],
	invisible: ['an ambusher’s stealth', 'a blademaster’s wind walk'],
	root: ['a dark binding', 'entangling roots'],
	silence: ['a strike that silences', 'a banshee’s silence'],
	shield: ['Barrier', 'a mana shield (damage taken from mana before health)'],
	shieldScaling: ['an ally’s shield grown by ability power', 'a shield grown by the hero’s level'],
	recharge: ['a mount that comes back after not being hurt', 'a shield that regrows'],
	avoids: ['a hero in the air avoiding `ground` spells', 'a flying rider avoiding `ground` spells'],
	disarm: ['a counter strike’s disarm', 'a curse (misses) made total; a burrowed beetle'],
	spellImmune: ['a black shield (spells only)', 'an anti-magic shell, an avatar’s immunity'],
	invulnerable: ['a judgment of heaven', 'Divine Shield'],
	untargetable: ['a hop onto a pole, a pool of blood', 'a wisp’s detonation'],
	minHealth: ['an undying rage (1)', 'a reincarnation’s moment, as a floor'],
	dispellable: ['a black shield that cannot be cleansed off', 'Dispel Magic takes Bloodlust off: `dispellable` left on'],
	maxStacks: ['Hemorrhage, 5', 'a hex’s stacks (none: 1) or a bash’s counter'],
	onEnd: ['a time bomb bursting as it ends', 'a doom summoning its demon as the carrier dies: `onCarrierDeath`; a soul burn’s end'],
	perStack: ['a soul-stacker’s stacks, each adding damage', 'a plague cloud, each stack more damage'],
	change: ['a bard’s aura, stronger by allies near', 'a command aura, stronger by the hero’s level in code'],
	stacking: ['Two Ignites: the fresh one refreshes', 'Two slow poisons: `perSource`, one from each'],
	onApply: ['silver bolts’ third stack bursting', 'a hurled hammer’s stun as it lands'],
	onTick: ['Ignite’s damage every second', 'Rejuvenation’s heal every second'],
	onRemove: ['code as a time rewind is used up', 'code as wind walk breaks'],
	control: ['a scarecrow’s terror (`fear`), a charm, a taunt', 'a howl of terror; a cripple as a `taunt`'],
	suppress: ['a grasp from the void, a scorpion’s impale', 'entangling roots on a hero without a dispel'],
	grounded: ['a pool of glue, a miasma', '—'],
	drain: ['a glacial storm’s mana a second', 'Immolation’s mana a second'],
	unstoppable: ['a berserker’s last stand, a charge that cannot be stopped', 'Avatar (held by nothing)'],
	revealed: ['a hunter’s mark, a sniper’s trap', 'Faerie Fire'],
	camouflage: ['a dive into deep water, a hunter’s prowl', 'Shadowmeld at night'],
	trueSight: ['a seer’s lens, a control ward', 'an overseer’s true sight; a sentry on a tower'],
	phasing: ['Ghost (walks through units)', 'Phantom Stride; a spirit walker’s ethereal form'],
	cleave: ['a cleaving item on a buff', 'a cleaving attack on a bull-man'],
	overheal: ['a heal past full held as a shield', 'a priest’s heal past full held as a shield'],
	paysWithHealth: ['blood mages: health for mana', 'a death knight whose spells cost life'],
	passive: ['Frost Armor’s slow on who strikes it (as a buff’s)', 'Frost Armor, Thorns Aura'],
	breaksOn: ['a sleepy bubble (`damage`)', 'Wind Walk (`attack`), Sleep (`damage`)'],
	onCarrierDeath: ['a death mark spreading as its carrier dies', 'a doom’s demon, a black arrow’s skeleton'],
	onMaxStacks: ['silver bolts, concussive blows', 'Hemorrhage-like stacks bursting on the fifth']
}

// ---- the pages

/** Every id a definition names anywhere in it */
function idsIn(value, into = new Set()) {
	if (typeof value === 'string') into.add(value)
	else if (value && typeof value === 'object') for (const each of Array.isArray(value) ? value : Object.values(value)) idsIn(each, into)
	return into
}

/** The default items page: by tier, a table a tier */
function itemsPage({ items, tags, abilities }) {
	const tiers = ['consumable', 'starter', 'basic', 'intermediate', 'legendary', 'relic']
	const TIER_WORDS = {
		consumable: ['Consumables', 'Used up. Several of one kind go in a slot (`stack`); the Draughts, the Dust and the Scrolls'],
		starter: ['Starters', 'What a hero buys first: a little of several things, for the first minutes'],
		basic: ['Basic items', 'The parts: one thing each, and the only boots a hero may wear (`group: boots`)'],
		intermediate: ['Intermediate items', 'Built from the basics, with the first passives; the four kinds of boots are here'],
		legendary: ['Legendaries', 'What the tree leads to: each with a unique effect that asks for its own way to play, and at least one for every calling'],
		relic: ['Relics', 'Loot of camps, bosses and quests: never sold, with quirks no shop item has']
	}
	const byId = new Map(items.map((item) => [item.id, item]))
	const tierOf = (item) => (item.tier === 'epic' ? 'intermediate' : item.tier)
	const name = (id) => byId.get(id)?.name ?? id
	const buildsInto = (id) => items.filter((item) => item.from?.includes(id)).map((item) => name(item.id))
	const tagNames = new Map(tags.map((tag) => [tag.id, tag.name ?? tag.id]))
	const abilityNamed = (id) => abilities.find((ability) => ability.id === id)
	const partsCost = (item) => (item.from ?? []).reduce((sum, part) => sum + (byId.get(part)?.cost?.gold ?? 0), 0)
	let out = `${HEADER}# The default items\n\n`
	out += `The engine’s item tree (\`defaultItemSet\`, ${items.length} items), as a game takes it with \`useDefaults\` ([The default set](/items/default-set)). `
	out += 'Prices are in gold; a recipe’s price is for all of it, and the parts the buyer carries are taken off ([Items](/items/)). '
	out += 'Tags are what a shop filters by and a search finds by ([Tags](/items/tags)); “suits” are the callings the shop suggests it for, never a lock ([Callings](/heroes/callings)).\n\n'
	out += '## The tags\n\n| Tag | Shown as | What it means | A shop filter |\n| --- | --- | --- | --- |\n'
	for (const tag of tags) out += `| ${id(tag.id)} | ${cell(tag.name ?? tag.id)} | ${cell(tag.description ?? '')} | ${tag.filter ? 'yes' : ''} |\n`
	out += '\n'
	for (const tier of tiers) {
		const of = items.filter((item) => tierOf(item) === tier)
		if (!of.length) continue
		const [title, line] = TIER_WORDS[tier]
		out += `## ${title}\n\n${line}.\n\n`
		const legendary = tier === 'legendary' || tier === 'relic'
		out += legendary
			? '| Item | Cost | Built from | Gives | Unique | What it does | Tags | Suits |\n| --- | --- | --- | --- | --- | --- | --- | --- |\n'
			: '| Item | Cost | Built from | Builds into | Gives | What it does | Tags | Suits |\n| --- | --- | --- | --- | --- | --- | --- | --- |\n'
		for (const item of of) {
			const from = (item.from ?? []).map(name).join(', ') + (item.from?.length ? ` (${partsCost(item)})` : '')
			const gives = statChangeWords(item.bonus)
			const uses = []
			if (item.charges) uses.push(`${item.charges} use${item.charges > 1 ? 's' : ''}`)
			if (item.stack) uses.push(`${item.stack} a slot`)
			if (item.refill?.shop) uses.push('refilled at a shop')
			if (item.refill?.every) uses.push(`a charge back every ${item.refill.every} s`)
			if (item.group) uses.push(`group ${id(item.group)}`)
			const does = [(item.description ?? '').replace(/([^.!?])$/, '$1.')]
			if (item.ability) does.push(`Active: ${abilityNamed(item.ability)?.name ?? item.ability}.`)
			if (uses.length) does.push(`(${uses.join('; ')})`)
			const unique = item.unique ? id(item.unique) : item.passive ? `(${abilityNamed(item.passive)?.name ?? item.passive})` : ''
			const tagsOf = (item.tags ?? []).map((tag) => tagNames.get(tag) ?? tag).join(', ')
			const suits = (item.suits ?? []).map((calling) => calling[0].toUpperCase() + calling.slice(1)).join(', ')
			const cells = legendary
				? [`**${item.name}** ${id(item.id)}`, gold(item.cost), from || '—', gives || '—', unique || '—', does.join(' '), tagsOf, suits]
				: [`**${item.name}** ${id(item.id)}`, gold(item.cost), from || '—', buildsInto(item.id).join(', ') || '—', gives || '—', does.join(' '), tagsOf, suits]
			out += `| ${cells.map(cell).join(' | ')} |\n`
		}
		out += '\n'
	}
	// what the set brings besides
	const uniques = items.filter((item) => item.unique)
	out += '## The unique effects\n\nTwo items carried that share a unique name work once ([Legendaries and uniques](/items/legendaries)).\n\n| Unique | On | What it does |\n| --- | --- | --- |\n'
	for (const item of uniques) out += `| ${id(item.unique)} | ${item.name} | ${cell(abilityNamed(item.passive)?.description ?? item.description ?? '')} |\n`
	out += '\n'
	return out
}

/** The hero spells page */
function spellsPage({ spells, spellBuffs }) {
	let out = `${HEADER}# The hero spells\n\n`
	out += `The engine’s ${spells.length} hero spells (\`defaultHeroSpells\`, as a set \`defaultHeroSpellSet\`): what a hero has from the start besides what it learns, two of them a hero (\`HeroDef.spells\`, keys D and F), for no point and no mana, on a long cooldown nothing shortens. `
	out += `Every one is tagged ${id('heroSpell')}. How a game takes them, some of them, changes them or gives its own: [Hero spells](/heroes/spells).\n\n`
	out += '| Spell | Aimed at | Cooldown | What it does | Puts on | Tags |\n| --- | --- | --- | --- | --- | --- |\n'
	for (const spell of spells) {
		const buffs = [...idsIn(spell.effects)].filter((id) => spellBuffs.some((buff) => buff.id === id)).map(id)
		out += `| **${spell.name}** ${id(spell.id)} | ${spell.target} | ${scaled(spell.cooldown)} s | ${cell(spell.description ?? '')} | ${buffs.join(', ') || '—'} | ${(spell.tags ?? []).filter((tag) => tag !== 'heroSpell').join(', ')} |\n`
	}
	out += '\n## Their buffs\n\n`defaultHeroSpellBuffs`, listed with the game’s buffs as the set is taken.\n\n| Buff | Lasts | Harmful | What it does | Stats |\n| --- | --- | --- | --- | --- |\n'
	for (const buff of spellBuffs) {
		const stats = statChangeWords({ stats: buff.stats, percent: buff.percent })
		out += `| **${buff.name}** ${id(buff.id)} | ${buff.duration === undefined ? 'until taken off' : `${scaled(buff.duration)} s`} | ${buff.harmful ? 'yes' : ''} | ${cell(buff.description ?? '')} | ${cell(stats) || '—'} |\n`
	}
	return out
}

/** The callings page */
function callingsPage({ callings, heroes }) {
	let out = `${HEADER}# The callings\n\n`
	out += `The engine’s ${callings.length} callings (\`defaultCallings\`, as a set \`defaultCallingSet\`): what a hero is good at, each with a strength from 1 to 3 (\`HeroDef.callings\`). They lock nothing: the shop’s suggestions and filters, the tooltips and the computer players go by them. How a game renames, adds to or replaces them: [Callings](/heroes/callings).\n\n`
	out += '| Calling | Plays as | Colour | The melee starter’s heroes of it |\n| --- | --- | --- | --- |\n'
	for (const calling of callings) {
		const of = heroes
			.flatMap((hero) => {
				const strength = hero.hero?.callings?.[calling.id]
				return strength ? [{ name: hero.name, strength }] : []
			})
			.sort((a, b) => b.strength - a.strength)
			.map((each) => `${each.name} (${each.strength})`)
		out += `| **${calling.name}** ${id(calling.id)} | ${cell(calling.description ?? '')} | ${calling.color ? `\`${calling.color}\`` : '—'} | ${of.join(', ') || '—'} |\n`
	}
	return out
}

/** The heroes page: the melee starter's eight */
function heroesPage({ heroes, heroAbilities, callings, spells }) {
	const ability = (id) => heroAbilities.find((each) => each.id === id) ?? spells.find((each) => each.id === id)
	const callingName = (id) => callings.find((each) => each.id === id)?.name ?? id
	let out = `${HEADER}# The eight heroes\n\n`
	out += 'The melee starter’s heroes (`packages/create/starters/melee/src/melee/heroes.ts`, what `npm create @v12-engine` gives a melee game): four of the Kingdom and four of the Restless, each with callings, an innate it has from level 1, three abilities and an ultimate, and two of the engine’s hero spells. '
	out += 'Their abilities name heroes, creeps, buildings, allies and kills, never lanes or towers, so each holds in a game of bases, a campaign and one of lanes ([Heroes](/heroes), [Innates](/heroes/innates)).\n\n'
	out += '| Hero | Side | Callings | Innate | Abilities | Ultimate | Spells |\n| --- | --- | --- | --- | --- | --- | --- |\n'
	for (const hero of heroes) {
		const def = hero.hero ?? {}
		const callingsOf = Object.entries(def.callings ?? {})
			.sort((a, b) => b[1] - a[1])
			.map(([id, strength]) => `${callingName(id)} ${strength}`)
		const learns = (def.learns ?? []).map((id) => ability(id))
		const ultimate = learns.filter((each) => each?.ultimate)
		const rest = learns.filter((each) => each && !each.ultimate)
		out += `| **${hero.name}** ${id(hero.id)} | ${hero.race === 'undead' ? 'Restless' : 'Kingdom'} | ${callingsOf.join(', ')} | ${ability(def.innate)?.name ?? def.innate ?? '—'} | ${rest.map((each) => each.name).join(', ')} | ${ultimate.map((each) => each.name).join(', ') || '—'} | ${(def.spells ?? []).map((id) => ability(id)?.name ?? id).join(', ')} |\n`
	}
	for (const hero of heroes) {
		const def = hero.hero ?? {}
		out += `\n## ${hero.name}\n\n`
		const callingsOf = Object.entries(def.callings ?? {})
			.sort((a, b) => b[1] - a[1])
			.map(([id, strength]) => `${callingName(id)} ${strength}`)
		out += `${listed(callingsOf)}. ${statChangeWords({ stats: hero.stats }, { signs: false })}.\n\n`
		const innate = ability(def.innate)
		if (innate) out += `**Innate: ${innate.name}.** ${innate.description ?? ''}${def.innateLevels ? ` (grows at hero levels ${def.innateLevels.join(', ')})` : ''}\n\n`
		out += '| Key | Ability | What it does | Mana | Cooldown |\n| --- | --- | --- | --- | --- |\n'
		for (const id of def.learns ?? []) {
			const each = ability(id)
			if (!each) continue
			out += `| ${each.hotkey ?? (each.target === 'passive' ? 'passive' : '')} | **${each.name}**${each.ultimate ? ' (ultimate)' : ''} | ${cell(each.description ?? '')} | ${scaled(each.manaCost) || '—'} | ${scaled(each.cooldown) ? `${scaled(each.cooldown)} s` : '—'} |\n`
		}
		for (const id of def.spells ?? []) {
			const each = ability(id)
			if (each) out += `| D/F | ${each.name} (hero spell) | ${cell(each.description ?? '')} | — | ${scaled(each.cooldown)} s |\n`
		}
	}
	return out
}

/** The buffs page: every field of BuffDef with its doc comment and the examples */
function buffsPage(source) {
	const members = [...membersOf(source, 'ScaledStatChange'), ...membersOf(source, 'BuffDef')]
	let out = `${HEADER}# Buffs and debuffs: every field\n\n`
	out += 'Every field of `BuffDef`, as the engine’s own words have it, with an example of each as a MOBA might have it and as a classic RTS might. A debuff is a buff with `harmful: true`. How to use them: [Buffs and auras](/abilities/buffs-and-auras), [Crowd control](/abilities/crowd-control), [Triggers and passives](/abilities/triggers-and-passives).\n\n'
	out += '| Field | Type | What it does | MOBA-style | RTS-style |\n| --- | --- | --- | --- | --- |\n'
	const missing = []
	for (const member of members) {
		const examples = BUFF_EXAMPLES[member.name]
		if (!examples) missing.push(member.name)
		const [moba, rts] = examples ?? ['—', '—']
		out += `| \`${member.name}\`${member.optional ? '' : ' (required)'} | ${cell(`\`${typeWords(member.type)}\``)} | ${cell(member.comment)} | ${cell(moba)} | ${cell(rts)} |\n`
	}
	if (missing.length) throw new Error(`BUFF_EXAMPLES in scripts/docsReference.mjs has no example for ${missing.join(', ')}`)
	return out
}

/** The effects page: every type of EffectTypes with its fields and doc comment */
function effectsPage(source) {
	const formulas = stringsOfAlias(source, 'AmountFormula')
	const members = membersOf(source, 'EffectTypes')
	const fields = new Map(membersOf(source, 'EffectFields').map((member) => [member.name, member]))
	let out = `${HEADER}# Effects: every type\n\n`
	out += `The ${members.length} kinds of effect the engine brings (\`EffectTypes\`), each with the fields it reads, as the engine’s own words have it. Every effect has the common fields besides (\`radius\`, \`affects\`, \`on\`, \`chance\`, \`when\`… [Damage and heal](/abilities/damage-and-heal#fields-every-effect-has-effectcommon)). A field’s own words are in the table below the types. A new kind: [Write your own effect](/abilities/your-own-effect).\n\n`
	out += '| Type | Fields | What it does |\n| --- | --- | --- |\n'
	const used = new Set()
	for (const member of members) {
		const names = effectFields(member.type, formulas)
		for (const name of names) used.add(name.replace(/\?$/, ''))
		out += `| \`${member.name}\` | ${names.map((name) => `\`${name}\``).join(', ') || '—'} | ${cell(member.comment)} |\n`
	}
	out += '\n## The fields\n\nWhat each field of `EffectFields` means, where a type above reads it.\n\n| Field | Type | What it does |\n| --- | --- | --- |\n'
	for (const [name, member] of fields) if (used.has(name)) out += `| \`${name}\` | ${cell(`\`${typeWords(member.type)}\``)} | ${cell(member.comment)} |\n`
	return out
}

/**
 * The pages, by file name, from the data: the definitions (the default items with their tags and abilities, the hero
 * spells and their buffs, the callings, the melee starter's heroes with their abilities) and the text of `defs.ts`
 */
export function renderReference(data) {
	const source = data.defsSource
	return {
		'default-items.md': itemsPage(data),
		'hero-spells.md': spellsPage(data),
		'callings.md': callingsPage(data),
		'heroes.md': heroesPage(data),
		'buffs.md': buffsPage(source),
		'effects.md': effectsPage(source)
	}
}

/** The pages as they are on disk, by file name: '' for one not there */
export function keptReference() {
	const out = {}
	for (const page of PAGES) {
		try {
			out[page] = readFileSync(`${OUT}${page}`, 'utf8')
		} catch {
			out[page] = ''
		}
	}
	return out
}

/** The pages that are not as the data makes them, by file name */
export function staleReference(made) {
	const kept = keptReference()
	return PAGES.filter((page) => kept[page] !== made[page])
}

/** The data from the built engine and the melee game's heroes (the example's, or the starter's): what the script run from the shell uses */
async function loadData() {
	const engine = await import('@v12-engine/engine')
	const example = `${root}apps/example/src/games/melee/heroes.ts`
	const heroes = await import(existsSync(example) ? example : `${root}packages/create/starters/melee/src/melee/heroes.ts`)
	return dataOf(engine, heroes)
}

/** The data the pages are made from, as the engine and the melee game's `heroes.ts` give it */
export function dataOf(engine, starter) {
	return {
		items: engine.defaultItems,
		tags: engine.defaultItemTags,
		abilities: engine.defaultItemAbilities,
		buffs: engine.defaultItemBuffs,
		spells: engine.defaultHeroSpells(),
		spellBuffs: engine.defaultHeroSpellBuffs(),
		callings: engine.defaultCallings(),
		heroes: starter.heroes,
		heroAbilities: starter.heroAbilities,
		defsSource: readFileSync(DEFS, 'utf8')
	}
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]
if (isMain) {
	const made = renderReference(await loadData())
	if (process.argv.includes('--check')) {
		const stale = staleReference(made)
		if (stale.length) {
			console.error(`docs/reference is not as the engine’s data makes it (${stale.join(', ')}): node scripts/docsReference.mjs`)
			process.exit(1)
		}
		console.log('docs/reference is as the engine’s data makes it')
	} else {
		mkdirSync(OUT, { recursive: true })
		for (const [page, text] of Object.entries(made)) writeFileSync(`${OUT}${page}`, text)
		console.log(`wrote ${PAGES.length} pages to docs/reference/`)
	}
}
