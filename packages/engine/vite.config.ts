import { isAbsolute } from 'node:path'
import { defaultClientConditions, defaultServerConditions } from 'vite'
import { defineConfig } from 'vitest/config'
import { projectDecides } from '../../config/vite.ts'

/** In this repository a package is read as it is written: the condition its `exports` name for that */
const SOURCE = '@v12-engine/source'

/**
 * The engine, built to be installed: one file for each of its names (`.`, `./ai`, `./server`, `./testing`, `./debug`), as ES modules,
 * with what it depends on left to whoever installs it, and each of its modules a file of its own, as it is written
 * (`dist/abilities/effects.js`, as the client's are): a project's bundler then takes what it imports, where it imports it,
 * and leaves what only a later screen imports to that screen (the campaign starter's page: 1503 -> 1409 KB at start,
 * E2E plan B40). Its types are written next to them by `tsc`
 * (`tsconfig.build.json`). In this repository nothing needs the build: the packages are read as they are written
 * (the `@v12-engine/source` condition of their `exports`)
 */
export default defineConfig({
	// what is the project's bundler's to say (`import.meta.env.DEV`, `import.meta.hot`) left to it: `config/vite.ts`
	plugins: [projectDecides()],
	// its own tests name it as a game does (`@v12-engine/engine`), and read it as it is written
	resolve: { conditions: [SOURCE, ...defaultClientConditions] },
	ssr: { resolve: { conditions: [SOURCE, ...defaultServerConditions] } },
	build: {
		lib: {
			// the worker of `simulate` (a file it starts, not a name of the engine's) next to `simulate.js`,
			entry: {
				index: 'src/index.ts',
				ai: 'src/ai/index.ts',
				server: 'src/server/index.ts',
				testing: 'src/testing.ts',
				debug: 'src/debugging.ts',
				'simulate-worker': 'src/simulate-worker.ts',
				// and the worker of a server's navigation builds (S37), next to `server/navigation.js`, which starts it
				'server/navigation-worker': 'src/server/navigation-worker.ts'
			},
			formats: ['es']
		},
		rollupOptions: {
			// everything that is not the engine's own: its dependencies, and Node's
			// what it depends on stays outside; its own files (by path, or by its name for them: `#engine/…`) are in
			external: (id) => !id.startsWith('.') && !id.startsWith('#engine/') && !isAbsolute(id),
			// each module its own file: what is in one file of the build comes onto a page whole, wherever any of it is used
			output: { preserveModules: true, preserveModulesRoot: 'src', entryFileNames: '[name].js' }
		},
		target: 'es2022',
		minify: false,
		sourcemap: true
	},
	// the simulation needs no page: its tests run in Node
	test: { environment: 'node', include: ['tests/**/*.test.ts'], setupFiles: ['tests/setup.ts'] }
})
