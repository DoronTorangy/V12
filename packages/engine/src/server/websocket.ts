import { errorFields, type Logger, rootLogger } from '#engine/log'
import { createHash } from 'node:crypto'
import { createServer, type IncomingMessage, type Server } from 'node:http'
import type { Duplex } from 'node:stream'
import { constants, createDeflateRaw, type DeflateRaw, inflateRawSync } from 'node:zlib'
import type { Transport } from '#engine/session/remote'

/*
 * WebSockets on Node's own `http`, as much of RFC 6455 as a game needs: the handshake, text messages (in one frame
 * or several), ping and pong, and closing; and compression (`permessage-deflate`, RFC 7692), which browsers ask for
 * on their own. No binary. Each connection is a `Transport`, the same a `loopback` gives: the game server does not
 * know which it talks through
 */

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'
const TEXT = 0x1
const CONTINUATION = 0x0
const CLOSE = 0x8
const PING = 0x9
const PONG = 0xa

/**
 * A connection, with what it came with: the address it was asked at, and who from
 *
 * @beta
 */
export interface Connection extends Transport {
	/** The address the connection was asked at */
	readonly url: string
	/** The network address the connection comes from */
	readonly address: string
	/** Bytes written to it so far, as they go over the wire: compressed, where it is */
	readonly bytesSent: number
	/** Whether what goes over it is compressed (`permessage-deflate`) */
	readonly compressed: boolean
}

/**
 * What `startSocketServer` is started with: the port, the log and the limits and compression of its connections
 *
 * @beta
 */
export interface SocketServerOptions {
	/** Port to listen on: 0 for any free one */
	port: number
	/** Where it says what goes wrong with a connection. The root logger when left out */
	log?: Logger
	/** Characters a message may have at most: a longer one closes the connection. 64 KB when left out */
	maxMessage?: number
	/** Whether to compress what goes over connections whose other end can take it. Yes when left out */
	compress?: boolean
	/**
	 * Seconds a connection may say nothing before it is closed: it is pinged meanwhile, and a browser answers a ping by
	 * itself, so only one that is gone (a machine that vanished without closing) goes. 60 when left out
	 */
	idleTimeout?: number
	/**
	 * Bytes waiting to go out to a connection, at most: one that takes what it is sent too slowly is closed, where it
	 * once queued in the server's memory without end. 16 MB when left out
	 */
	maxBuffered?: number
	/**
	 * Connections open at once, at most: one more is answered `503` and never upgraded (RV38). 1024 when left out
	 *
	 * @beta
	 */
	maxConnections?: number
	/** What answers plain HTTP requests: a page saying what this is, by default */
	onRequest?: Parameters<typeof createServer>[1]
}

/**
 * Where a game server's connections come from (`GameServer.attach`): `onConnection` is told of each one made, `close`
 * closes them all. A socket server, or a room of a port that several share (`GameRooms`)
 *
 * @beta
 */
export interface ConnectionSource {
	/** The port they come in at */
	readonly port: number
	/** Who is told of each connection made: one handler, the last given */
	onConnection(handler: (connection: Connection) => void): void
	/** Closes every connection it made */
	close(): Promise<void>
}

/**
 * A WebSocket server: `onConnection` is told of each connection made. `close` stops it, and closes them all
 *
 * @beta
 */
export interface SocketServer extends ConnectionSource {
	/** The underlying Node HTTP server */
	readonly server: Server
	/** The port it listens on: the one given, or the one it was given for 0 */
	readonly port: number
}

/**
 * Starts a WebSocket server, and resolves once it listens
 *
 * @beta
 */
export function startSocketServer(options: SocketServerOptions): Promise<SocketServer> {
	const maxMessage = options.maxMessage ?? 64 * 1024
	const maxConnections = options.maxConnections ?? 1024
	const limits = { idle: (options.idleTimeout ?? 60) * 1000, buffered: options.maxBuffered ?? 16 * 1024 * 1024 }
	let handler: (connection: Connection) => void = () => {}
	const open = new Set<Duplex>()
	/** Each connection's own check: pinged when quiet, closed when silent too long */
	const sweeps = new Set<() => void>()
	const sweeper = setInterval(
		() => {
			for (const sweep of sweeps) sweep()
		},
		Math.max(Math.min(limits.idle / 3, 20_000), 50)
	)
	sweeper.unref?.()
	const server = createServer(
		options.onRequest ??
			((_request, response) => {
				response.writeHead(426, { 'content-type': 'text/plain' })
				response.end('A game server: connect with a WebSocket\n')
			})
	)
	server.on('upgrade', (request: IncomingMessage, socket: Duplex) => {
		const key = request.headers['sec-websocket-key']
		if (request.headers.upgrade?.toLowerCase() !== 'websocket' || typeof key !== 'string') {
			socket.end('HTTP/1.1 400 Bad Request\r\n\r\n')
			return
		}
		if (open.size >= maxConnections) {
			socket.end('HTTP/1.1 503 Service Unavailable\r\nContent-Length: 0\r\n\r\n')
			return
		}
		const accept = createHash('sha1')
			.update(key + GUID)
			.digest('base64')
		// compressed where the other end asks for it: what it sends us each message on its own, so that taking it in
		// keeps nothing between messages (`client_no_context_takeover`); what we send, against all that went before
		const offered = String(request.headers['sec-websocket-extensions'] ?? '')
		const compressed = (options.compress ?? true) && /(^|,)\s*permessage-deflate\b/.test(offered)
		const extension = compressed ? 'Sec-WebSocket-Extensions: permessage-deflate; client_no_context_takeover\r\n' : ''
		socket.write(
			`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n${extension}\r\n`
		)
		open.add(socket)
		const { connection, sweep } = connectionOf(socket, request, maxMessage, compressed, limits, options.log ?? rootLogger)
		sweeps.add(sweep)
		socket.on('close', () => {
			open.delete(socket)
			sweeps.delete(sweep)
		})
		handler(connection)
	})
	return new Promise((resolve) =>
		server.listen(options.port, () => {
			const address = server.address()
			resolve({
				server,
				port: typeof address === 'object' && address ? address.port : options.port,
				onConnection: (next) => (handler = next),
				close: () =>
					new Promise((done) => {
						clearInterval(sweeper)
						for (const socket of open) socket.destroy()
						server.close(() => done())
					})
			})
		})
	)
}

/** The end every compressed message has, which the wire leaves off (RFC 7692): an empty block of a sync flush */
const SYNC_TAIL = Buffer.from([0x00, 0x00, 0xff, 0xff])
/** Messages shorter than this go as they are: compressing them would save next to nothing */
const COMPRESS_FROM = 64
/** Milliseconds a connection closed from here stays open for the other end's own close, which says it has read everything */
const CLOSE_WAIT = 1000

/** A frame to send: a server's are never masked. `deflated` marks a compressed message (RSV1) */
function frame(opcode: number, payload: Buffer, deflated = false): Buffer {
	const length = payload.length
	const head = length < 126 ? Buffer.alloc(2) : length < 65536 ? Buffer.alloc(4) : Buffer.alloc(10)
	head[0] = 0x80 | (deflated ? 0x40 : 0) | opcode
	if (length < 126) head[1] = length
	else if (length < 65536) {
		head[1] = 126
		head.writeUInt16BE(length, 2)
	} else {
		head[1] = 127
		head.writeBigUInt64BE(BigInt(length), 2)
	}
	return Buffer.concat([head, payload])
}

/**
 * Compresses messages one after another against all the ones before (`permessage-deflate` with context): a delta
 * says much of what the one before it said, which the compressor remembers. In order, as zlib works in the background
 */
class Compressor {
	private readonly deflate: DeflateRaw = createDeflateRaw({ windowBits: 15, memLevel: 8 })
	private readonly chunks: Buffer[] = []
	/** The last message being compressed: the next waits for it, so that they go out in order */
	private queue: Promise<void> = Promise.resolve()
	/** Closed: what is still queued is let go, not written into a stream that is gone */
	private closed = false

	constructor() {
		this.deflate.on('data', (chunk: Buffer) => this.chunks.push(chunk))
	}

	/** Compresses a message, and hands it on when done: in the order they were given */
	compress(message: Buffer, done: (compressed: Buffer) => void): void {
		this.queue = this.queue.then(
			() =>
				new Promise<void>((resolve) => {
					if (this.closed) return resolve()
					this.deflate.write(message)
					this.deflate.flush(constants.Z_SYNC_FLUSH, () => {
						const all = Buffer.concat(this.chunks.splice(0))
						// the flush's empty block is left off the wire, and added back by who takes it in
						done(all.subarray(0, all.length - SYNC_TAIL.length))
						resolve()
					})
				})
		)
	}

	/** Runs once what is being compressed has gone: for what goes as it is, in its turn */
	after(run: () => void): void {
		this.queue = this.queue.then(run)
	}

	close(): void {
		if (this.closed) return
		this.closed = true
		this.deflate.close()
	}
}

function connectionOf(
	socket: Duplex,
	request: IncomingMessage,
	maxMessage: number,
	compressed: boolean,
	limits: { idle: number; buffered: number },
	log: Logger
): { connection: Connection; sweep: () => void } {
	let onMessage: (message: string) => void = () => {}
	let onClose: () => void = () => {}
	let closed = false
	let buffer = Buffer.alloc(0)
	/** The parts of a text message sent in several frames, until its last, and whether it came compressed */
	let parts: Buffer[] = []
	let deflated = false
	let bytesSent = 0
	const compressor = compressed ? new Compressor() : undefined
	/** Whether the close frame has gone: nothing more is written after it */
	let ended = false
	/** When something last came in */
	let heardAt = Date.now()
	const write = (data: Buffer) => {
		if (ended || socket.destroyed) return
		bytesSent += data.length
		socket.write(data)
		// what the other end does not take in piles up here: past the limit, it is let go
		if (socket.writableLength > limits.buffered) {
			log.warn('server', 'a connection took in too slowly, it is closed', { waiting: socket.writableLength, address: request.socket.remoteAddress })
			ended = true
			socket.destroy()
		}
	}

	const shut = () => {
		if (closed) return
		closed = true
		onClose()
	}
	/** Our close has gone, and the other end's is waited for, a moment: what comes in is read for that alone */
	let lingering: ReturnType<typeof setTimeout> | undefined
	const end = () => {
		clearTimeout(lingering)
		lingering = undefined
		socket.end()
	}
	/** `answering`: the other end closed first, and has nothing more to say or to read */
	const close = (code = 1000, answering = false) => {
		if (closed) return
		const payload = Buffer.alloc(2)
		payload.writeUInt16BE(code, 0)
		// what was sent before still goes, before the close: a message being compressed is written once it is done,
		// and a last word ("refused") went nowhere when the close overtook it
		const finish = () => {
			write(frame(CLOSE, payload))
			ended = true
			compressor?.close()
			if (answering || socket.destroyed) return end()
			// the socket is ended once the other end answers with its own close, having read all that came before
			// ours, or after a moment when it does not. Ended at once, what it had not read yet was lost with the
			// connection: a player refused was never told why
			lingering = setTimeout(end, CLOSE_WAIT)
			lingering.unref?.()
		}
		if (compressor) compressor.after(finish)
		else finish()
		shut()
	}

	socket.on('data', (data: Buffer) => {
		// closed, by either side: what still comes in is not read, but for the close that answers ours. Ending the
		// socket only ends what goes out, and a client could otherwise close, and then join and take a seat that
		// nothing would ever free again
		if (closed && !lingering) return
		heardAt = Date.now()
		buffer = Buffer.concat([buffer, data])
		// as many whole frames as have come in
		for (;;) {
			// a frame before may have closed it: what came after it in the same chunk is not read either
			if ((closed && !lingering) || buffer.length < 2) return
			const fin = (buffer[0] & 0x80) !== 0
			// a compressed message says so in its first frame
			const rsv1 = (buffer[0] & 0x40) !== 0
			const opcode = buffer[0] & 0x0f
			const masked = (buffer[1] & 0x80) !== 0
			let length = buffer[1] & 0x7f
			let at = 2
			if (length === 126) {
				if (buffer.length < 4) return
				length = buffer.readUInt16BE(2)
				at = 4
			} else if (length === 127) {
				if (buffer.length < 10) return
				const long = buffer.readBigUInt64BE(2)
				if (long > BigInt(maxMessage)) return closed ? end() : close(1009)
				length = Number(long)
				at = 10
			}
			// a client's frames are always masked
			// (waiting for its close, a frame that is not right ends the wait)
			if (!masked) return closed ? end() : close(1002)
			if (length > maxMessage) return closed ? end() : close(1009)
			if (buffer.length < at + 4 + length) return
			const mask = buffer.subarray(at, at + 4)
			const payload = Buffer.from(buffer.subarray(at + 4, at + 4 + length))
			for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3]
			buffer = buffer.subarray(at + 4 + length)

			// closed from here, and waiting: only the other end's close is looked for
			if (closed) {
				if (opcode === CLOSE) return end()
				continue
			}
			if (opcode === TEXT || opcode === CONTINUATION) {
				if (opcode === TEXT) deflated = rsv1 && compressed
				parts.push(payload)
				if (parts.reduce((sum, part) => sum + part.length, 0) > maxMessage) return close(1009)
				if (!fin) continue
				let data = Buffer.concat(parts)
				parts = []
				if (deflated) {
					try {
						// each on its own, as agreed: and no bigger than a message may be, whatever it says it is
						// it ends at a sync flush, not at a last block: that is where inflating stops, not an error
						data = inflateRawSync(Buffer.concat([data, SYNC_TAIL]), { maxOutputLength: maxMessage, finishFlush: constants.Z_SYNC_FLUSH })
					} catch {
						return close(1009)
					}
				}
				// what the server does with a message is its own business, but it is never a reason for the process to
				// go: whatever is thrown closes this connection alone (1011, the server could not go on with it)
				try {
					onMessage(data.toString('utf8'))
				} catch (error) {
					log.error('server', 'a message could not be handled, the connection is closed', {
						error: errorFields(error),
						address: request.socket.remoteAddress
					})
					return close(1011)
				}
			} else if (opcode === PING) write(frame(PONG, payload))
			else if (opcode === CLOSE) return close(1000, true)
			// pongs, and binary, which a game here never sends, are let be
		}
	})
	// gone from the other side: nothing can be written any more
	const gone = () => {
		clearTimeout(lingering)
		lingering = undefined
		ended = true
		compressor?.close()
		shut()
	}
	socket.on('close', gone)
	socket.on('error', gone)

	const connection: Connection = {
		url: request.url ?? '/',
		address: request.socket.remoteAddress ?? '',
		compressed,
		get bytesSent() {
			return bytesSent
		},
		send(message) {
			if (closed) return
			const data = Buffer.from(message, 'utf8')
			if (!compressor || data.length < COMPRESS_FROM) {
				// what is short goes as it is, though it waits for what is being compressed before it
				if (compressor) compressor.after(() => write(frame(TEXT, data)))
				else write(frame(TEXT, data))
				return
			}
			compressor.compress(data, (deflatedData) => write(frame(TEXT, deflatedData, true)))
		},
		onMessage(next) {
			onMessage = next
		},
		onClose(next) {
			onClose = next
		},
		close: () => close()
	}
	/** Pings a connection that has been quiet, and closes one that has said nothing for longer than it may */
	const sweep = () => {
		if (closed) return
		const quiet = Date.now() - heardAt
		if (quiet > limits.idle) return close(1001)
		if (quiet > limits.idle / 3) write(frame(PING, Buffer.alloc(0)))
	}
	return { connection, sweep }
}
