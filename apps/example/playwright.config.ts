/**
 * The client in a real browser (S57): `npm run test:browser` (or `npx playwright test` here). Chromium only, headless,
 * with WebGPU drawn in software (SwiftShader's Vulkan, `browser/webgpu.ts`) with a graphics card or without, as on CI. The dev server is started for
 * it on a port of its own (`PW_PORT`, 3217). Pictures are compared with a tolerance, kept by platform in `browser/__screenshots__`:
 * `npx playwright test --update-snapshots` makes them again after a change meant to be seen
 */
import { existsSync } from 'node:fs'
import { defineConfig, devices } from '@playwright/test'
import { WEBGPU_ARGS } from './browser/webgpu'

/** The dev server's port: `PW_PORT` for a second tree's run beside another's (each reuses a server it finds there) */
const PORT = Number(process.env.PW_PORT ?? 3217)

/**
 * Pictures are compared on a platform that has its own (fonts are drawn a little differently on each): elsewhere, as
 * on a first run on Linux, the rest is tested and the pictures are not, until they are made there
 * (`PICTURES=1 npx playwright test --update-snapshots`, in Playwright's image, then committed)
 */
const pictures = !!process.env.PICTURES || existsSync(`browser/__screenshots__/editor-layout-${process.platform}.png`)

/**
 * The specs that write the project's files through the dev server (maps, the game's data and looks, cinematics,
 * prefabs, what a hot reload takes) or compare pictures: one at a time, in a project of their own run after the rest
 * (`npm run test:browser`), so that no page of another spec takes their files hot or draws beside them. The rest run
 * in projects by area, side by side as `workers` allows: each test's page is a browser context of its own (its own
 * storage, its own drafts), so they share nothing but the dev server's files these leave alone
 */
const SERIAL = [
	'cinematicFiles',
	'cinematicInspect',
	'cinematicPanel',
	'cinematicPreview',
	'cinematicPreviewDraft',
	'cinematicPreviewClose',
	'data',
	'editor',
	'editorCampaign',
	'editorFoliageStyles',
	'editorLanguages',
	'editorHotExtension',
	'editorInspector',
	'editorPanelHistory',
	'editorPanels',
	'editorTemplates',
	'editorVersions',
	'hotFiles',
	'hotReload',
	'launch',
	'prefabs',
	'storage',
	'worker'
]
const serial = new RegExp(`/(${SERIAL.join('|')})\\.spec\\.ts$`)
/** Chromium, with WebGPU drawn in software (`WEBGPU_ARGS`): the same with a graphics card or without */
const chromium = {
	...devices['Desktop Chrome'],
	viewport: { width: 1280, height: 800 },
	launchOptions: { args: WEBGPU_ARGS }
}

export default defineConfig({
	testDir: 'browser',
	globalSetup: './browser/globalIds.ts',
	snapshotPathTemplate: '{testDir}/__screenshots__/{arg}-{platform}{ext}',
	ignoreSnapshots: !pictures,
	timeout: 90_000,
	expect: { timeout: 20_000, toHaveScreenshot: { maxDiffPixelRatio: 0.02, animations: 'disabled' } },
	fullyParallel: false,
	workers: 1,
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
	use: {
		baseURL: `http://localhost:${PORT}`,
		viewport: { width: 1280, height: 800 },
		// what moves in the interface does not (the theme's --vg-motion is 0): a panel is where it is once it is open
		reducedMotion: 'reduce',
		// a failure's trace with its DOM snapshots and no screenshots: the screenshots taken as the page draws in software
		// hold Play here's start (`editor.playState` stays `starting`)
		trace: { mode: 'retain-on-failure', screenshots: false }
	},
	projects: [
		{ name: 'editor', testMatch: /\/(editor|ai)[^/]*\.spec\.ts$/, testIgnore: serial, use: chromium },
		{ name: 'cinematic', testMatch: /\/cinematic[^/]*\.spec\.ts$/, testIgnore: serial, use: chromium },
		{ name: 'game', testIgnore: [serial, /\/(editor|ai|cinematic)[^/]*\.spec\.ts$/], use: chromium },
		{ name: 'serial', testMatch: serial, workers: 1, use: chromium }
	],
	webServer: {
		command: `npx vite --port ${PORT} --strictPort`,
		url: `http://localhost:${PORT}`,
		reuseExistingServer: !process.env.CI,
		// the run's own server writes no `<game>.ids.ts` (B12): nothing to come after the teardown, or to be taken for the project's
		env: { V12_NO_IDS: '1' },
		timeout: 120_000
	}
})
