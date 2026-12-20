import { createRequire } from 'node:module'
import { createServer as createNetServer } from 'node:net'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

/** The examples app (`apps/examples`), which the site's Examples and Editor buttons open at `/examples/` */
const APP = fileURLToPath(new URL('../../apps/examples/', import.meta.url))

/** A port nothing listens on now */
const freePort = () =>
	new Promise<number>((resolve, reject) => {
		const server = createNetServer()
		server.once('error', reject)
		server.listen(0, () => {
			const { port } = server.address() as { port: number }
			server.close(() => resolve(port))
		})
	})

/**
 * The examples' dev server, in this process (it ends with VitePress's), on a port of its own: started once, however
 * many times VitePress reads its config (it does more than once, and again on a restart)
 */
async function startExamples(): Promise<number> {
	const port = await freePort()
	// the Vite the examples are made with (not VitePress's own, older one), their vite.config.ts with it
	const vite = (await import(pathToFileURL(createRequire(join(APP, 'package.json')).resolve('vite')).href)) as typeof import('vite')
	const server = await vite.createServer({ root: APP, base: '/examples/', server: { port, strictPort: true }, clearScreen: false, logLevel: 'warn' })
	await server.listen()
	return port
}

const shared = globalThis as { v12DocsExamples?: Promise<number> }

/**
 * The examples at `/examples/` while the docs are written (`npm run docs:dev`), as the built site has them
 * (`npm run docs:examples`): the examples' own dev server, asked through VitePress's, its updates on save included.
 * Only for `vitepress dev`: a build of the docs has the examples built into it
 */
export function examplesApp() {
	return {
		name: 'v12-docs-examples',
		apply: 'serve' as const,
		async config() {
			const port = await (shared.v12DocsExamples ??= startExamples())
			return { server: { proxy: { '/examples': { target: `http://localhost:${port}`, ws: true } } } }
		}
	}
}
