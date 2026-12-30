"""
Makes the folk (`public/models/folk`): each a GLB with its clips and a picture painted card by card, and what they hold, a file each:

  blender --background --factory-startup --python packages/folk/art/build.py -- [shoalguard … | brinehold | town | gear | all] [gather]

With each its states beside it (`states.py`: `shoalguard.unburied.glb`), the remains of it, and what is said of it.

Then their lighter levels (`npm run lod -- packages/folk/public/models/folk/shoalguard.glb …`; what they hold needs none, the client
draws it as it is). What each holds, when its blows land and how fast its walk goes is kept in `src/folk.json` (`gather`).
"""
import importlib, json, os, sys, tempfile
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.dont_write_bytecode = True
import bpy
import numpy as np
import fallen, gear, gravekeepers, muzzle, remains, riders, states, townsfolk, unburied, wounded  # noqa: F401 (some add their states)
from model import OUT
from dress import said_twice

RACES = ('brinehold', 'coldforge', 'windhollow', 'mothveil', 'dreadmarrow')
BIGGER = 1.14
SAID = os.path.join(os.environ.get('FOLK_WORK') or tempfile.gettempdir(), 'v12-folk-said')

def said(name, what):
	"""(one small file each, so several Blenders can make them at once; `gather` puts them together)"""
	os.makedirs(SAID, exist_ok=True)
	with open(os.path.join(SAID, name + '.json'), 'w') as f: json.dump(what, f)

def gather():
	all_ = {'folk': {}, 'gear': {}, 'town': {}}
	for file in sorted(os.listdir(SAID)):
		if not os.path.exists(os.path.join(OUT, file[:-5] + '.glb')): continue
		with open(os.path.join(SAID, file)) as f: what = json.load(f)
		all_[what.pop('kind')][file[:-5]] = what
	with open(os.path.join(HERE, '..', 'src', 'folk.json'), 'w') as f: f.write(json.dumps(all_, indent='\t', ensure_ascii=False) + '\n')

def lets_go(m):
	"""What is in his hands as he dies falls out of them (`fallen`)"""
	hands = {at: g for g, at in m.held if at.startswith('handslot')}
	for clip in m.clips:
		if clip.name.startswith('Death') and hands: clip.long = max(clip.long, fallen.LIES); clip.drops = {at: fallen.corners(np.concatenate([p['p'] for p in gear.make(g).pieces]) * BIGGER) for at, g in hands.items()}

def person(race, name, make, kind='folk'):
	m = said_twice(make); m.paint(); lets_go(m)
	for clip in m.clips: clip.bake(m.actor)
	m.write(); clips = {}
	# (nobody is to look on the bones of the townsfolk)
	if kind == 'folk' or getattr(m, 'mount', None): remains.of(m).write()
	second = states.of(m, None if kind == 'folk' else townsfolk.STATES)
	for state in second.values():
		state.write()
	for c in m.clips:
		marks = [{'name': k, 'at': round(t, 3)} for k, t in c.marks or ([('hit', c.hit)] if c.hit else [])]
		clips[c.name] = {'seconds': round(c.long, 3), **({'marks': marks} if marks else {}), **({'stride': round(c.speed, 2)} if c.speed else {})}
	said(name, dict(kind=kind, race=race, about=' '.join((make.__doc__ or '').split()), height=round(max(float(p['p'][:, 2].max()) for p in m.pieces), 2), triangles=m.triangles, **({'muzzle': muzzle.of_person(m)} if muzzle.of_person(m) else {}), hold=[{'src': g, 'at': at} for g, at in m.held], **({'states': sorted(second)} if second else {}), clips=clips))

def thing(name):
	m = gear.make(name)
	# (what is held is a little too big for them: it is what they are known by from far away)
	if not name.endswith(('_shot', '_quiver')): m.pieces = [dict(p, p=p['p'] * BIGGER) for p in m.pieces]
	tip = muzzle.of_gear(m); m.paint(); m.write(); said(name, dict(kind='gear', triangles=m.triangles, team=bool(m.teamed), long=round(max(float(p['p'][:, 2].max()) for p in m.pieces), 2), **({'tip': tip} if tip else {})))

if __name__ == '__main__':
	bpy.ops.wm.read_factory_settings(use_empty=True); wanted = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['all']
	for race in RACES:
		for name, make in importlib.import_module(race).people.items():
			if {name, race, 'all'} & set(wanted): person(race, name, make)
	# (who rides, and the horse alone, which fights as little as the townsfolk)
	for name, make in riders.people.items():
		if {name, 'riders', 'windhollow', 'all'} & set(wanted): person('windhollow', name, make, 'town' if name == 'steppehorse' else 'folk')
	for name, (race, make) in townsfolk.people.items():
		if {name, 'town', 'all'} & set(wanted): person(race, name, make, 'town')
	for name in gear.makers:
		if {name, 'gear', 'all'} & set(wanted): thing(name)
	if {'gather', 'all'} & set(wanted): gather()
