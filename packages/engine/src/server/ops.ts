import type { Ratings } from './ratings'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { GameResult } from '#engine/game'
import { type GameKindListing, type GameListing, PROTOCOL_VERSION } from '#engine/session/protocol'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { sameSecret } from './secret'

/*
 * A server to run in production (S58): what the HTTP server the sockets are on answers besides them. An address that
 * says whether it is well (`/health`: 200 while it takes games, 503 once it is stopping, for a load balancer to send
 * no one new) and one with its numbers (`/metrics`: as Prometheus reads them, or as JSON with `?json`)
 */

/**
 * What a game server says of itself: the numbers of `/metrics` (`GameServer.metrics`)
 *
 * @beta
 */
export interface ServerMetrics {
	/** In its lobby, playing, or showing a game that ended */
	phase: 'lobby' | 'game' | 'ended'
	/** It takes no new games: it is stopping, once the running one is over (`close({ drain })`) */
	draining: boolean
	/** Seconds since it started */
	uptime: number
	/** Games running now (0 or 1 for one server), and played to their end since it started */
	games: { running: number; played: number }
	/** Seats held by someone connected, and those watching */
	players: number
	/** Connections watching the game without a seat */
	watching: number
	/** Connections open, seated or not */
	connections: number
	/** Ticks of the simulation stepped since it started, and the seconds they took; how long the last one took */
	ticks: number
	/** Total seconds the simulation ticks have taken since the server started */
	tickSeconds: number
	/** Seconds the most recent tick took */
	lastTickSeconds: number
	/** Rounds of sending everyone what changed, and the seconds they took */
	sends: number
	/** Total seconds the rounds of sending have taken since the server started */
	sendSeconds: number
	/** Bytes sent to those connected now, over the wire */
	bytesSent: number
}

/**
 * Where the addresses are, and who may read the numbers (`GameServerOptions.http`)
 *
 * @beta
 */
export interface ServerHttpOptions {
	/** The address that says whether it is well. `/health` when left out; false for none */
	health?: string | false
	/** The address of its numbers. `/metrics` when left out; false for none */
	metrics?: string | false
	/**
	 * The address of the list of its games, for a page to find one (`GameListing`, JSON, readable from any page). `/games`
	 * when left out; false for none
	 */
	games?: string | false
	/**
	 * The address of the best of each mode (`/ratings?mode=melee&n=10&player=<rated id>`: the top and the player's own
	 * place, JSON, readable from any page), where the server keeps ratings. `/ratings` when left out; false for none @beta
	 */
	ratings?: string | false
	/**
	 * What reading the numbers takes (`Authorization: Bearer <key>`): they say how many play, and when. Anyone who can
	 * reach the address when left out: keep it behind the proxy then
	 */
	metricsKey?: string
}

/** The numbers of a process: its memory */
const memory = () => {
	const { rss, heapUsed } = process.memoryUsage()
	return { rss, heapUsed }
}

/**
 * The numbers of the rooms of a process, in Prometheus's text: each by its room, where there is more than one
 *
 * @internal
 */
export function metricsText(rooms: ReadonlyMap<string, ServerMetrics>): string {
	const lines: string[] = []
	const each = (name: string, help: string, type: 'gauge' | 'counter', value: (metrics: ServerMetrics) => number) => {
		lines.push(`# HELP vg_${name} ${help}`, `# TYPE vg_${name} ${type}`)
		for (const [room, metrics] of rooms) lines.push(`vg_${name}${room ? `{room=${JSON.stringify(room)}}` : ''} ${value(metrics)}`)
	}
	each('up', 'Whether it takes new games: 0 once it is stopping', 'gauge', (m) => (m.draining ? 0 : 1))
	each('games_running', 'Games running now', 'gauge', (m) => m.games.running)
	each('games_played_total', 'Games played to their end', 'counter', (m) => m.games.played)
	each('players', 'Seats held by someone connected', 'gauge', (m) => m.players)
	each('watching', 'Connections watching a game', 'gauge', (m) => m.watching)
	each('connections', 'Connections open', 'gauge', (m) => m.connections)
	each('ticks_total', 'Ticks of the simulation stepped', 'counter', (m) => m.ticks)
	each('tick_seconds_total', 'Seconds the ticks took', 'counter', (m) => round(m.tickSeconds))
	each('last_tick_seconds', 'How long the last tick took', 'gauge', (m) => round(m.lastTickSeconds))
	each('sends_total', 'Rounds of sending what changed', 'counter', (m) => m.sends)
	each('send_seconds_total', 'Seconds the sending took', 'counter', (m) => round(m.sendSeconds))
	each('bytes_sent', 'Bytes sent to those connected now', 'gauge', (m) => m.bytesSent)
	each('uptime_seconds', 'Seconds since it started', 'gauge', (m) => round(m.uptime))
	const { rss, heapUsed } = memory()
	lines.push(
		// which version of the wire it speaks: a deploy of mixed versions shows as two values
		'# HELP vg_protocol_version The version of the wire its players have to speak',
		'# TYPE vg_protocol_version gauge',
		`vg_protocol_version ${PROTOCOL_VERSION}`,
		'# HELP vg_memory_bytes Memory of the process',
		'# TYPE vg_memory_bytes gauge',
		`vg_memory_bytes{kind="rss"} ${rss}`,
		`vg_memory_bytes{kind="heap"} ${heapUsed}`
	)
	return `${lines.join('\n')}\n`
}

const round = (value: number) => Math.round(value * 1e6) / 1e6

/**
 * Answers the health and numbers addresses for the rooms of a process; false for any other request, which goes to
 * what answered it before. `draining` is whether the process takes no new games
 */
export function answerOps(
	request: IncomingMessage,
	response: ServerResponse,
	options: ServerHttpOptions | undefined,
	state: () => { draining: boolean; rooms: ReadonlyMap<string, ServerMetrics> },
	games?: () => { games: GameListing[]; kinds?: GameKindListing[] },
	ratings?: { ratings?: Ratings; modes: readonly string[] }
): boolean {
	const { pathname, searchParams } = new URL(request.url ?? '/', 'http://server')
	const best = options?.ratings ?? '/ratings'
	if (best && ratings?.ratings && pathname === best && (request.method === 'GET' || request.method === 'HEAD')) {
		const mode = searchParams.get('mode') ?? ratings.modes[0] ?? ''
		const count = Math.min(Math.max(Number(searchParams.get('n')) || 10, 1), 100)
		const player = searchParams.get('player')
		const top = ratings.ratings.top?.(mode, count) ?? []
		const own = player ? ratings.ratings.placeOf?.(mode, player) : undefined
		// read by the pages of a game, wherever they are served from; names are what players chose to be seen by
		response.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': '*' })
		response.end(JSON.stringify({ mode, modes: ratings.modes, top, ...(own && { player: own }) }))
		return true
	}
	const health = options?.health ?? '/health'
	const metrics = options?.metrics ?? '/metrics'
	const list = options?.games ?? '/games'
	if (request.method !== 'GET' && request.method !== 'HEAD') return false
	if (list && games && pathname === list) {
		// read by the pages of a game, wherever they are served from
		response.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': '*' })
		response.end(JSON.stringify({ draining: state().draining, ...games() }))
		return true
	}
	if (health && pathname === health) {
		const { draining } = state()
		response.writeHead(draining ? 503 : 200, { 'content-type': 'application/json', 'cache-control': 'no-store' })
		response.end(JSON.stringify({ ok: !draining, draining }))
		return true
	}
	if (metrics && pathname === metrics) {
		if (options?.metricsKey && !sameSecret(request.headers.authorization ?? '', `Bearer ${options.metricsKey}`)) {
			response.writeHead(401, { 'content-type': 'text/plain', 'www-authenticate': 'Bearer' })
			response.end('The numbers take a key\n')
			return true
		}
		const { rooms, draining } = state()
		if (searchParams.has('json')) {
			response.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' })
			response.end(JSON.stringify({ draining, protocol: PROTOCOL_VERSION, memory: memory(), rooms: Object.fromEntries(rooms) }))
		} else {
			response.writeHead(200, { 'content-type': 'text/plain; version=0.0.4', 'cache-control': 'no-store' })
			response.end(metricsText(rooms))
		}
		return true
	}
	return false
}

/** A game's result as a file of its own in `dir` (`GameServerOptions.resultsDir`): by when it ended and its mode */
export async function writeResult(dir: string, result: GameResult): Promise<void> {
	await mkdir(dir, { recursive: true })
	await writeFile(join(dir, `${Date.now()}-${result.mode.replace(/[^\w-]/g, '_')}.json`), JSON.stringify(result, null, 2))
}
