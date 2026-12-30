"""Where what each shoots leaves from (`folk.json`: `muzzle`): the mouth of a barrel, the tip of a staff, a beak. A joint and how far from
it, in the model's own axes (Y up), as the client's points are (`ModelDef.points`): every joint but the hands' slots rests unturned"""
import numpy as np

def gl(p): return [round(float(v), 3) for v in (p[0], p[2], -p[1])]
def far_end(p, way, deep=.05): d = p @ (np.asarray(way, 'f8') / np.linalg.norm(way)); q = p[d > d.max() - deep]; return (q.min(0) + q.max(0)) / 2

# what is held: the way its end is, from the grip
HELD = dict(harpoon_gun=(1, 0, 0), hawk_rifle=(1, 0, 0), slag_scatter=(1, 0, 0), dragon_mortar=(1, 0, 0), tolling_bell=(0, 0, 1), kiln_paddle=(0, 0, 1), pearl_staff=(0, 0, 1), ember_staff=(0, 0, 1), wind_staff=(0, 0, 1), lamp_staff=(0, 0, 1), fathom_hook=(0, 0, 1), fire_censer=(0, 0, 1), gale_fan=(0, 0, 1), storm_crook=(0, 0, 1), looking_sceptre=(0, 0, 1), dream_spindle=(0, 0, 1), marrow_needle=(0, 0, 1), vow_cleaver=(0, 0, 1))
def of_gear(m): way = HELD.get(m.name); return gl(far_end(np.concatenate([q['p'] for q in m.pieces]), way, .10)) if way else None

# what is its own: which joint's part, and the way its end is (None: its middle)
OWN = dict(conchbreaker=('barrel', (0, -.7, .7)), kilnhurler=('arm', (0, 1, -.1)), boltwain=('bow', (0, -1, 0)), sporelobber=('shell', (0, 0, 1)), slagdrifter=('pot', (0, 0, -1)), lullwing=('lamp.3', None), stormroc=('head', (0, -1, 0)), brinewing=('head', (0, -1, 0)), embermaw=('head', (0, -1, 0)), spitejaw=('head', (0, -1, 0)), skinwing=('head', (0, -1, 0)), painchoir=('head', (0, -1, .2)))
def of_person(m):
	if m.name not in OWN: return None
	joint, way = OWN[m.name]; i = m.rig.names.index(joint); mine = np.concatenate([q['p'][m.weights(q)[:, i] > .6] for q in m.pieces if (m.weights(q)[:, i] > .6).any()] or [np.zeros((0, 3))])
	at = np.array(m.rig[joint]) if not len(mine) else mine.mean(0) if way is None else far_end(mine, way, .12); return {'at': joint, 'offset': gl(at - np.array(m.rig[joint]))}
