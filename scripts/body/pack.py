"""Packs the free MakeHuman body into the one file that the figures load.

The body, its shape targets and its joints were released as CC0 by the MakeHuman and MPFB teams, the facial expressions
as CC0 by Mika Suominen. Get both from the package "anny" on PyPI (pip download anny --no-deps, then unzip), then run
    python3 scripts/body/pack.py <unzipped>/anny/data src/figures/humanoid/real/body.bin

Layout: 4 bytes with the length of the header, a JSON header, then the arrays that it names. All of it is gzipped.
"""
import gzip, json, os, re, struct, sys
import numpy as np

src, out = sys.argv[1], sys.argv[2]
D = src + '/mpfb2'
UNIT = 0.0005  # decimetres per step

V, VT, G, g = [], [], {}, None
for line in open(D + '/3dobjs/base.obj'):
    p = line.split()
    if not p: continue
    if p[0] == 'v': V.append([float(x) for x in p[1:4]])
    elif p[0] == 'vt': VT.append([float(x) for x in p[1:3]])
    elif p[0] == 'g': g = p[1]
    elif p[0] == 'f': G.setdefault(g, []).append([tuple(int(y) - 1 for y in x.split('/')[:2]) for x in p[1:]])
V = np.array(V); VT = np.array(VT)

GROUPS = {'body': ['body'], 'eyes': ['helper-l-eye', 'helper-r-eye'], 'lashes': ['helper-l-eyelashes-1', 'helper-l-eyelashes-2', 'helper-r-eyelashes-1', 'helper-r-eyelashes-2'],
          'teeth': ['helper-upper-teeth', 'helper-lower-teeth'], 'tongue': ['helper-tongue'], 'tights': ['helper-tights'], 'skirt': ['helper-skirt']}
new = np.full(len(V), -1); order = []; ranges = {}; faces = {}; uvs = {}
for name, parts in GROUPS.items():
    quads = [f for part in parts for f in G[part]]
    # Every vertex number a face uses, in the old order, so that neighbours stay close and pack well.
    used = sorted({v for f in quads for v, _ in f})
    if name == 'body': used = list(range(13380))
    start = len(order)
    for v in used: new[v] = len(order); order.append(v)
    ranges[name] = [start, len(order)]
    faces[name] = np.array([[new[v] for v, _ in (f if len(f) == 4 else f + [f[-1]])] for f in quads])
    uvs[name] = np.array([[t for _, t in (f if len(f) == 4 else f + [f[-1]])] for f in quads])
order = np.array(order)

JOINTS = [k[6:] for k in G if k.startswith('joint-') and not re.search(r'toe-|tongue|lid', k)]
cubes = [sorted({v for f in G['joint-' + j] for v, _ in f}) for j in JOINTS]
joints0 = len(order)

def compact(P):
    return np.vstack([P[order], np.array([P[c].mean(0) for c in cubes])])

def load(path):
    d = np.zeros_like(V)
    o = gzip.open(path, 'rt') if path.endswith('.gz') else open(path)
    for line in o:
        p = line.split()
        if len(p) == 4 and p[0][0] != '#': d[int(p[0])] = [float(x) for x in p[1:]]
    return compact(d)

T = D + '/targets/'
targets = {}
for race in ['african', 'asian', 'caucasian']:
    for sex in ['female', 'male']:
        for age in ['young', 'old']: targets[f'{race}-{sex}-{age}'] = load(f'{T}macrodetails/{race}-{sex}-{age}.target.gz')
for sex in ['female', 'male']:
    for age in ['young', 'old']:
        for m in ['min', 'average', 'max']:
            for w in ['min', 'average', 'max']:
                if m == w == 'average': continue
                targets[f'{sex}-{age}-{m}muscle-{w}weight'] = load(f'{T}macrodetails/universal-{sex}-{age}-{m}muscle-{w}weight.target.gz')

def pair(folder, name, key=None):
    """A slider with two ends, or a shape with one."""
    for end in ['decr', 'incr', 'down', 'up', 'in', 'out', 'backward', 'forward', 'concave', 'convex', 'compress', 'uncompress', '']:
        paths = [f'{T}{folder}/{q}{name}{"-" + end if end else ""}.target.gz' for q in ['', 'l-', 'r-']]
        paths = [p for p in paths if os.path.exists(p)]
        if paths: targets[(key or name) + ('-' + end if end else '')] = sum(load(p) for p in paths)

for n in ['oval', 'round', 'square', 'rectangular', 'triangular', 'invertedtriangular', 'diamond', 'scale-horiz', 'scale-depth', 'scale-vert', 'fat', 'age']: pair('head', 'head-' + n)
for n in ['bones', 'inner', 'volume']: pair('cheek', 'cheek-' + n)
for n in ['bones', 'cleft', 'height', 'jaw-drop', 'prognathism', 'prominent', 'width', 'triangle']: pair('chin', 'chin-' + n)
for n in ['rot', 'scale', 'shape-pointed', 'shape-round', 'wing', 'lobe']: pair('ears', 'ear-' + n)
for n in ['bag', 'corner1', 'corner2', 'epicanthus', 'eyefold', 'eyefold-angle', 'height1', 'height2', 'height3', 'scale', 'trans']: pair('eyes', 'eye-' + n)
for n in ['angle', 'trans']: pair('eyebrows', 'eyebrows-' + n)
for n in ['nubian', 'scale-vert', 'temple', 'trans']: pair('forehead', 'forehead-' + n)
for n in ['base', 'curve', 'flaring', 'greek', 'hump', 'nostrils-width', 'point', 'point-width', 'scale-depth', 'scale-horiz', 'scale-vert', 'volume', 'width1', 'width2', 'width3', 'compression']: pair('nose', 'nose-' + n)
for n in ['angles', 'cupidsbow', 'dimples', 'laugh-lines', 'lowerlip-volume', 'upperlip-volume', 'lowerlip-height', 'upperlip-height', 'scale-horiz', 'scale-vert', 'trans']: pair('mouth', 'mouth-' + n)
for n in ['fingers-diameter', 'fingers-distance', 'fingers-length']: pair('hands', 'hand-' + n)
for n in ['neck-double', 'neck-scale-horiz', 'neck-scale-depth']: pair('neck', n)
for n in ['torso-muscle-dorsi', 'torso-muscle-pectoral', 'torso-vshape', 'torso-scale-depth']: pair('torso', n)
pair('stomach', 'stomach-pregnant'); pair('stomach', 'stomach-tone')
F = src + '/faceunits01/targets/faceunits/'
def face(*names): return sum(load(F + n + '.target') for n in names)
for n in ['browDown', 'browOuterUp', 'cheekSquint', 'eyeBlink', 'eyeSquint', 'eyeWide', 'mouthSmile', 'mouthFrown', 'mouthPress', 'mouthStretch', 'mouthUpperUp', 'mouthLowerDown', 'noseSneer', 'mouthDimple']:
    targets['x-' + n] = face(n + 'Left', n + 'Right')
targets['x-mouthSmileLeft'] = face('mouthSmileLeft')
for n in ['browInnerUp', 'jawOpen', 'cheekPuff', 'mouthPucker', 'mouthClose']: targets['x-' + n] = face(n)

# ---- Which joint moves what
RIG = json.load(open(D + '/rigs/standard/rig.default_no_toes.json'))
W = json.load(open(D + '/rigs/standard/weights.default.json'))['weights']
def owner(b):
    s = b[-2:] if b[-2:] in ('.L', '.R') else ''
    n = b[:-2] if s else b
    m = re.match(r'finger(\d)-(\d)', n)
    if m: return f'finger{m[1]}{m[2]}{s}'
    if n.startswith('metacarpal') or n == 'wrist': return 'hand' + s
    if n.startswith('toe') : return 'toes' + s
    if n == 'foot': return 'foot' + s
    for a, z in [('upperarm', 'upper'), ('lowerarm', 'fore'), ('upperleg', 'thigh'), ('lowerleg', 'shin'), ('shoulder', 'collar'), ('clavicle', 'collar')]:
        if n.startswith(a): return z + s
    if n in ('root', 'pelvis', 'spine05'): return 'hips'
    if n in ('spine04', 'spine03'): return 'spine'
    if n in ('spine02', 'spine01', 'breast'): return 'chest'
    if n.startswith('neck'): return 'neck'
    if n.startswith('eye'): return 'eye' + s
    if n in ('jaw',) or n.startswith('tongue'): return 'jaw'
    return 'head'
names = sorted({owner(b) for b in W})
table = np.zeros((len(V), len(names)))
for b, rows in W.items():
    k = names.index(owner(b))
    for i, w in rows: table[i, k] += w
table = table[order]
best = np.argsort(-table, 1)[:, :4]
weight = np.take_along_axis(table, best, 1)
weight /= np.maximum(weight.sum(1, keepdims=True), 1e-9)

header, blobs, at = {'unit': UNIT, 'ranges': ranges, 'joints': {j: joints0 + i for i, j in enumerate(JOINTS)}, 'bones': names, 'arrays': {}, 'targets': {}}, [], 0
def put(a):
    global at
    b = a.tobytes(); b += b'\0' * (-len(b) % 4); blobs.append(b); at += len(b); return at - len(b)
def array(name, a, kind):
    a = np.asarray(a).astype(kind); header['arrays'][name] = [put(a), int(a.size), kind]
array('position', np.round(compact(V) / UNIT).T, 'int16')
for n, f in faces.items(): array('quads.' + n, f.reshape(-1), 'uint16')
array('uvquads.body', uvs['body'].reshape(-1), 'uint16')
array('uv', np.round(np.clip(VT, 0, 1) * 65535).T, 'uint16')
array('skinIndex', best.T, 'uint8'); array('skinWeight', np.round(weight * 255).T, 'uint8')
for n, d in targets.items():
    q = np.round(d / UNIT).astype(int); rows = np.nonzero(np.abs(q).max(1) > 1)[0]
    if not len(rows): continue
    header['targets'][n] = [len(rows), put(np.diff(rows, prepend=0).astype('uint16')), put(q[rows].T.astype('int16'))]
head = json.dumps(header, separators=(',', ':')).encode(); head += b' ' * (-(len(head) + 4) % 4)
raw = struct.pack('<I', len(head)) + head + b''.join(blobs)
os.makedirs(os.path.dirname(out), exist_ok=True)
data = gzip.compress(raw, 9, mtime=0); open(out, 'wb').write(data)
print(len(targets), 'targets', len(raw), 'bytes, packed', len(data), 'bones', names, 'verts', joints0, len(JOINTS))
