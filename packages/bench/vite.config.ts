import solid from 'vite-plugin-solid'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import { SOURCE, sourceLibrary } from '../../config/vite.ts'
// by its path, as the example's config does: in this repository a config is read with nothing built
import { assetsPackage } from '../client/plugin/assetsPackage.ts'

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url))

/**
 * What the repository measures. `npm run bench`: the benchmarks (`bench/*.bench.ts`) in Node; `npm test`: what keeps the
 * fight they measure honest (`tests/`). `npm run dev`: the page of the fight (`bench.html`), with melee's models from
 * the example's `public/`, which `scripts/benchPage.mjs` measures in a browser. The scripts that measure the example
 * app itself (`benchMemory`, `benchLoad`, `frames/`) start or use the example's own dev server
 */
export default defineConfig({
	plugins: [!process.env.VITEST && solid(), tailwindcss(), assetsPackage()],
	publicDir: at('../../apps/example/public'),
	build: { rollupOptions: { input: { bench: at('./bench.html') } } },
	...sourceLibrary(),
	// the example's games too, which are TypeScript
	ssr: { ...sourceLibrary().ssr, noExternal: [/^@v12-engine\//, /^example\//] },
	test: {
		environment: 'node',
		// what is transformed is kept between runs (and processes), as the example's suite does
		fsModuleCache: true,
		projects: [
			{
				extends: true,
				plugins: [solid({ ssr: true })],
				ssr: { resolve: { conditions: [SOURCE, 'development', 'node'] } },
				test: { name: 'bench', include: ['bench/**/*.bench.ts'], setupFiles: ['tests/setup.ts'] }
			},
			{
				extends: true,
				plugins: [solid({ ssr: true })],
				ssr: { resolve: { conditions: [SOURCE, 'development', 'node'] } },
				test: { name: 'tests', include: ['tests/**/*.test.{ts,mjs}'], setupFiles: ['tests/setup.ts'] }
			}
		]
	}
})
