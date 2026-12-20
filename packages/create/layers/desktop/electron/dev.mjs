// `npm run app`: the game in its shell while it is developed: the dev server started (Vite, on port 3100) and the
// shell on it, so a change to the page shows as it does in a browser. `npm run app:editor` (`--attach`) starts no
// server: it opens the shell on the one already running, which is the map editor's Run panel's way, beside the dev
// server the editor is open on. Closing the app stops what this started.
// `--port <n>` puts the server on another port, or attaches to one there; `--page <address>` attaches to a page
// served elsewhere (`--attach` is then implied): `node electron/dev.mjs --page http://localhost:3000/`. `--unsafe-gpu`
// opens the shell with the browser's GPU guards off and the frame rate unlimited, to measure (`main.mjs`). (`--lite`,
// of the versions that drew with Babylon by default, is taken and changes nothing)
import { spawn } from 'node:child_process'
import { buildNative, electronBinary, project } from './tools.mjs'

const PORT = 3100

/** The value given after a flag, as `--port 3200` or `--port=3200` */
const option = (name) => {
	const at = process.argv.findIndex((argument) => argument === name || argument.startsWith(`${name}=`))
	if (at < 0) return undefined
	const argument = process.argv[at]
	return argument.includes('=') ? argument.slice(argument.indexOf('=') + 1) : process.argv[at + 1]
}

const askedPort = option('--port')
const port = askedPort === undefined ? PORT : Number(askedPort)
if (!Number.isInteger(port) || port <= 0 || port > 65535) {
	console.error(`--port takes a port, not "${askedPort}"`)
	process.exit(1)
}
const page = option('--page')
const attach = process.argv.includes('--attach') || page !== undefined
let address = `http://localhost:${port}/`
if (page !== undefined) {
	try {
		address = new URL(page).href
	} catch {
		console.error(`--page takes an address, as http://localhost:3000/, not "${page}"`)
		process.exit(1)
	}
}

buildNative()
const binary = electronBinary()
let server
if (attach) {
	const answered = await fetch(address).then(
		(response) => response.ok,
		() => false
	)
	if (!answered) {
		console.error(`No dev server at ${address}: start it first (npm run dev), or run npm run app, which starts one`)
		process.exit(1)
	}
} else {
	const { createServer } = await import('vite')
	server = await createServer({ root: project, server: { port, strictPort: true } })
	await server.listen()
	server.printUrls()
}

const unsafeGpu = process.argv.includes('--unsafe-gpu') ? { V12_UNSAFE_GPU: '1' } : {}
const shell = spawn(binary, [project], { stdio: 'inherit', env: { ...process.env, V12_PAGE: address, ...unsafeGpu } })
const stop = async (code) => {
	await server?.close()
	process.exit(code ?? 0)
}
shell.on('exit', (code) => void stop(code))
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => shell.kill(signal))
