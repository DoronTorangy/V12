#!/usr/bin/env node
/**
 * Makes the game's maps from their scripts (`book-one.md` §4): `npm run maps -w my-game -- b1-02-saltground` (or
 * several, or none for every script of `scripts/maps/` named like a map). For each: the file made from the seed map if
 * there is none, the script run on it (`v12 map run`), and its picture drawn beside it (`v12 map picture`). A map the owner
 * has polished by hand (`src/maps/<name>.polished` there) is left as it is: its script is not run again
 */
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const project = join(dirname(fileURLToPath(import.meta.url)), '../..')
const scripts = join(project, 'scripts/maps')
const maps = join(project, 'src/maps')
const asked = process.argv.slice(2)
const names = asked.length
	? asked
	: readdirSync(scripts)
			.filter((file) => /^b\d+-\d\d-.*\.ts$/.test(file))
			.map((file) => file.slice(0, -3))

/** The project's `v12 map`, from its own folder (run with Node itself: `npx` would say the project is the workspace's root) */
const bin = join(dirname(createRequire(join(project, 'package.json')).resolve('@v12-engine/create')), 'v12.mjs')
const v12 = (...args) =>
	execFileSync(process.execPath, [bin, 'map', ...args], {
		cwd: project,
		stdio: 'inherit',
		env: { ...process.env, npm_config_local_prefix: project, INIT_CWD: project }
	})

for (const name of names) {
	const file = join(maps, `${name}.vgmap.json`)
	if (existsSync(join(maps, `${name}.polished`))) {
		console.log(`${name}: polished by hand, left as it is`)
		continue
	}
	if (!existsSync(join(scripts, `${name}.ts`))) throw new Error(`There is no script scripts/maps/${name}.ts`)
	if (!existsSync(file)) copyFileSync(join(scripts, 'seed.vgmap.json'), file)
	v12('run', `scripts/maps/${name}.ts`, `src/maps/${name}.vgmap.json`)
	v12('picture', `src/maps/${name}.vgmap.json`, `src/maps/${name}.png`, '--scale', '4')
}
