"""What the dead let go of. As his hand opens, what it held falls by itself: it has a weight and a shape, strikes the ground (and him),
turns over and comes to lie. Worked out here once for each who holds something, and written into his `Death_A` as the way of the slot it
hangs in (a turn and a place), so the client has nothing to know about it"""
import math
import numpy as np
from mathutils import Matrix, Quaternion, Vector

STEP = 8        # steps a frame of the clip's own steps
GRAVITY = 9.81
OPENS = {'handslot.r': .40, 'handslot.l': .30}
LIES = 1.9     # the clip is this long at least: time enough to come to lie

def corners(points, many=44):
	"""The places that say its shape: each the farthest from those there are"""
	p = np.unique(np.round(points, 4), axis=0); out = [int(np.argmax(np.linalg.norm(p - p.mean(0), axis=1)))]; far = np.linalg.norm(p - p[out[0]], axis=1)
	while len(out) < min(many, len(p)): i = int(np.argmax(far)); out.append(i); far = np.minimum(far, np.linalg.norm(p - p[i], axis=1))
	return p[out]

def matrix(q): return np.array(q.to_matrix())

def fall(shape, hands, bodies, dt):
	"""`hands`: where the slot is (place, turn) at every step; `bodies`: what stands in its way at every step, as balls. From the moment it is let go → places and turns"""
	middle = shape.mean(0); rel = shape - middle; (p0, q0), (p1, q1) = hands[0], hands[1]
	at0, at1 = (matrix(q) @ shape.T for q in (q0, q1)); at0 = at0.T + np.array(p0); at1 = at1.T + np.array(p1)
	h = dt / STEP; v = np.clip((at1 - at0) / dt, -2.6, 2.6); now = at1.copy(); out = []
	# (never quite upright: what stands on its point a moment is off its balance)
	lean = np.array((.55, .35, 0)); v = v + np.cross(np.broadcast_to(lean, now.shape), now - now.mean(0))
	for i in range(1, len(hands)):
		for _ in range(STEP):
			was = now.copy(); v[:, 2] -= GRAVITY * h; now = now + v * h
			low = now[:, 2] < .006
			if low.any(): now[low, 2] = .006; now[low, :2] = was[low, :2] + (now[low, :2] - was[low, :2]) * .35
			if i * dt < .9:
				for spot, r in bodies[i]:
					off = now - spot; d = np.linalg.norm(off, axis=1); hit = d < r
					if hit.any(): now[hit] += off[hit] / np.maximum(d[hit], 1e-5)[:, None] * np.minimum(r - d[hit], .010)[:, None]
			# (it keeps its shape: the turn and the place of it nearest to where its corners went)
			c = now.mean(0); U, _, Vt = np.linalg.svd((now - c).T @ rel); R = U @ np.diag((1, 1, np.sign(np.linalg.det(U @ Vt)))) @ Vt
			now = (R @ rel.T).T + c; sink = min(0.0, float(now[:, 2].min())); now[:, 2] -= sink
			v = (now - was) / h * (1 - 1.1 * h); quick = np.linalg.norm(v, axis=1).max()
			if quick > 9: v *= 9 / quick
			# (on the ground, and nearly still: it stays)
			if low.any(): v *= 1 - 2.2 * h
		q = Matrix(R.tolist()).to_quaternion(); out.append((Vector((now.mean(0) - R @ middle).tolist()), q))
	return out

def balls(place):
	"""The one who lies there"""
	out = []
	def rod(a, b, r, n):
		if a in place and b in place: out.extend((np.array(place[a].lerp(place[b], i / max(n - 1, 1))), r) for i in range(n))
	rod('hips', 'chest', .15, 3); rod('chest', 'neck', .15, 2); rod('head', 'head', .13, 1)
	for s in ('.l', '.r'): rod('upperleg' + s, 'lowerleg' + s, .09, 3); rod('lowerleg' + s, 'foot' + s, .07, 3)
	return out

def drop(rig, poses, shapes, dt):
	"""`poses`: (world, place) at every step; `shapes`: slot → the corners of what it holds. → slot → for every step (turn, place) in the hand's own terms, or none"""
	bodies = [balls(place) for _, place in poses]; out = {}
	for slot, shape in shapes.items():
		hand = 'hand' + slot[-2:]; rest = rig.turns[slot]; off = rig[slot] - rig[hand]
		held = [(place[hand] + world[hand] @ off, world[hand] @ rest) for world, place in poses]; free = max(1, round(OPENS[slot] / dt)); way = fall(shape, held[free - 1:], bodies[free - 1:], dt); said = []
		for i, (world, place) in enumerate(poses):
			if i <= free: said.append((rest.copy(), off.copy())); continue
			p, q = way[min(i - free, len(way) - 1)]; back = world[hand].inverted(); said.append((back @ q, back @ (p - place[hand])))
		out[slot] = said
	return out
