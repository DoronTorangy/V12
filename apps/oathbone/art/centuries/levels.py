"""
The lighter copies of what shines (`land.py`): the tool for them (`npm run lod`) keeps every corner of a part that gives light, and rock with fire in its
cracks is one part. Here it is given copies that say nothing of light: a level is drawn with its full model's materials, by their names

  python3 apps/oathbone/art/centuries/levels.py <model.glb …>      then move on: what does not shine is made in the same go
"""
import glob
import json
import os
import shutil
import struct
import subprocess
import sys
import tempfile

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', '..'))


def unlit(path, out):
	with open(path, 'rb') as file:
		data = file.read()
	long = struct.unpack('<I', data[12:16])[0]
	said = json.loads(data[20 : 20 + long])
	for material in said['materials']:
		material.pop('emissiveFactor', None)
		material.pop('emissiveTexture', None)
	text = json.dumps(said, separators=(',', ':')).encode()
	text += b' ' * (-len(text) % 4)
	rest = data[20 + long :]
	with open(out, 'wb') as file:
		file.write(struct.pack('<4sII', b'glTF', 2, 20 + len(text) + len(rest)) + struct.pack('<I4s', len(text), b'JSON') + text + rest)


def main(paths):
	with tempfile.TemporaryDirectory() as folder:
		for path in paths:
			unlit(path, os.path.join(folder, os.path.basename(path)))
			for picture in glob.glob(os.path.join(os.path.dirname(path), 'land_*.webp')):
				if not os.path.exists(os.path.join(folder, os.path.basename(picture))):
					shutil.copy(picture, folder)
		made = subprocess.run(['node', os.path.join(ROOT, 'packages', 'assets', 'scripts', 'lod.mjs'), folder], cwd=ROOT, capture_output=True, text=True)
		print('\n'.join(line.replace(folder + '/', '') for line in made.stdout.splitlines() if '→' in line), made.stderr[-2000:])
		for path in paths:
			stem = path[:-4]
			for old in glob.glob(stem + '.lod*.glb'):
				os.remove(old)
			for new in glob.glob(os.path.join(folder, os.path.basename(stem) + '.lod*.glb')):
				shutil.copy(new, os.path.dirname(path))


if __name__ == '__main__':
	main([os.path.abspath(path) for path in sys.argv[1:]])
