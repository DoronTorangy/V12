import { isAbsolute } from 'node:path'
import { defineConfig } from 'vite'

/**
 * The renderer, built to be installed: one file for each of its names (`.`, `./testing`), as ES modules, with what it
 * depends on (Babylon Lite) left to whoever installs it, and each of its modules a file of its own, as it is written
 * (as the engine's and the client's are): a project's bundler takes what it imports. Its types are written next to them
 * by `tsc` (`tsconfig.build.json`). In this repository nothing needs the build: the packages are read as they are
 * written (the `@v12-engine/source` condition of their `exports`)
 */
export default defineConfig({
	build: {
		lib: {
			entry: { index: 'src/index.ts', testing: 'src/testing.ts' },
			formats: ['es']
		},
		rollupOptions: {
			// what it depends on stays outside; its own files are in
			external: (id) => !id.startsWith('.') && !isAbsolute(id),
			output: { preserveModules: true, preserveModulesRoot: 'src', entryFileNames: '[name].js' }
		},
		target: 'es2022',
		minify: false,
		sourcemap: true
	}
})
