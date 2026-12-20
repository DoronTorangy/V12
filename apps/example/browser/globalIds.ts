/**
 * What the editor specs leave in the games' folders (B12): saving data, looks, fx, sounds or a cinematic through the
 * dev server makes the plugin write `<game>.ids.ts` beside them (CG1), a file that is not the example's and that fails
 * `create.test` (and `docs.test`) by being there. This notes the ones the games' folders have before the run and removes
 * the ones the run made (a failed run included: Playwright runs the teardown after it), and leaves the ones that were there.
 * For a server the run found up (`reuseExistingServer`) alone: the one it starts writes none (`V12_NO_IDS`, the config), as
 * its teardown runs with the server still up and a write in flight could land after it, and the next pass would keep that file
 */
import { existsSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'

const GAMES = join(import.meta.dirname, '..', 'src', 'games')

/** Every `<game>/<game>.ids.ts` now in the games' folders */
function idsFiles(): string[] {
	if (!existsSync(GAMES)) return []
	return readdirSync(GAMES, { withFileTypes: true })
		.filter(d => d.isDirectory())
		.map(d => join(GAMES, d.name, `${d.name}.ids.ts`))
		.filter(existsSync)
}

export default function globalSetup(): () => void {
	const before = new Set(idsFiles())
	return () => {
		for (const file of idsFiles()) if (!before.has(file)) rmSync(file, { force: true })
	}
}
