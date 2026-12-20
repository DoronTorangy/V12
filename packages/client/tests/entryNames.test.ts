/**
 * Each name of the client is given by one entry (U9): a game imports it from one place, and a name means one thing
 * across the entries. Read from the API reports (`api/*.api.md`, `npm run api`), so that it is what is built. The
 * exceptions are given again on purpose, the same declaration under the same name.
 *
 * The faces (`FACES`: `common`, `internal-common`, `lite`, `lite-views`) give the main entries' names again, from the
 * modules they are made in, so that a tool imports them without the client's page (`lite` is the main entry under the
 * name it had while Babylon stood). Which entry owns such a name: the main one (`index`, `kit`, `internal`, …), which a
 * game imports it from; a face gives it again, the same declaration, on purpose, and nothing of its own under another's
 * name (the lite twins of the Babylon names went with Babylon, 2026-11-22). A report that reaches one name through a
 * face and through its main entry (the editor's, `Assets` from `common` and from the main entry) reads one declaration
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const REPORTS = join(import.meta.dirname, '../api')

/**
 * What two entries give, the same declaration: the overlays' types on the main entry and the kit, and the kit's
 * themes (its tokens laid on, a theme by name, registered, the skins), a settings' shape, the parts' ground; and
 * `GameMount`, the app's, given by the HUD's entry too for the map editor, which knows no app
 */
const SHARED: Record<string, string[]> = {
	applyTokens: ['index', 'kit'],
	registerTheme: ['index', 'kit'],
	skins: ['index', 'kit'],
	themeNamed: ['index', 'kit'],
	DialogButton: ['index', 'kit'],
	MenuItem: ['index', 'kit'],
	TipPlacement: ['index', 'kit'],
	ShownTip: ['index', 'kit'],
	TipContent: ['index', 'kit'],
	TipOptions: ['index', 'kit'],
	SettingsLike: ['app', 'index'],
	// the looks file's own entry, which the editor writes it with, and the main one, which a game reads it with
	LOOKS_FILE: ['index', 'looks-file'],
	GameMount: ['app', 'hud']
}

/** The entries that load no Babylon, which give the main entries' names again on purpose, the same declarations */
const FACES = new Set(['common', 'internal-common', 'lite', 'lite-views'])

/**
 * The names the renderer gives too (`scripts/lint/entries.mjs` `RENDERER_TWICE`): the HUD's `Picture` (an element) and
 * the renderer's (a texture on the card), each its own package's, reached by one report: not one of ours numbered apart
 */
const RENDERER_TWICE = new Set(['Picture'])

/** Every declaration each report gives, by its name and its entry: its text, the numbering of names left out */
function declarations(): Map<string, Map<string, string>> {
	const by = new Map<string, Map<string, string>>()
	for (const file of readdirSync(REPORTS).filter((name) => name.endsWith('.api.md'))) {
		const entry = file.slice(0, -'.api.md'.length)
		const lines = readFileSync(join(REPORTS, file), 'utf8').split('\n')
		for (let i = 0; i < lines.length; i++) {
			const match = lines[i]!.match(/^export (?:declare )?(?:abstract )?(?:function|const|let|class|interface|type|enum|namespace) (\w+)/)
			if (!match) continue
			const body: string[] = []
			let j = i
			do body.push(lines[j++]!)
			while (j < lines.length && !(/^}|;$/.test(lines[j - 1]!) && (lines[j] === '' || /^(\/\/|export)/.test(lines[j]!))))
			const text = body.join(' ').replace(/\b(\w+?)_\d+\b/g, '$1').replace(/\s+/g, ' ')
			if (!by.has(match[1]!)) by.set(match[1]!, new Map())
			by.get(match[1]!)!.set(entry, text)
		}
	}
	return by
}

/** Every name each report says its entry exports, by the entry */
function given(): Map<string, string[]> {
	const by = new Map<string, string[]>()
	for (const file of readdirSync(REPORTS)
		.filter((name) => name.endsWith('.api.md'))
		.sort()) {
		const entry = file.slice(0, -'.api.md'.length)
		const text = readFileSync(join(REPORTS, file), 'utf8')
		const names = new Set(
			[...text.matchAll(/^export (?:declare )?(?:abstract )?(?:function|const|let|class|interface|type|enum|namespace) (\w+)/gm)].map(
				(match) => match[1]
			)
		)
		for (const name of names) by.set(name, [...(by.get(name) ?? []), entry])
	}
	return by
}

/** Every report of the engine, the client and the editor, by its package and entry */
const ALL_REPORTS = ['engine', 'client', 'editor'].flatMap((pkg) => {
	const dir = join(import.meta.dirname, '../..', pkg, 'api')
	return readdirSync(dir)
		.filter((name) => name.endsWith('.api.md'))
		.sort()
		.map((name) => ({ report: `${pkg}/${name.slice(0, -'.api.md'.length)}`, text: readFileSync(join(dir, name), 'utf8') }))
})

/**
 * The names a report numbers (`Rgb_2`, API Extractor's way with two declarations of one name) that are two of ours: a
 * name means one thing. Each spelling of the name is ours where it is declared in the report, imported from one of the
 * packages, or (numbered) neither: a declaration the report reaches but does not give. A plain spelling neither declared
 * nor imported is the language's (`Text`, `Disposable`), and one imported from elsewhere is that library's (Babylon's
 * `Scene`, Ark UI's `Select`): those may share a name with one of ours
 */
function clashes(text: string): string[] {
	const imported = new Map<string, string>()
	for (const match of text.matchAll(/^import (?:type )?\{([^}]*)\} from '([^']+)'/gm))
		for (const each of match[1]!.split(',')) {
			const [name, alias] = each.trim().split(/\s+as\s+/)
			if (name) imported.set((alias ?? name).trim(), match[2]!)
		}
	const declared = new Set(
		[...text.matchAll(/^(?:export )?(?:declare )?(?:abstract )?(?:function|const|let|class|interface|type|enum|namespace) (\w+)/gm)].map(
			(match) => match[1]!
		)
	)
	const numbered = new Set([...text.matchAll(/\b([A-Za-z]\w*?)_(\d+)\b/g)].map((match) => match[1]!))
	const ours = (spelling: string, plain: boolean) => {
		const from = imported.get(spelling)
		if (from === '@v12-engine/render' && RENDERER_TWICE.has(spelling.replace(/_\d+$/, ''))) return false
		if (from !== undefined) return from.startsWith('@v12-engine/')
		return declared.has(spelling) || !plain
	}
	// (a name imported from a face of the client and from the client's own entry is the one declaration)
	const face = (spelling: string) => {
		const from = imported.get(spelling)
		return from !== undefined && FACES.has(from.replace(/^@v12-engine\/client\/?/, '')) ? 'client' : from
	}
	return [...numbered].filter((name) => {
		const spellings = [name, ...[...text.matchAll(new RegExp(`\\b${name}_(\\d+)\\b`, 'g'))].map((match) => match[0])]
		const kept = [...new Set(spellings)].filter((spelling) => ours(spelling, spelling === name))
		const imports = kept.map((spelling) => face(spelling))
		const oneThroughAFace = kept.length === 2 && imports.every((from) => from?.startsWith('@v12-engine/client') || from === 'client') && imports.includes('client')
		return new Set(spellings).size > 1 && kept.length > 1 && !oneThroughAFace
	})
}

describe('the names of the client', () => {
	it('are each given by one entry, but for what is shared on purpose', () => {
		// (a face's: given again, owned by the main entry; what is left is given twice)
		const owned = (entries: string[]) => {
			const main = entries.filter((entry) => !FACES.has(entry))
			return main.length ? main : entries.slice(0, 1)
		}
		const twice = Object.fromEntries([...given()].filter(([name, entries]) => owned(entries).length > 1 && !(name in SHARED)))
		expect(twice).toEqual({})
	})

	it('are given again by a face as the same declaration as the entry that owns them', () => {
		const other = Object.fromEntries(
			[...declarations()]
				.filter(([, by]) => by.size > 1 && [...by.keys()].some((entry) => FACES.has(entry)))
				.filter(([, by]) => new Set(by.values()).size > 1 && !sameButSpelling([...by.values()]))
				.map(([name, by]) => [name, [...by.keys()]])
		)
		expect(other).toEqual({})
	})

	it("mean one thing in each report: no two of ours numbered apart (`Rgb_2`), the engine's and the editor's too", () => {
		const numbered = Object.fromEntries(ALL_REPORTS.map(({ report, text }) => [report, clashes(text)]).filter(([, names]) => names.length))
		expect(numbered).toEqual({})
	})

	it('share only what is still shared', () => {
		const by = given()
		for (const [name, entries] of Object.entries(SHARED)) expect(by.get(name)?.filter((entry) => !FACES.has(entry)), name).toEqual(entries)
	})
})

/**
 * Whether declarations differ only by how a type they name is spelled where each report imports it (`CameraKey` and
 * `CameraLaneKey`, one type under the name each entry gives it): the same words but for single names
 */
function sameButSpelling(texts: string[]): boolean {
	const words = texts.map((text) => text.split(/\b/))
	return words.every((each) => each.length === words[0]!.length) && words[0]!.every((word, i) => words.every((each) => each[i] === word || /^\w+$/.test(each[i]!)))
}
