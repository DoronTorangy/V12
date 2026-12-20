/**
 * What every Vite and Vitest config of this repository says alike (design review X6), in one place: the library read
 * as it is written (`sourceLibrary`), and the two kinds of test, in Node and on a page (`v12Test`). Each config
 * imports this by its path, as it imports the client's and the editor's plugins: a config is read with nothing built.
 * Not the library's: a project that installs the packages reads them as they are built, and needs none of it
 */
import { fileURLToPath } from 'node:url'
import type { PluginOption, UserConfig } from 'vite'
import { defaultClientConditions, defaultServerConditions } from 'vite'
import type { ViteUserConfig } from 'vitest/config'

/** The condition the packages' `exports` name for their source: in this repository they are read as they are written */
export const SOURCE = '@v12-engine/source'

/** What ships its own wasm, which esbuild's prebundling breaks: left out of it */
export const OWN_WASM = ['@recast-navigation/core', '@recast-navigation/generators', '@recast-navigation/wasm']

/**
 * The library as it is written, for a page and for what runs on the dev server's side and in the tests: the packages'
 * source by their condition, gone through Vite (they are TypeScript), and what ships its own wasm left out of the
 * prebundling
 */
export function sourceLibrary(): Pick<UserConfig, 'resolve' | 'ssr' | 'optimizeDeps'> {
	return {
		resolve: {
			conditions: [SOURCE, ...defaultClientConditions],
			// a stylesheet's `@import` is resolved without the conditions above (the editor's, of the client's): by its path
			alias: { '@v12-engine/client/tailwind.css': fileURLToPath(new URL('../packages/client/src/ui/tailwind.css', import.meta.url)) }
		},
		ssr: { noExternal: [/^@v12-engine\//], resolve: { conditions: [SOURCE, ...defaultServerConditions] } },
		optimizeDeps: { exclude: OWN_WASM }
	}
}

/**
 * What a package's library build leaves for the project's bundler to say (E2E plan B41): whether the page is one being
 * developed (`import.meta.env.DEV`) and its dev server's socket (`import.meta.hot`). Vite's library build would put its
 * own answer in their place (`false`, `undefined`), so that an installed client's `isDev()` was never true and an
 * installed editor never heard its dev server; written back as they are, the project's Vite says them, `true` and its
 * socket in `npm run dev`, `false` and nothing in `npm run build`, where what only develops is dropped. A build's
 * alone: in the tests, Vite says them as it always does. (`process.env` a library build leaves as it is)
 */
export function projectDecides(): PluginOption {
	return {
		name: 'v12:project-decides',
		apply: 'build',
		config: () => ({ define: { 'import.meta.env.DEV': 'import.meta.env.DEV', 'import.meta.hot': 'import.meta.hot' } })
	}
}

/** What is written for Solid goes through Vite with it in a page's test, so that there is one Solid */
const ONE_SOLID = [/solid-js/, /@solid-primitives\//, /@ark-ui\//, /@zag-js\//, /@v12-engine\//]

/**
 * The tests of a package or an app that draws: what needs no page in Node, with Solid's server side and the components
 * compiled for it (`tests/**\/*.test.ts`), and what is on a page (`*.dom.test.ts`, `.tsx` for one that puts
 * components together) in a page made for the test (happy-dom), with the browser's side of Solid. `solid` is Solid's
 * plugin (`vite-plugin-solid`), which each config has of its own; `setupFiles` what runs before each file
 * (`tests/setup.ts`). What is transformed is kept between runs, and between processes.
 *
 * A test of minutes of play is `*.slow.test.ts`: left out of `vitest run`, and the only ones run where `slow` is said
 * (`vitest run --mode slow`, an app's `npm run test:slow`; the nightly runs them)
 */
export function v12Test(
	solid: (options?: { ssr?: boolean; hot?: boolean }) => PluginOption,
	options: { setupFiles?: string[]; slow?: boolean } = {}
): ViteUserConfig['test'] {
	const setupFiles = options.setupFiles ?? ['tests/setup.ts']
	if (options.slow)
		return {
			environment: 'node',
			fsModuleCache: true,
			projects: [
				{
					extends: true,
					plugins: [solid({ ssr: true })],
					ssr: { resolve: { conditions: [SOURCE, 'development', 'node'] } },
					test: { name: 'slow', environment: 'node', include: ['tests/**/*.slow.test.ts'], setupFiles }
				}
			]
		}
	return {
		// said, so that Solid's plugin does not ask for a page of its own choosing (jsdom) for every test
		environment: 'node',
		fsModuleCache: true,
		projects: [
			{
				extends: true,
				plugins: [solid({ ssr: true })],
				ssr: { resolve: { conditions: [SOURCE, 'development', 'node'] } },
				test: { name: 'node', environment: 'node', include: ['tests/**/*.test.ts'], exclude: ['tests/**/*.dom.test.ts', 'tests/**/*.slow.test.ts'], setupFiles }
			},
			{
				extends: true,
				plugins: [solid({ hot: false })],
				resolve: { conditions: [SOURCE, 'browser', 'development'] },
				test: {
					name: 'dom',
					environment: 'happy-dom',
					include: ['tests/**/*.dom.test.ts', 'tests/**/*.dom.test.tsx'],
					setupFiles,
					server: { deps: { inline: ONE_SOLID } }
				}
			}
		]
	}
}
