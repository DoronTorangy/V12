import { createSignal, onCleanup, Show } from 'solid-js'
import type { EditorClient } from '#editor/editor/EditorClient'
import { MEDIA_FILE_TYPES, type MediaKind, mediaOptions, mediaUrl } from '#editor/editor/assets/media'
import { assetDrop } from './assetDrop'
import { iconButton } from './shared'
import { Icon } from './icons'
import { Button, pickFiles, SearchSelect } from '@v12-engine/client/kit'

/*
 * A field that names a file of the game's (a sound, a music track, a video): the files there are in a list to find one
 * in, a name typed kept as it is (a file to come), an Upload that takes a file of the player's into the game's files
 * where its kind goes and names it, a file of the Assets panel dropped on it, and ▶ to hear it (a video: to see it under
 * the field). What the Inspector draws a lane's field of `kind: 'sound'`, `'music'` or `'video'` with
 */

/**
 * What the field reaches of the editor
 *
 * @beta
 */
export type AssetNameHost = Pick<EditorClient, 'assets' | 'assetIndex' | 'pack' | 'changes' | 'importMedia' | 'say'>

/** What a field of the kind is said to be, in a sentence's middle */
const WHAT: Record<MediaKind, string> = { sound: 'a sound', music: 'a music track', video: 'a video' }
/** What files of the kind are, for the Upload's tooltip */
const FILES: Record<MediaKind, string> = { sound: 'an MP3', music: 'an MP3', video: 'an MP4 or a WebM' }

/** The one file heard now, of every field's ▶: another stops it */
let playing: { audio: HTMLAudioElement; stop: () => void } | undefined

/**
 * A field naming a file of the game's: see the top of this file. `value` the name it gives (none: nothing yet),
 * `onValue` a name picked, typed, uploaded or dropped (nothing for none, where it is `optional`)
 *
 * @internal
 */
export function AssetNameField(props: {
	editor: AssetNameHost
	kind: MediaKind
	value: string | undefined
	label: string
	optional?: boolean
	mixed?: boolean
	onValue: (name: string | undefined) => void
}) {
	const [busy, setBusy] = createSignal(false)
	const [heard, setHeard] = createSignal(false)
	const options = () => (props.editor.changes.of('assets', 'map'), mediaOptions(props.editor, props.kind, props.value))
	const upload = async () => {
		const [file] = await pickFiles({ accept: MEDIA_FILE_TYPES[props.kind] })
		if (!file) return
		setBusy(true)
		try {
			const taken = await props.editor.importMedia(file, props.kind)
			if (taken.ok) props.onValue(taken.value)
			else props.editor.say(taken.why)
		} finally {
			setBusy(false)
		}
	}
	const stop = () => {
		if (playing?.stop === stop) {
			playing.audio.pause()
			playing = undefined
		}
		setHeard(false)
	}
	const listen = () => {
		if (heard()) return stop()
		const name = props.value
		if (!name) return
		// a video is seen under the field, with its own controls
		if (props.kind === 'video') return setHeard(true)
		playing?.stop()
		const audio = new Audio(mediaUrl(props.editor, props.kind, name))
		playing = { audio, stop }
		audio.onended = stop
		setHeard(true)
		audio.play().catch(() => {
			stop()
			props.editor.say(
				`${name} could not be played: the game has no such ${props.kind === 'music' ? 'track' : 'sound'}, or the page may not play sound yet`
			)
		})
	}
	onCleanup(() => heard() && stop())
	return (
		<div
			class='flex min-w-0 flex-1 flex-wrap items-center gap-1'
			data-asset-name={props.kind}
			{...assetDrop([props.kind], (name) => props.onValue(name))}
		>
			<SearchSelect
				size='sm'
				class='min-w-0 flex-1'
				aria-label={props.label}
				value={props.value ?? ''}
				none={props.optional ? 'None' : undefined}
				placeholder={props.mixed ? 'mixed' : `${WHAT[props.kind][0].toUpperCase()}${WHAT[props.kind].slice(1)} of the game’s, by its name`}
				free='A file to come'
				options={options()}
				onValue={(name) => props.onValue(name || undefined)}
			/>
			<Show when={props.value}>
				<Button
					variant='bare'
					class={iconButton}
					aria-label={heard() ? `Stop ${props.value}` : `${props.kind === 'video' ? 'See' : 'Hear'} ${props.value}`}
					tip={heard() ? 'Stop it' : props.kind === 'video' ? 'See it here' : 'Hear it'}
					onClick={listen}
					data-asset-listen
				>
					<Icon name={heard() ? 'stop' : 'play'} size={13} />
				</Button>
			</Show>
			<Button
				variant='bare'
				class={iconButton}
				aria-label={`Upload ${WHAT[props.kind]}`}
				tip={`Upload ${WHAT[props.kind]} (${FILES[props.kind]}) into the game’s files, and name it here. A file of the Assets panel can be dropped here too`}
				disabled={busy()}
				onClick={() => void upload()}
				data-asset-upload
			>
				<Icon name='import' size={13} />
			</Button>
			<Show when={props.kind === 'video' && heard() && props.value}>
				{(name) => (
					<video
						class='basis-full rounded-sm bg-black'
						src={mediaUrl(props.editor, 'video', name())}
						controls
						autoplay
						onError={() => props.editor.say(`${name()} could not be played: the game has no such video, or the browser plays no file of its kind`)}
						data-asset-seen
					/>
				)}
			</Show>
		</div>
	)
}
