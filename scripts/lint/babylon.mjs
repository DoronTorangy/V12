/**
 * Babylon.js is gone from the repository (it moved to the renderer of our own, `packages/render`):
 * no file imports a module of `@babylonjs/core`, `gui`, `loaders`, `materials`, `inspector`, `havok` or any other of
 * Babylon's packages but `@babylonjs/lite`, whose low-level layer the renderer (`@v12-engine/render`) is made on, and no
 * package names one of them among its dependencies. What is looked at is what git keeps (`git ls-files`): the source,
 * the tests, the scripts and the apps of every package (as they are on disk), not what is installed or built
 */
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { importsOf, read, ROOT, rule, withoutComments } from './shared.mjs'

/** A module of Babylon's that is not Lite's: what no file of the repository imports */
export const BABYLON_MODULE = /^@babylonjs\/(?!lite(\/|$))[a-z-]+(\/|$)/

/** The files git keeps that may import a module: sources, tests, scripts */
const tracked = () =>
	execFileSync('git', ['ls-files', '*.ts', '*.tsx', '*.mts', '*.mjs', '*.js', '*.cjs'], { cwd: ROOT, encoding: 'utf8' })
		.split('\n')
		.filter((file) => file && !/(^|\/)(node_modules|dist)\//.test(file) && !SAYS_THEM.includes(file) && existsSync(join(ROOT, file)))

/** The files that name Babylon's modules in their own words, not as imports: the lints' tests */
const SAYS_THEM = ['scripts/lint/lint.test.mjs']

/** Each module of Babylon's (but Lite) a source imports, its comments left out: `<module>` a line */
export function babylonImports(source) {
	return importsOf(withoutComments(source)).filter((spec) => BABYLON_MODULE.test(spec))
}

/** The package.json files git keeps */
const manifests = () =>
	execFileSync('git', ['ls-files', 'package.json', '**/package.json'], { cwd: ROOT, encoding: 'utf8' })
		.split('\n')
		.filter((file) => file && !/(^|\/)node_modules\//.test(file) && existsSync(join(ROOT, file)))

export const rules = [
	rule("no file imports a module of Babylon's but Lite's (`@babylonjs/lite`): the client is drawn by the renderer of our own", () =>
		tracked().flatMap((file) => babylonImports(read(file)).map((spec) => `${file} imports ${spec}`))
	),

	rule("no package names a package of Babylon's but Lite's among its dependencies, its dev dependencies or its peers", () =>
		// (by its keys as written: a starter's template has its `@if` lines, no JSON)
		manifests().flatMap((file) =>
			[...read(file).matchAll(/"(@babylonjs\/[a-z-]+)"\s*:/g)].map((match) => match[1]).filter((name) => BABYLON_MODULE.test(name)).map((name) => `${file} names ${name}`)
		)
	)
]
