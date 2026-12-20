/**
 * The repository's lints (X2): rules that read the source, over every package, app and starter, run before the tests
 * (`npm run lint`, `turbo run lint`, CI's check job). Each says what breaks it, a line each; the run fails where one is
 * broken. Each lint's own tests are `scripts/lint/lint.test.mjs`: that it can tell a break from what is allowed
 *
 *     node scripts/lint/run.mjs            every rule
 *     node scripts/lint/run.mjs layers     the rules of one lint (layers, cycles, determinism, entries, ui, babylon, lite)
 */
import * as babylon from './babylon.mjs'
import * as cycles from './cycles.mjs'
import * as determinism from './determinism.mjs'
import * as entries from './entries.mjs'
import * as layers from './layers.mjs'
import * as lite from './lite.mjs'
import * as ui from './ui.mjs'

const LINTS = { layers, cycles, determinism, entries, ui, babylon, lite }
const asked = process.argv.slice(2)
for (const name of asked) if (!LINTS[name]) throw new Error(`There is no lint "${name}": they are ${Object.keys(LINTS).join(', ')}`)

let broken = 0
let held = 0
for (const [name, lint] of Object.entries(LINTS)) {
	if (asked.length && !asked.includes(name)) continue
	for (const { name: says, check } of lint.rules) {
		const problems = check()
		if (!problems.length) {
			held++
			continue
		}
		broken++
		console.error(`\n✗ ${name}: ${says}\n  ${problems.join('\n  ')}`)
	}
}
console.log(`\n${held} rules hold${broken ? `, ${broken} broken` : ''}`)
process.exitCode = broken ? 1 : 0
