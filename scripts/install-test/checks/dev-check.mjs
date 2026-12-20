/**
 * What is the project's bundler's to say, said by it (E2E plan B41): the packages' builds leave `import.meta.env.DEV`
 * and `import.meta.hot` for the project's Vite, where theirs used to put `false` and `undefined` in their place. On
 * the dev server, the modules the page loads (followed from its HTML, as a browser follows them, through Vite's
 * prebundled packages) read them, and Vite gives them: the client's `isDev()` is true, so the page has the debug
 * tools, and the editor has the dev server's socket. On the built page (`dist`, made before), Vite said them in the
 * build: no file of it reads them any longer (`false` and nothing in their place, and what only develops dropped).
 * In a browser, `--browser` sees the debug panel's button itself (`browser.mjs`, `checkDevPage`)
 */
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { createServer } from 'vite'

/** The modules a page loads, from its HTML: each module's static and dynamic imports followed, on the same server */
async function pageModules(base) {
	const html = await fetch(base).then((response) => response.text())
	const queue = [...html.matchAll(/<script[^>]*type="module"[^>]*src="([^"]+)"/g)].map((found) => new URL(found[1], base).href)
	const modules = new Map()
	while (queue.length) {
		const url = queue.shift()
		if (modules.has(url)) continue
		const response = await fetch(url)
		assert.ok(response.ok, `the dev server did not serve ${url}: ${response.status}`)
		const code = uncommented(await response.text())
		modules.set(url, code)
		// (Vite has made every import a path: what is not one is words of the code's that look like an import)
		for (const found of code.matchAll(/(?:\bimport|\bfrom|\bimport\s*\()\s*["']((?:\/|\.\.?\/)[^"'\s]+)["']/g)) {
			const next = new URL(found[1], url)
			// (Vite's own client, and what is not a module: a stylesheet, a file of art)
			if (next.origin !== new URL(base).origin || next.pathname.startsWith('/@vite/')) continue
			if (/\.(css|svg|png|jpe?g|woff2?|json|wasm)(\?|$)/.test(next.pathname) && !next.search.includes('import')) continue
			queue.push(next.href)
		}
	}
	return modules
}

/** Code without its comments, which may name what it does not do */
const uncommented = (code) => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

/** The modules of the page that have `words` (one, or more where a package is in two prebundled chunks) */
function moduleWith(modules, words, what) {
	const found = [...modules].filter(([, code]) => code.includes(words))
	assert.ok(found.length, `no module the dev page loads has ${what} (${modules.size} looked at)`)
	return found
}

// on 127.0.0.1, as it is fetched: `localhost` is ::1 first to Vite on Linux (getaddrinfo's order) and 127.0.0.1 to
// Node's fetch, which then finds nobody there
const server = await createServer({ configFile: 'vite.config.ts', server: { host: '127.0.0.1', port: 0, strictPort: false }, logLevel: 'error' })
await server.listen()
try {
	const { port } = server.httpServer.address()
	const modules = await pageModules(`http://127.0.0.1:${port}/`)

	// the client's isDev, as the page has it: reads the words, and Vite gives them, true
	for (const [url, code] of moduleWith(modules, 'function bundlerSays', "the client's isDev")) {
		assert.ok(/function bundlerSays[\s\S]{0,80}import\.meta\.env\.DEV/.test(code), `${url}: the client's isDev reads no import.meta.env.DEV: its build put something in its place`)
		assert.ok(/import\.meta\.env = \{[^}]*"DEV": true/.test(code), `${url}: the dev server does not say DEV is true to the client`)
	}
	console.log(`dev: the page's client reads import.meta.env.DEV, which the dev server says is true (${modules.size} modules looked at)`)

	// the editor's events of the project, as the page has them (fetched as an editor opens): with the dev server's socket
	for (const [url, code] of moduleWith(modules, 'v12:game-files', "the editor's events of the dev server")) {
		assert.ok(/import\.meta\.hot = __vite__createHotContext/.test(code), `${url}: the editor is given no socket of the dev server (import.meta.hot)`)
	}
	console.log("dev: the page's editor is given the dev server's socket (import.meta.hot)")
} finally {
	await server.close()
}

// the page as built: Vite said them all, and nothing of it reads them on the page
const assets = join('dist', 'assets')
const files = (await readdir(assets)).filter((file) => file.endsWith('.js'))
assert.ok(files.length, 'the page was not built before this check')
for (const file of files) {
	const code = uncommented(await readFile(join(assets, file), 'utf8'))
	assert.ok(!/import\.meta\.(env|hot)\b/.test(code), `${file} of the built page still reads import.meta.env or import.meta.hot: its bundler did not say them`)
}
console.log(`build: none of the built page's ${files.length} files reads import.meta.env or import.meta.hot (DEV false, the dev tools off)`)
