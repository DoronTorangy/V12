#!/usr/bin/env node
/**
 * Writes the game's cinematics as the editor's files (`src/cinematics/<id>.json`, `book-one.md` §7, `book-two.md` §7)
 * from the beats of each book (`scripts/cinematics/b1.mjs`, `b2.mjs`), written with the vocabulary of
 * `scripts/cinematics/vocabulary.mjs`; and the deaths of a kind they give their units, `src/game/hows.json`, which
 * the rules' `death` hook reads (`game/systems/hows.ts`).
 *
 *     node scripts/cinematics.mjs                  every cinematic that has no file yet
 *     node scripts/cinematics.mjs --force [id …]  written anew, over what is there (the owner's edits gone)
 *
 * A file the owner has changed in the editor's Cinematic panel is theirs: without --force it is left as it is
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { BOOK_ONE } from './cinematics/b1.mjs'
import { BOOK_TWO } from './cinematics/b2.mjs'
import { HOWS } from './cinematics/vocabulary.mjs'

const project = join(dirname(fileURLToPath(import.meta.url)), '..')
const folder = join(project, 'src/cinematics')

const CINEMATICS = [...BOOK_ONE, ...BOOK_TWO]
const args = process.argv.slice(2)
const force = args.includes('--force')
const only = args.filter((arg) => !arg.startsWith('--'))
mkdirSync(folder, { recursive: true })
for (const def of CINEMATICS) {
	if (only.length && !only.includes(def.id)) continue
	const file = join(folder, `${def.id}.json`)
	if (existsSync(file) && !force) {
		console.log(`${def.id}: there already (--force to write it anew)`)
		continue
	}
	writeFileSync(file, `${JSON.stringify(def, null, '\t')}\n`)
	console.log(`${def.id}: ${def.length} s, written`)
}
// the kinds of death, all of them every time: they are the rules', not the owner's
writeFileSync(join(project, 'src/game/hows.json'), `${JSON.stringify(HOWS, null, '\t')}\n`)
