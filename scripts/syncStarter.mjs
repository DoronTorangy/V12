/**
 * The melee game exists in two places: `apps/example/src/games/melee`, the source (the sandbox, the benches and the
 * brain's tests run on it), and `packages/create/starters/melee/src/melee`, the copy `npm create` ships, which has to
 * read on its own (it imports nothing of the example). This copies the shared files from the first to the second:
 *
 *   node scripts/syncStarter.mjs          write the starter's copy
 *   node scripts/syncStarter.mjs --check  list what differs, exit 1 if anything does
 *
 * `create.test.ts` runs the check, so a change to the example that is not copied fails there.
 */
import { existsSync } from 'node:fs'
import { readdir, readFile, mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const repository = fileURLToPath(new URL('..', import.meta.url))
const SOURCE = join(repository, 'apps/example/src/games/melee')
const COPY = join(repository, 'packages/create/starters/melee/src/melee')

/**
 * Files that are not copied, and so may differ: the game's id and name (the project's), the view's cinematics and hot
 * reload id, and how saves of before load (the example's saves of its old heroes; a new project has no saves of before)
 */
const DIFFERENT = ['index.ts', 'view/index.ts', 'saves.ts']
/** Folders and files of the example only: the sandbox's maps, the intro cinematic and its view */
const EXAMPLE_ONLY = ['cinematics', 'maps', 'prefabs', 'view/intro.tsx']

const skipped = (path) => DIFFERENT.includes(path) || EXAMPLE_ONLY.some((only) => path === only || path.startsWith(only + '/'))

async function filesIn(folder, from = '') {
	const found = []
	if (!existsSync(join(folder, from))) return found
	for (const entry of await readdir(join(folder, from), { withFileTypes: true })) {
		// what the system leaves in a folder (.DS_Store) is no file of the game's
		if (entry.name.startsWith('.')) continue
		const path = from ? `${from}/${entry.name}` : entry.name
		if (entry.isDirectory()) found.push(...(await filesIn(folder, path)))
		else found.push(path)
	}
	return found
}

/** What differs between the example's melee and the starter's, outside the allow-list: `missing` from the copy, `extra` in it, `changed` */
export async function starterDrift() {
	const source = (await filesIn(SOURCE)).filter((path) => !skipped(path))
	const copy = (await filesIn(COPY)).filter((path) => !skipped(path))
	const drift = { missing: source.filter((path) => !copy.includes(path)), extra: copy.filter((path) => !source.includes(path)), changed: [] }
	for (const path of source.filter((path) => copy.includes(path))) {
		if ((await readFile(join(SOURCE, path), 'utf8')) !== (await readFile(join(COPY, path), 'utf8'))) drift.changed.push(path)
	}
	return drift
}

async function sync() {
	const drift = await starterDrift()
	for (const path of [...drift.missing, ...drift.changed]) {
		await mkdir(dirname(join(COPY, path)), { recursive: true })
		await writeFile(join(COPY, path), await readFile(join(SOURCE, path)))
	}
	return drift
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	if (process.argv.includes('--check')) {
		const drift = await starterDrift()
		const any = drift.missing.length + drift.extra.length + drift.changed.length > 0
		if (any) console.error('the starter differs from the example:', JSON.stringify(drift))
		process.exit(any ? 1 : 0)
	}
	const drift = await sync()
	console.log(
		`copied ${drift.missing.length + drift.changed.length} files` +
			(drift.extra.length ? `; only in the starter (delete by hand): ${drift.extra.join(', ')}` : '')
	)
}
