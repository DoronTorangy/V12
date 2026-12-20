/**
 * No Vite inside the library (L32): what the library needs of whoever bundles it is asked in one place each, and has
 * an answer without it, where it read Vite's `import.meta.env` wherever it wanted to know, and loaded Havok's file by
 * an address only Vite makes (`?url`). That it asks nothing else is a lint's (`scripts/lint/entries.mjs`): these are the
 * answers themselves
 */
import { describe, expect, it } from 'vitest'
import { appBase } from '#client/client/assets'
import { isDev } from '#client/client/dev'
import { ClientRuntime } from '#client/client/runtime'

describe('whether the page is being developed', () => {
	it('is as the bundler says, and as an app’s runtime says over it (C8)', () => {
		// a test is a page being developed, as Vitest says
		expect(isDev()).toBe(true)
		expect(new ClientRuntime().dev).toBe(true)
		expect(new ClientRuntime({ dev: false }).dev).toBe(false)
	})

	it('and where the app is served from is the root, where nothing says', () => {
		expect(appBase()).toMatch(/\/$/)
	})
})
