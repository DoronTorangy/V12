/**
 * Writes the package's manifest (`manifest.json`), its index (`index.js`, `index.d.ts`) and each group's
 * `CREDITS.md` again from its groups: `npm run index -w @v12-engine/assets`, after a file is added, renamed or taken
 * away. `--check` writes nothing and fails where something is wrong or not written as the groups are now: the
 * package's test runs it
 */
import { LICENCES, sizesOf, writeIndex } from './lib.mjs'

const check = process.argv.includes('--check')
const { groups, problems, notes, stale } = await writeIndex(undefined, { check })
for (const note of notes) console.warn(`note: ${note}`)
for (const problem of problems) console.error(`problem: ${problem}`)
const { sizes, total } = sizesOf(groups)
const mb = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MB`
for (const [id, group] of Object.entries(groups)) {
	const licences = [...new Set(group.credits.map((credit) => credit.licence))].filter((licence) => LICENCES[licence])
	console.log(`${id.padEnd(12)} ${String(Object.keys(group.files).length).padStart(4)} files ${mb(sizes[id]).padStart(8)}  ${licences.join(', ')}`)
}
console.log(
	`${'all'.padEnd(12)} ${String(Object.values(groups).reduce((sum, group) => sum + Object.keys(group.files).length, 0)).padStart(4)} files ${mb(total).padStart(8)}`
)
if (problems.length) process.exit(1)
if (check && stale.length) {
	for (const path of stale) console.error(`${path} is not what the groups make: npm run index -w @v12-engine/assets`)
	process.exit(1)
}
if (!check && stale.length) console.log(`written: ${stale.join(', ')}`)
