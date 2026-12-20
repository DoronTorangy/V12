/**
 * Type-checks every starter against the library as it is written in this repository (X14): each is rendered with every
 * option on (and the `source` layer, so `@v12-engine/*` read the workspace's source) into `.rendered/<starter>`, which
 * is git-ignored, and `tsc --noEmit` runs on it. `npm run typecheck` of this package ends with it, so
 * `turbo run typecheck` fails when an engine or client name a starter uses is gone
 */
import { spawnSync } from 'node:child_process'
import { rm } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createProject, starters } from '../index.mjs'

const rendered = fileURLToPath(new URL('../.rendered/', import.meta.url))

await rm(rendered, { recursive: true, force: true })
let failed = 0
for (const { name } of starters) {
	const where = `${rendered}${name}`
	await createProject(where, { starter: name, editor: true, server: 'rooms', ratings: true, tests: true, assets: true, desktop: true, source: true })
	// (through a shell on Windows, where `tsc` is a `.cmd` file)
	const run = spawnSync('tsc', ['--noEmit', '-p', where], { encoding: 'utf8', shell: process.platform === 'win32' })
	if (run.status === 0) console.log(`starter ${name}: ok`)
	else {
		failed++
		console.error(`starter ${name} does not type-check against the library:\n${run.stdout}${run.stderr}`)
	}
}
await rm(rendered, { recursive: true, force: true })
process.exit(failed ? 1 : 0)
