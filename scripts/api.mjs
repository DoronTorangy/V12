/**
 * The public API, as a game sees it (S56): `npm run api` reads each entry of the packages' `exports` from their built
 * types (`npm run build` first) with API Extractor, and checks it against its report, kept in the repository
 * (`packages/<package>/api/<entry>.api.md`): a change to what a game can use is seen there, in review. `--local` writes
 * the reports anew after a change meant to be made. `--reference` makes the reference from the doc comments too, a
 * page a name with its members as sections (`scripts/reference.mjs`, into `docs/api/`, not kept: the docs site's API
 * pages).
 *
 * Every name says what is promised of it in its doc comment, and a name that says nothing fails the check
 * (`ae-missing-release-tag`, said with where it is declared): `@beta` may still change, `@public` is kept and changes
 * go in a changeset as what they are, `@internal` is the packages' own: left out of the published types
 * (`scripts/types.mjs`) and of the reference, and named by no name a game can use (`ae-incompatible-release-tags`).
 * FE1 chose them (`scripts/apiCut.mjs`). `--reference` leaves out the entry that promises nothing
 * (`@v12-engine/client/internal`: `docs/api-entries.md`).
 *
 * `@public` is the core tier (AP3): the ~150 names a game meets first, those the starters (`packages/create`) and the
 * guides (`docs/`) import most (the entry points, the `define*` functions, the main defs, `World`, `GameView`,
 * `startApp` and its scenes, the kit's components, `openEditor`), which the reference lists first; the rest is
 * `@beta`, the reference's Advanced. A core name may name an advanced one (`GameView` names the HUD's types): API
 * Extractor's "public references beta" is let through, the rest of `ae-incompatible-release-tags` stays an error.
 * Every name and member says what it does (`ae-undocumented`, an error).
 *
 * API Extractor and API Documenter bring their own TypeScript (5.9): the repository's (7) has no compiler API for them
 * to read the types with, which is also why the reference is not TypeDoc's: it is written from their doc model.
 */
import { mkdirSync, readFileSync, rmSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Extractor, ExtractorConfig } from '@microsoft/api-extractor'
import { writeReference } from './reference.mjs'
import { declarationsOf } from './types.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const local = process.argv.includes('--local')
const reference = process.argv.includes('--reference')
const PACKAGES = ['engine', 'render', 'client', 'editor']
/** The entries left out of the reference: of no promise (what the packages use of each other), and `@v12-engine/client/lite`, the main entry again under its old name (its pages the client's twice) */
const UNREFERENCED = new Set(['./internal', './internal-common', './lite'])
const models = join(root, 'temp/api-model')
rmSync(models, { recursive: true, force: true })
mkdirSync(models, { recursive: true })

/** What an entry is called in its report's file: `index` for the package itself */
const fileOf = (entry) => (entry === '.' ? 'index' : entry.slice(2).replace(/\//g, '-'))

let failed = 0
for (const name of PACKAGES) {
	const folder = join(root, 'packages', name)
	const packageJson = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'))
	for (const [entry, target] of Object.entries(packageJson.exports)) {
		if (typeof target !== 'object' || !target.types) continue
		const file = fileOf(entry)
		// each entry is a package of its own to the reference, which a name with a second slash cannot be: `@v12-engine/engine/server`
		// is `@v12-engine/engine-server` there
		const entryName = entry === '.' ? packageJson.name : `${packageJson.name}-${file}`
		mkdirSync(join(folder, 'api'), { recursive: true })
		const config = ExtractorConfig.prepare({
			configObjectFullPath: join(folder, 'api-extractor.json'),
			packageJsonFullPath: join(folder, 'package.json'),
			packageJson: { ...packageJson, name: entryName },
			configObject: {
				projectFolder: folder,
				// as git keeps them
				newlineKind: 'lf',
				// what tsc wrote, file by file: the published types are rolled up from it (`types.mjs`), what is `@internal` left out
				mainEntryPointFilePath: join(folder, declarationsOf(target.types)),
				compiler: {
					overrideTsconfig: {
						compilerOptions: {
							target: 'es2022',
							lib: ['es2023', 'dom', 'dom.iterable'],
							module: 'esnext',
							moduleResolution: 'bundler',
							skipLibCheck: true,
							strict: true,
							// only these: React's, which a dev tool of the workspace brings, would be read too, and its JSX clash with Solid's
							types: ['node']
						}
					}
				},
				apiReport: {
					enabled: true,
					reportFileName: `${file}.api.md`,
					reportFolder: join(folder, 'api'),
					reportTempFolder: join(root, 'temp/api-reports', name)
				},
				docModel: { enabled: reference && !UNREFERENCED.has(entry), apiJsonFilePath: join(models, `${name}-${file}.api.json`) },
				dtsRollup: { enabled: false },
				tsdocMetadata: { enabled: false },
				messages: {
					compilerMessageReporting: { default: { logLevel: 'warning' } },
					// every name says what is promised of it; what else the reports leave out is the doc comments' to say
					extractorMessageReporting: {
						default: { logLevel: 'none' },
						'ae-missing-release-tag': { logLevel: 'error', addToApiReportFile: false },
						// a name a game can use that names one it cannot: the published types lose the one it names
						'ae-incompatible-release-tags': { logLevel: 'error', addToApiReportFile: false },
						// every name and member a game can use says what it does (AP3)
						'ae-undocumented': { logLevel: 'error', addToApiReportFile: false }
					},
					tsdocMessageReporting: { default: { logLevel: 'none' } }
				}
			}
		})
		const result = Extractor.invoke(config, {
			localBuild: local,
			showVerboseMessages: false,
			messageCallback: (message) => {
				// the core tier may name the advanced one: only what names an `@internal` name is the error
				if (message.messageId === 'ae-incompatible-release-tags' && /is marked as @public, but its signature references "[^"]*" which is marked as @beta/.test(message.text))
					message.logLevel = 'none'
				const where = message.sourceFilePath ? ` (${relative(root, message.sourceFilePath)}:${message.sourceFileLine})` : ''
				if (message.logLevel === 'warning' || message.logLevel === 'error') console.warn(`${entryName}: ${message.text}${where}`)
				message.handled = true
			}
		})
		if (result.apiReportChanged && !local) {
			console.error(`${entryName}: the public API changed. If it was meant to, npm run api -- --local, and the change goes in with it`)
			failed++
		} else if (!result.succeeded) failed++
		else console.log(`${entryName}: ${result.apiReportChanged ? 'report written' : 'as its report says'}`)
	}
}

if (reference && !failed) {
	const written = writeReference(models, join(root, 'docs/api'))
	console.log(`The reference is in docs/api/: ${written.pages} pages, a page a name, ${written.core} of them the core, which the docs site shows (npm run docs:dev)`)
	console.log(`The widest (members on one page): ${written.widest.map(([name, count]) => `${name} ${count}`).join(', ')}`)
}
process.exitCode = failed ? 1 : 0
