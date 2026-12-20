/**
 * The browser specs (`npm run test:browser`), in two passes: the projects by area side by side as the config's
 * `workers` allows, then the specs that write the project's files or compare pictures, one at a time (`serial` in
 * `playwright.config.ts`). What is given after `--` (spec files, `--workers 3`, `-g`) goes to both
 */
import { spawnSync } from 'node:child_process'

const given = process.argv.slice(2)
const pass = (projects) =>
	spawnSync('npx', ['playwright', 'test', ...projects.flatMap((project) => ['--project', project]), '--pass-with-no-tests', ...given], {
		stdio: 'inherit'
	}).status ?? 1
const byArea = pass(['editor', 'cinematic', 'game'])
const serial = pass(['serial'])
process.exit(byArea || serial)
