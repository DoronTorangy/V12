/**
 * The schema of a pack of content (campaign plan RC6): `packages/engine/src/pack.schema.json`, made of the engine's
 * types (`PackFile` in `packages/engine/src/packs.ts`) by `ts-json-schema-generator`, a step of the engine's build
 * (which puts it in `dist` too: `@v12-engine/engine/schemas/pack.schema.json`), and checked in: an editor of JSON completes a pack's fields with it (`"$schema"`), and a game checks a pack
 * against it as it loads one (`checkPackSchema`). What is a function in the types (a unit's `onDeath`) is not in it:
 * a pack is data.
 *
 *     node scripts/packSchema.mjs           writes it
 *     node scripts/packSchema.mjs --check   says whether it is as the types make it, and fails where not
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createGenerator } from 'ts-json-schema-generator'

const engine = fileURLToPath(new URL('../packages/engine/', import.meta.url))
const out = `${engine}src/pack.schema.json`
// the generator names a type it has no name for by its file, as a path from where it runs: always the engine's folder,
// so the schema is the same whoever runs it (the build from there, a test or a person from elsewhere)
process.chdir(engine)

const schema = createGenerator({
	path: `${engine}src/packs.ts`,
	tsconfig: `${engine}tsconfig.json`,
	type: 'PackFile',
	functions: 'hide',
	skipTypeCheck: true,
	expose: 'export',
	topRef: true,
	additionalProperties: false
}).createSchema('PackFile')
// a pack may name the schema it is written to
const top = schema.definitions?.PackFile
if (top?.properties) top.properties = { $schema: { type: 'string' }, ...top.properties }
// a type it has no name for (an interface the engine does not export) is named by where it is in its file, in
// characters, and the file's length: which a checkout with CRLF line ends (Windows) has other than one with LF. Named
// here by its order in its file instead, the same on every machine
const unnamed = /def-([a-z]+)-([A-Za-z0-9_.]+)-(\d+)-(\d+)-\2-0-\d+/g
const raw = JSON.stringify(schema, null, '\t')
const found = [...new Map([...raw.matchAll(unnamed)].map((match) => [match[0], match])).values()].sort(
	(a, b) => a[1].localeCompare(b[1]) || a[2].localeCompare(b[2]) || Number(a[3]) - Number(b[3])
)
const counted = new Map()
const names = new Map(
	found.map(([id, kind, file]) => {
		const n = (counted.get(`${kind}-${file}`) ?? 0) + 1
		counted.set(`${kind}-${file}`, n)
		return [id, `def-${kind}-${file}-${n}`]
	})
)
const text = `${raw.replace(unnamed, (id) => names.get(id))}\n`

if (process.argv.includes('--check')) {
	let kept = ''
	try {
		kept = readFileSync(out, 'utf8')
	} catch {}
	if (kept !== text) {
		console.error('packages/engine/src/pack.schema.json is not as the types make it: node scripts/packSchema.mjs')
		process.exit(1)
	}
	console.log('the pack schema is as the types make it')
} else {
	writeFileSync(out, text)
	// and beside the built engine, where the package gives it
	if (existsSync(`${engine}dist`)) writeFileSync(`${engine}dist/pack.schema.json`, text)
	console.log(`wrote packages/engine/src/pack.schema.json (${Math.round(text.length / 1024)} KB)`)
}
