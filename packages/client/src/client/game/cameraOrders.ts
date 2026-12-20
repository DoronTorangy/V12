import type { Ease } from '../viewTimers'
import type { RtsCamera } from '../../lite/camera/RtsCamera'
import type { SeatCamera, SessionEventOf } from '@v12-engine/engine'

/**
 * What the rules say of this player's camera (`cameraFor`), put to the camera: a pan and a shake as they are told, and
 * what lasts as the snapshots say it. Only a change is put to it, so what code does to the camera between stays
 */
export class CameraOrders {
	/** What the rules last said that lasts */
	private last: SeatCamera | undefined
	/** The bounds the game had before the rules said any, which they go back to */
	private own: RtsCamera['bounds']
	private ruled = false

	constructor(
		private readonly camera: Pick<RtsCamera, 'bounds' | 'focus' | 'panTo' | 'shake' | 'lock' | 'free'>,
		/** The ease of a name: the game's own among them */
		private readonly easeOf: (name: string | undefined) => Ease
	) {}

	heard({ pan, shake }: SessionEventOf<'camera'>): void {
		const { camera } = this
		if (pan) camera.panTo(pan, pan.seconds ?? 1, pan.ease ? this.easeOf(pan.ease) : undefined)
		if (shake) camera.shake(shake.x ?? camera.focus.x, shake.z ?? camera.focus.z, shake.strength)
	}

	told(seat: SeatCamera | undefined): void {
		const before = this.last
		// the same objects where nothing changed, and always where the rules never said any
		if (seat === before) return
		this.last = seat
		const { camera } = this
		if (!same(seat?.bounds, before?.bounds)) {
			if (!this.ruled) {
				this.ruled = true
				this.own = camera.bounds
			}
			camera.bounds = seat?.bounds ?? this.own
		}
		if (!same(seat?.lock, before?.lock)) {
			if (seat?.lock) camera.lock(seat.lock)
			else camera.free()
		}
	}
}

const same = (a: SeatCamera['lock'], b: SeatCamera['lock']): boolean =>
	a === b || (!!a && !!b && a.minX === b.minX && a.minZ === b.minZ && a.maxX === b.maxX && a.maxZ === b.maxZ)
