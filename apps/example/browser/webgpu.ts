/**
 * Chromium, with WebGPU drawn in software: SwiftShader's Vulkan, Dawn's fallback adapter, the same with a graphics card
 * or without, on macOS and on CI's Linux. Headless Chromium has no adapter unless WebGPU is let on
 * (`--enable-unsafe-webgpu`); on Linux with no card the adapter it then finds loses its device at the first frame
 * ("Instance dropped in popErrorScope") unless Vulkan is on and is SwiftShader's (`--enable-features=Vulkan`,
 * `--use-vulkan=swiftshader`), with no surface of its own to present to (headless). The page's compositing stays on
 * ANGLE's SwiftShader. Every project of `playwright.config.ts`, and the specs that launch a browser of their own;
 * the install test's launch is the same (`scripts/install-test/browser.mjs`)
 */
export const WEBGPU_ARGS = [
	'--enable-unsafe-webgpu',
	'--enable-features=Vulkan',
	'--use-vulkan=swiftshader',
	'--use-webgpu-adapter=swiftshader',
	'--disable-vulkan-surface',
	'--use-angle=swiftshader',
	'--enable-unsafe-swiftshader',
	'--ignore-gpu-blocklist'
]
