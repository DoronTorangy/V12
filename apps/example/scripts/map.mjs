/**
 * `npm run map …`: maps from the command line (see `apps/example/scripts/mapCommand.ts`). The command is loaded through Vite, as
 * the app is, so that it reads the engine and the games by their names and in TypeScript, with nothing built first
 */
import { createServer } from 'vite'

// the game's look reaches the client's UI kit as it loads (the intro's): Solid compiled for the server, which this is,
// not for the page (whose code Solid's server build refuses, "Client-only API called on the server side")
process.env.V12_SOLID_SSR = '1'
const server = await createServer({ server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' })
// the paths it is given are where npm was run from (the root, for git's merge driver), not this workspace's folder
if (process.env.INIT_CWD) process.chdir(process.env.INIT_CWD)
try {
	const { main } = await server.ssrLoadModule('/scripts/mapCommand.ts')
	process.exitCode = await main(process.argv.slice(2), (path) => server.ssrLoadModule(path))
} catch (error) {
	console.error(error instanceof Error ? error.message : error)
	process.exitCode = 1
} finally {
	await server.close()
}
