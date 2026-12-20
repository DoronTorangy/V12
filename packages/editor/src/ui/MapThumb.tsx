import { createSignal, onMount, Show } from 'solid-js'
import { keptMapPicture } from '@v12-engine/client/common'
import { LIST_PICTURE } from '#editor/editor/parts/files'

/**
 * The pictures a list of maps waits for, drawn one after another after it is shown, so that it shows at once with
 * twenty maps: each made where it is asked for and kept by its key (`mapPictureUrl`)
 */
const pictureQueue: (() => Promise<void>)[] = []
let drawing = false
function queuePicture(make: () => Promise<void>): void {
	pictureQueue.push(make)
	if (drawing) return
	drawing = true
	const next = () => {
		const job = pictureQueue.shift()
		if (!job) {
			drawing = false
			return
		}
		// (a map that cannot be read has no picture: the list goes on)
		void job()
			.catch(() => undefined)
			.finally(() => setTimeout(next, 0))
	}
	setTimeout(next, 0)
}

/** A map's picture in a list: the one kept with it, or made once from the map and kept */
export function MapThumb(props: { picture?: string; kept?: string; make?: () => Promise<string | undefined> }) {
	const [made, setMade] = createSignal<string | undefined>(props.picture ?? keptMapPicture(props.kept ?? '', LIST_PICTURE))
	onMount(() => {
		if (made() || !props.make) return
		const make = props.make
		queuePicture(async () => void setMade(await make()))
	})
	return (
		<span class='size-12 flex-none rounded-panel bg-panel-deep' data-map-picture={made() ? 'shown' : 'waiting'}>
			<Show when={made()}>{(url) => <img class='size-12 [image-rendering:pixelated]' src={url()} alt='' />}</Show>
		</span>
	)
}
