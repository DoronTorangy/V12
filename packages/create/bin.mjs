#!/usr/bin/env node
/** `npm create @v12-engine [folder]`: a project to start from. `--help` says what it takes (`cli.mjs`) */
import { run } from './cli.mjs'

try {
	await run(process.argv)
} catch (error) {
	console.error(error instanceof Error ? error.message : error)
	process.exit(1)
}
