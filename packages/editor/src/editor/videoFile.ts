import type { FilmSink } from '@v12-engine/client'

/** A video being written: closed once it is whole, which hands it over */
export interface VideoFile extends FilmSink {
	close(): Promise<void>
}

/** The browser's own file dialog, where it has one (Chromium's; not in TypeScript's DOM yet) */
type SavePicker = (options: {
	suggestedName: string
	types: { description: string; accept: Record<string, string[]> }[]
}) => Promise<{ createWritable(): Promise<FileSystemWritableFileStream> }>

/**
 * A video's file: one the maker of it picks, written to as it comes, or else kept in memory and downloaded at its end. Refused where the
 * dialog is put away. To be asked for in a click: a browser opens its dialog for nothing else
 */
export async function videoFile(name: string): Promise<VideoFile> {
	const pick = (globalThis as { showSaveFilePicker?: SavePicker }).showSaveFilePicker
	if (pick) {
		const picked = await pick({ suggestedName: name, types: [{ description: 'MP4 video', accept: { 'video/mp4': ['.mp4'] } }] })
		const stream = await picked.createWritable()
		return {
			async write(bytes, at) {
				// (from the start again: what was written was the cinematic getting ready)
				if (at === 0) await stream.truncate(0)
				await stream.write({ type: 'write', position: at, data: bytes as Uint8Array<ArrayBuffer> })
			},
			close: () => stream.close()
		}
	}
	const parts = new Map<number, Uint8Array>()
	return {
		write(bytes, at) {
			if (at === 0) parts.clear()
			parts.set(at, bytes)
		},
		async close() {
			const file = new Uint8Array(Math.max(...[...parts].map(([at, bytes]) => at + bytes.byteLength)))
			for (const [at, bytes] of parts) file.set(bytes, at)
			const url = URL.createObjectURL(new Blob([file], { type: 'video/mp4' }))
			const link = document.createElement('a')
			link.href = url
			link.download = name
			link.click()
			setTimeout(() => URL.revokeObjectURL(url), 1000)
		}
	}
}
