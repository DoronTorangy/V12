import { createMemo, Show } from 'solid-js'
import type { LaneDef, LaneItem } from '@v12-engine/client'
import type { EditorClient } from '#editor/editor/EditorClient'
import { mediaUrl } from '#editor/editor/assets/media'
import { type Waveform, waveforms } from '#editor/editor/waveforms'

/*
 * A clip's sound on the timeline (CN38): the waveform of the file its lane says it plays (`LaneEditor.media`), under its
 * label, as long as the file is at the timeline's zoom and from where in it the clip starts; and how long a clip that
 * does not say is drawn, the file's length. The file is decoded once for the page (`waveforms`); a zoom only stretches
 * the path drawn
 */

/**
 * The waveform of the file an item plays, from where it starts in it, once decoded (read again in Solid as it comes):
 * nothing for an item that plays none, or a file that does not decode
 *
 * @internal
 */
export function clipWaveform(
	editor: Pick<EditorClient, 'assets'>,
	lane: LaneDef | undefined,
	item: LaneItem
): (Waveform & { from: number }) | undefined {
	const media = lane?.editor?.media?.(item as never)
	if (!media?.name) return undefined
	const wave = waveforms.waveform(mediaUrl(editor, media.kind, media.name), media.kind === 'video')
	return wave && { ...wave, from: Math.max(media.from ?? 0, 0) }
}

/**
 * How long a clip that does not say how long it lasts is drawn: what is left of its file from where it starts, once
 * known. Nothing for one that says, or plays none
 *
 * @internal
 */
export function heardLength(editor: Pick<EditorClient, 'assets'>, lane: LaneDef | undefined, item: LaneItem): number | undefined {
	const wave = clipWaveform(editor, lane, item)
	return wave && wave.duration > wave.from ? wave.duration - wave.from : undefined
}

/**
 * The waveform drawn on a clip, at the timeline's pixels a second (`pps`)
 *
 * @internal
 */
export function ClipWaveform(props: { editor: Pick<EditorClient, 'assets'>; lane: LaneDef | undefined; item: LaneItem; pps: number }) {
	const wave = createMemo(() => clipWaveform(props.editor, props.lane, props.item))
	return (
		<Show when={wave()?.path ? wave() : undefined}>
			{(drawn) => (
				<svg
					class='pointer-events-none absolute top-0 h-full text-black/25'
					style={{ left: `${-drawn().from * props.pps}px`, width: `${drawn().duration * props.pps}px` }}
					viewBox={`0 -1 ${drawn().buckets} 2`}
					preserveAspectRatio='none'
					aria-hidden='true'
					data-waveform
				>
					<path d={drawn().path} fill='currentColor' />
				</svg>
			)}
		</Show>
	)
}
