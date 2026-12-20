/** The runtime's own base64 of bytes, where it has it (`Uint8Array.prototype.toBase64`, `Uint8Array.fromBase64`): the same text, ten times quicker */
const native = Uint8Array as unknown as { prototype: { toBase64?: () => string }; fromBase64?: (text: string) => Uint8Array }

/** Bytes as text that survives JSON: base64 */
export function packBytes(bytes: Uint8Array): string {
	// (a game's save as it is played: the replay's checkpoint of a minute's game, in a tick)
	if (native.prototype.toBase64) return (bytes as unknown as { toBase64(): string }).toBase64()
	let text = ''
	for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
	return btoa(text)
}

/** Bytes back from `packBytes`. Undefined when there are not `length` of them */
export function unpackBytes(text: string, length: number): Uint8Array | undefined {
	if (native.fromBase64) {
		let bytes: Uint8Array | undefined
		try {
			bytes = native.fromBase64(text)
		} catch {
			// (what it refuses is read as `atob` reads it, and refused as it is)
		}
		if (bytes) return bytes.length === length ? bytes : undefined
	}
	const binary = atob(text)
	if (binary.length !== length) return undefined
	const bytes = new Uint8Array(length)
	for (let i = 0; i < length; i++) bytes[i] = binary.charCodeAt(i)
	return bytes
}

/** The bytes of numbers kept in a typed array, as text, see `packBytes` */
export const packArray = (array: Float32Array | Int32Array | Uint8Array) =>
	packBytes(new Uint8Array(array.buffer, array.byteOffset, array.byteLength))
