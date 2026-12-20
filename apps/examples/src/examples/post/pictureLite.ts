/**
 * The picture's settings as the post-processing examples change them (`client.picture`): a face over the renderer's
 * look of the picture (`LiteWorldView.picture`), said to `./looks.ts` by `../common/drawnLite.ts`. The look (tone,
 * exposure, contrast, saturation, tint, vignette, bloom, sharpening, occlusion) is put on as it is said; the lens (`cinematic`: depth of field, grain, the colours split)
 * and passes of our own (`addPass`, `passes`) are the lite client's own picture's; what that renderer does not have
 * yet is kept, so that it reads back what was set, and said once (the choice of anti-aliasing and of the occlusion's
 * quality)
 */
import type { GameClientApi, MapPictureLook } from '@v12-engine/client'

/** What of the lite client this reads: its world's picture, and its log */
interface LiteClient {
	world: { picture: { look: MapPictureLook } }
	log: { warn(source: string, message: string): void }
}

const faces = new WeakMap<object, GameClientApi['picture']>()
const said = new Set<string>()

/** The face of a client's picture: made once a client */
export function litePicture(client: GameClientApi): GameClientApi['picture'] {
	const lite = client as unknown as LiteClient
	const made = faces.get(client)
	if (made) return made
	const own = client.picture
	const kept: Record<string, unknown> = { antialias: 'taa', occlusion: 'high', resolve: (path: string) => path }
	const notYet = (what: string) => {
		if (said.has(what)) return
		said.add(what)
		lite.log.warn('examples', `picture.${what}: kept, not drawn on the lite renderer yet`)
	}
	const face = {
		get look() {
			return lite.world.picture.look
		},
		set look(look: MapPictureLook) {
			lite.world.picture.look = look
		},
		/** The look as it is put on: the game's here (the map's and the zones' are the world's, laid over it each frame) */
		get now() {
			return lite.world.picture.look
		},
		/** The renderer's chain of passes after the view, always made on this renderer  */
		get pipeline() {
			return lite.world.picture
		},
		// the lens and our passes: the lite client's own picture's
		get cinematic() {
			return own.cinematic
		},
		set cinematic(say) {
			own.cinematic = say
		},
		get passes() {
			return own.passes
		},
		addPass: (...args: Parameters<GameClientApi['picture']['addPass']>) => own.addPass(...args)
	} as Record<string, unknown>
	for (const key of ['antialias', 'occlusion', 'resolve'])
		Object.defineProperty(face, key, {
			get: () => kept[key],
			set: (value) => {
				if (key !== 'resolve') notYet(key)
				kept[key] = value
			}
		})
	const picture = face as unknown as GameClientApi['picture']
	faces.set(client, picture)
	return picture
}
