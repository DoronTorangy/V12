/*
 * The example's service worker: the page works with no network once it has been visited. It keeps every file of the
 * build (the pages, the code, the models, the sounds, the maps) the first time, and answers from what it kept after.
 *
 * `scripts/offline.ts` writes it into the build as `sw.js`, with two lines before this one: `VERSION` (a hash of the
 * list) and `FILES` (each file of the build by its path from where the app is served, with a hash of what is in it).
 * It is the example's, and a game's own to copy: the library has none, as what to keep and when to take a new
 * version are a game's to say.
 *
 * A new build is a new worker: it keeps the files that changed (those that did not are taken from the build before,
 * not asked for again), and waits for the pages of the old one to be closed, so that a game being played is never
 * half of one version and half of another. A page that does not want to wait tells it `update`
 */

/* global VERSION, FILES */

/** The caches of this app are named with it, so that those of the builds before are known and thrown away */
const PREFIX = 'game-'
const CACHE = `${PREFIX}${VERSION}`
/** What a cache holds, kept in it: the list it was made from, for the build after to compare with */
const LIST = '__files.json'
/** How many files are asked for at a time */
const AT_ONCE = 8

/** Where a file of the list is, as an address */
const addressOf = (path) => new URL(path, self.registration.scope).href

/** The file of the list an address asks for, if it is one: what comes after `?` is the page's own business */
function fileOf(address) {
	const url = new URL(address)
	const scope = new URL(self.registration.scope)
	if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return undefined
	const path = decodeURIComponent(url.pathname.slice(scope.pathname.length)) || 'index.html'
	return path in FILES ? path : undefined
}

/** The cache of the build before, and its list, if there is one */
async function before() {
	for (const name of await caches.keys()) {
		if (!name.startsWith(PREFIX) || name === CACHE) continue
		const cache = await caches.open(name)
		const list = await cache.match(addressOf(LIST))
		if (list) return { cache, files: await list.json() }
	}
	return undefined
}

async function keepFile(cache, old, path) {
	const address = addressOf(path)
	// kept already: an install that failed halfway goes on from where it was
	if (await cache.match(address)) return
	if (old && old.files[path] === FILES[path]) {
		const kept = await old.cache.match(address)
		if (kept) return cache.put(address, kept)
	}
	const response = await fetch(address, { cache: 'no-cache' })
	if (!response.ok) throw new Error(`offline: ${path} answered ${response.status}`)
	// a page answered after a redirect cannot be given to a navigation: kept as a plain answer
	const plain = response.redirected
		? new Response(response.body, { status: response.status, statusText: response.statusText, headers: response.headers })
		: response
	return cache.put(address, plain)
}

async function install() {
	const cache = await caches.open(CACHE)
	const old = await before()
	const paths = Object.keys(FILES)
	let next = 0
	const worker = async () => {
		while (next < paths.length) await keepFile(cache, old, paths[next++])
	}
	// any file that cannot be kept fails the install: a game with a model missing is not one to play with no network
	await Promise.all(Array.from({ length: AT_ONCE }, worker))
	await cache.put(addressOf(LIST), new Response(JSON.stringify(FILES), { headers: { 'Content-Type': 'application/json' } }))
}

async function activate() {
	for (const name of await caches.keys()) {
		if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name)
	}
	// the page that installed it is answered by it from now on, with no need to load again
	await self.clients.claim()
}

/**
 * A part of a kept file, for whoever asks for one (`Range`: music played by an `<audio>`, which some browsers only
 * play from an answer in parts)
 */
async function partOf(request, kept) {
	const asked = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? '')
	if (!asked || (asked[1] === '' && asked[2] === '')) return kept
	const data = await kept.arrayBuffer()
	const size = data.byteLength
	// `bytes=-500` is the last 500
	const start = asked[1] === '' ? Math.max(0, size - Number(asked[2])) : Number(asked[1])
	const end = asked[1] === '' || asked[2] === '' ? size - 1 : Math.min(Number(asked[2]), size - 1)
	if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } })
	const headers = new Headers(kept.headers)
	headers.set('Content-Range', `bytes ${start}-${end}/${size}`)
	headers.set('Content-Length', String(end - start + 1))
	return new Response(data.slice(start, end + 1), { status: 206, statusText: 'Partial Content', headers })
}

/** The answer to a request for a file of the build: what was kept, and the network only where nothing was */
function answerTo(request) {
	if (request.method !== 'GET') return undefined
	const path = fileOf(request.url)
	// anything else is not this worker's: a game server, the map editor's files, another site
	if (path === undefined) return undefined
	return caches
		.open(CACHE)
		.then((cache) => cache.match(addressOf(path)))
		.then((kept) => (kept ? partOf(request, kept) : fetch(request)))
}

self.addEventListener('install', (event) => event.waitUntil(install()))
self.addEventListener('activate', (event) => event.waitUntil(activate()))
self.addEventListener('fetch', (event) => {
	const answer = answerTo(event.request)
	if (answer) event.respondWith(answer)
})
self.addEventListener('message', (event) => {
	// a page that takes the new version now, where it would wait for the old one's pages to be closed
	if (event.data === 'update') void self.skipWaiting()
})
