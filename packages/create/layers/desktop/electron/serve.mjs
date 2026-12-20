// The built page, answered from a scheme of the app's own: modules, WebAssembly and what the browser keeps all want an
// origin, which a `file:` page has not. Parts of a file where a part is asked (music). No Electron here: the tests run it in Node.
import { readFile } from 'node:fs/promises'
import { extname, join, normalize, sep } from 'node:path'

const TYPES = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript',
	'.mjs': 'text/javascript',
	'.css': 'text/css',
	'.json': 'application/json',
	'.wasm': 'application/wasm',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
	'.webp': 'image/webp',
	'.ktx2': 'image/ktx2',
	'.svg': 'image/svg+xml',
	'.woff2': 'font/woff2',
	'.woff': 'font/woff',
	'.mp3': 'audio/mpeg',
	'.ogg': 'audio/ogg',
	'.wav': 'audio/wav',
	'.glb': 'model/gltf-binary',
	'.gltf': 'model/gltf+json'
}

/**
 * The page's content security policy: its own origin and nothing else, with `blob:` and `data:` for what the client makes
 * in the page (textures, sounds, workers), `'wasm-unsafe-eval'` for WebAssembly (the navigation, the physics) and inline
 * styles (the HUD's). `connect`: addresses besides the app's own, such as a game's server
 */
export const contentPolicy = (connect = []) =>
	[
		"default-src 'self'",
		"script-src 'self' 'wasm-unsafe-eval'",
		"style-src 'self' 'unsafe-inline'",
		"img-src 'self' data: blob:",
		"font-src 'self' data:",
		"media-src 'self' data: blob:",
		"worker-src 'self' blob:",
		`connect-src 'self' blob: data:${connect.map((address) => ` ${address}`).join('')}`,
		"object-src 'none'",
		"base-uri 'none'",
		"frame-src 'none'"
	].join('; ')

/** The answer to a request for a file of the built page in `root`; never a file outside it */
export async function answer(root, request, policy) {
	const { pathname } = new URL(request.url)
	const asked = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).slice(1)
	const path = normalize(join(root, asked))
	if (!path.startsWith(root.endsWith(sep) ? root : root + sep)) return new Response('Not found', { status: 404 })
	let bytes
	try {
		bytes = await readFile(path)
	} catch {
		return new Response('Not found', { status: 404 })
	}
	const headers = {
		'Content-Type': TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream',
		'Accept-Ranges': 'bytes',
		'Content-Security-Policy': policy
	}
	const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? '')
	if (range && (range[1] || range[2])) {
		const start = range[1] ? Number(range[1]) : Math.max(0, bytes.length - Number(range[2]))
		const end = range[1] && range[2] ? Math.min(Number(range[2]), bytes.length - 1) : bytes.length - 1
		if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${bytes.length}` } })
		return new Response(bytes.subarray(start, end + 1), {
			status: 206,
			headers: { ...headers, 'Content-Range': `bytes ${start}-${end}/${bytes.length}` }
		})
	}
	return new Response(bytes, { status: 200, headers })
}
