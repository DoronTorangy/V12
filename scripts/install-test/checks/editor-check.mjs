/**
 * The dev server's plugin, named in the project's Vite config (`@v12-engine/editor/vite`): a dev server with it
 * says there is a project to keep maps in, which is what the editor asks before it saves a map as a file
 */
import assert from 'node:assert/strict'
import { readFile, rm } from 'node:fs/promises'
import { createServer } from 'vite'

// on 127.0.0.1, as it is fetched: `localhost` is ::1 first to Vite on Linux (getaddrinfo's order) and 127.0.0.1 to
// Node's fetch, which then finds nobody there
const server = await createServer({ configFile: 'vite.config.ts', server: { host: '127.0.0.1', port: 0, strictPort: false }, logLevel: 'error' })
await server.listen()
try {
	const { port } = server.httpServer.address()
	const answer = await fetch(`http://127.0.0.1:${port}/__editor/ping`).then((response) => response.json())
	assert.deepEqual(answer, { editor: true })
	console.log('plugin: a dev server with editorFiles has a project for the editor to keep maps in')
	// the templates of New with code are in the package as published
	const stub = 'install-check-stub'
	const written = await fetch(`http://127.0.0.1:${port}/__editor/scaffold?game=check`, {
		method: 'POST',
		body: JSON.stringify({ kind: 'panel', id: stub })
	})
	assert.equal(written.status, 200, await written.clone().text())
	const { file } = await written.json()
	assert.match(await readFile(file, 'utf8'), /installCheckStubPanel: EditorPanelDef/)
	await rm(file)
	console.log('plugin: New with code writes a stub from the templates the package ships')
} finally {
	await server.close()
}
