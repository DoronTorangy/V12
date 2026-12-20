/**
 * Whether the page is one being developed: the debug tools are on, the console has a handle on the game, the map
 * editor shows Babylon's inspector. As the bundler says where it says (`import.meta.env.DEV`, which Vite and others
 * set; `NODE_ENV` otherwise). Not, when nothing says
 */
function detect(): boolean {
	const said = bundlerSays()
	if (typeof said === 'boolean') return said
	const node = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
	return node?.env?.NODE_ENV !== undefined && node.env.NODE_ENV !== 'production'
}

/**
 * `import.meta.env.DEV`, as the project's bundler says it: written so that it reads those very words once its types
 * are gone, which a bundler that sets them looks for, and which the client's own build leaves for it (E2E plan B41,
 * `config/vite.ts`). Nothing where no bundler set them (esbuild, Node), where `import.meta.env` is not there at all
 */
function bundlerSays(): boolean | undefined {
	try {
		return (import.meta as unknown as { env: { DEV?: boolean } }).env.DEV
	} catch {
		return undefined
	}
}

/**
 * Whether the page is one being developed, as its bundler says (`import.meta.env.DEV`, else `NODE_ENV`): what an app's
 * runtime is when nothing says otherwise (`RuntimeOptions.dev`, `ClientRuntime.dev`)
 *
 * @beta
 */
export const isDev = (): boolean => detect()

/**
 * Opens a file of the project's code, at a line: what the console's places in a stack open with
 * (`ClientRuntime.openCode`)
 *
 * @beta
 */
export type OpenCode = (file: string, line?: number) => void
