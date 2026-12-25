# Renders the flower plates with Cycles. usage: python flowers.py <plate> <size> <spp> <out>
import bpy, sys, math, random
import numpy as np
plate, size, spp, out = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
rng = random.Random(7)
ph = lambda: rng.uniform(0, 6.283)

def material(name, base, mid, edge, trans=.35, vein=.5, rough=.55, sheen=.3, freq=34, back=None):
    m = bpy.data.materials.new(name); m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links; n.clear()
    O = n.new('ShaderNodeOutputMaterial'); P = n.new('ShaderNodeBsdfPrincipled'); T = n.new('ShaderNodeBsdfTranslucent'); M = n.new('ShaderNodeMixShader')
    uv = n.new('ShaderNodeUVMap'); sep = n.new('ShaderNodeSeparateXYZ'); l.new(uv.outputs[0], sep.inputs[0])
    ramp = n.new('ShaderNodeValToRGB'); e = ramp.color_ramp.elements
    e[0].position, e[0].color = .05, (*base, 1); e[1].position, e[1].color = 1, (*edge, 1)
    k = e.new(.5); k.color = (*mid, 1)
    wob = n.new('ShaderNodeTexNoise'); wob.inputs['Scale'].default_value = 3
    add = n.new('ShaderNodeMath'); add.operation = 'MULTIPLY_ADD'; add.inputs[1].default_value = .3; l.new(wob.outputs[0], add.inputs[0])
    sub = n.new('ShaderNodeMath'); sub.operation = 'SUBTRACT'; sub.inputs[1].default_value = .15; l.new(sep.outputs[1], sub.inputs[0]); l.new(sub.outputs[0], add.inputs[2])
    l.new(add.outputs[0], ramp.inputs[0])
    mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (freq, 1.6, 1); l.new(uv.outputs[0], mp.inputs[0])
    ve = n.new('ShaderNodeTexNoise'); ve.inputs['Scale'].default_value = 1; ve.inputs['Detail'].default_value = 5; l.new(mp.outputs[0], ve.inputs[0])
    vr = n.new('ShaderNodeMapRange'); vr.inputs[1].default_value = .35; vr.inputs[2].default_value = .7; vr.inputs[3].default_value = 1 - .32 * vein; vr.inputs[4].default_value = 1.06; l.new(ve.outputs[0], vr.inputs[0])
    mul = n.new('ShaderNodeVectorMath'); mul.operation = 'SCALE'; l.new(ramp.outputs[0], mul.inputs[0]); l.new(vr.outputs[0], mul.inputs['Scale'])
    # each petal has its own slight tint
    oi = n.new('ShaderNodeAttribute'); oi.attribute_name = 'tint'
    hs = n.new('ShaderNodeHueSaturation'); l.new(mul.outputs[0], hs.inputs['Color'])
    mr = n.new('ShaderNodeMapRange'); mr.inputs[3].default_value = .86; mr.inputs[4].default_value = 1.12; l.new(oi.outputs['Fac'], mr.inputs[0]); l.new(mr.outputs[0], hs.inputs['Value'])
    bump = n.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = .35 * vein; bump.inputs['Distance'].default_value = .02; l.new(ve.outputs[0], bump.inputs['Height'])
    l.new(hs.outputs[0], P.inputs['Base Color']); l.new(hs.outputs[0], T.inputs['Color']); l.new(bump.outputs[0], P.inputs['Normal'])
    P.inputs['Roughness'].default_value = rough; P.inputs['Sheen Weight'].default_value = sheen; P.inputs['Specular IOR Level'].default_value = .3
    P.inputs['Subsurface Weight'].default_value = .25; P.inputs['Subsurface Radius'].default_value = (.06, .035, .06); P.inputs['Subsurface Scale'].default_value = .5
    M.inputs[0].default_value = trans; l.new(P.outputs[0], M.inputs[1]); l.new(T.outputs[0], M.inputs[2]); l.new(M.outputs[0], O.inputs[0])
    return m

MAT = {
 'rose':  material('rose', (.52, .19, .79), (.70, .42, .91), (.92, .74, .975), .36, .28),
 'violet':material('violet', (.13, .02, .34), (.30, .08, .62), (.60, .33, .87), .3, .9, freq=26),
 'pink':  material('pink', (.42, .02, .16), (.74, .14, .38), (.93, .56, .73), .3, .8, freq=24),
 'leaf':  material('leaf', (.05, .11, .045), (.13, .23, .10), (.25, .37, .19), .22, .8, .45, .1, 20),
 'sage':  material('sage', (.16, .24, .17), (.27, .37, .27), (.40, .50, .38), .22, .5, .6, .3, 14),
 'stem':  material('stem', (.12, .18, .07), (.16, .23, .09), (.2, .28, .12), 0, .3),
}
g = bpy.data.materials.new('gold'); g.use_nodes = True; p = g.node_tree.nodes['Principled BSDF']
p.inputs['Base Color'].default_value = (.86, .52, .08, 1); p.inputs['Roughness'].default_value = .5; p.inputs['Subsurface Weight'].default_value = .2; MAT['gold'] = g

def grid(P, mat, col, tint, name='p', thick=.006):
    nv, nu, _ = P.shape
    me = bpy.data.meshes.new(name)
    faces = [(j*nu+i, j*nu+i+1, (j+1)*nu+i+1, (j+1)*nu+i) for j in range(nv-1) for i in range(nu-1)]
    me.from_pydata(P.reshape(-1, 3).tolist(), [], faces); me.materials.append(MAT[mat])
    uv = me.uv_layers.new(name='UVMap'); idx = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', idx)
    U = np.stack([(idx % nu)/(nu-1), (idx // nu)/(nv-1)], 1).astype('f').ravel(); uv.data.foreach_set('uv', U)
    a = me.attributes.new('tint', 'FLOAT', 'POINT'); a.data.foreach_set('value', np.full(nu*nv, tint, 'f'))
    me.polygons.foreach_set('use_smooth', [True]*len(faces))
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o)
    s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = thick; s.offset = 0
    b = o.modifiers.new('b', 'SUBSURF'); b.levels = b.render_levels = 1
    return o

def petal(L, W, a0, a1, k=1.3, cup=.8, ruffle=.03, p=.75, q=.6, r0=0., nu=15, nv=17, fold=0., notch=0., twist=0.):
    """a0/a1: elevation at base / tip in degrees; cup: how strongly it wraps around the centre"""
    v = np.linspace(0, 1, nv); u = np.linspace(-1, 1, nu)
    th = np.radians(a0 + (a1-a0)*v**k); d = L/(nv-1)
    r = r0 + np.concatenate([[0], np.cumsum(np.cos((th[1:]+th[:-1])/2))])*d; z = np.concatenate([[0], np.cumsum(np.sin((th[1:]+th[:-1])/2))])*d
    if p == 'round':   # broad garden-rose petal with a full, rounded edge
        g = 1-(1-v)**2.4*.72; tip = np.clip((v-q)/(1-q), 0, 1); prof = g*np.sqrt(np.clip(1-tip**2.3, 0, 1)); prof[-1] = .16
    else: prof = np.sin(np.pi*np.clip(v, 1e-4, 1-1e-4)**p)**q; prof[0] = max(prof[0], .12)
    f1, f2, f3 = ph(), ph(), ph()
    P = np.zeros((nv, nu, 3))
    for j in range(nv):
        x = u*W*prof[j]
        R = 1/max(cup, 1e-3); ang = x/R; X = R*np.sin(ang); lift = R*(1-np.cos(ang))
        ruf = ruffle*v[j]**2.2*(np.sin(3.1*u+f1)*.6 + np.sin(6.3*u+f2+2*v[j])*.35 + np.sin(9.7*u+f3)*.18)*(.35+np.abs(u))
        off = lift + ruf + fold*np.abs(u)*prof[j]*W
        nr, nz = -np.sin(th[j]), np.cos(th[j])
        back = -notch*L*np.exp(-(u/.28)**2)*v[j]**8
        P[j, :, 0] = r[j] + nr*off + np.cos(th[j])*back
        P[j, :, 1] = X + twist*v[j]**2
        P[j, :, 2] = z[j] + nz*off + np.sin(th[j])*back
    return P

def rotz(P, a): c, s = math.cos(a), math.sin(a); Q = P.copy(); Q[..., 0] = c*P[..., 0]-s*P[..., 1]; Q[..., 1] = s*P[..., 0]+c*P[..., 1]; return Q
def tilt(P, ax, a):
    ax = np.array([math.cos(ax), math.sin(ax), 0.]); c, s = math.cos(a), math.sin(a)
    return P*c + np.cross(ax, P)*s + ax*(P@ax)[..., None]*(1-c)
class Place:
    def __init__(s, x, y, z=0, sc=1, tl=0, tax=0, rot=0): s.__dict__.update(x=x, y=y, z=z, sc=sc, tl=tl, tax=tax, rot=rot)
    def __call__(s, P): return tilt(rotz(P, s.rot), s.tax, s.tl)*s.sc + np.array([s.x, s.y, s.z])

def rose(pl, N=74, mat='rose'):
    for i in range(N):
        t = i/(N-1); a = i*2.39996 + rng.uniform(-.22, .22); e = t**.9
        L = (.30 + .72*e)*rng.uniform(.93, 1.07); W = (.17 + .37*e)*rng.uniform(.9, 1.1)
        a0 = 88 - 62*e + rng.uniform(-5, 5); a1 = 128 - 146*e**.8 + rng.uniform(-13, 13)
        P = petal(L, W, a0, a1, 1.7, 3.0 - 2.1*e, .02 + .11*e, 'round', .5, .015 + .15*e, nu=19, nv=17, notch=rng.choice([0, 0, .06, .1])*e, twist=rng.uniform(-.07, .07)*e)
        P[..., 2] += .3*(1-e)
        P = tilt(P, rng.uniform(0, 6.28), rng.uniform(0, .07)*e)
        grid(pl(rotz(P, a)), mat, mat, rng.random())
def blossom(pl, n, mat, L=.42, W=.17, a=(24, 2)):
    for i in range(n):
        P = petal(L*rng.uniform(.93, 1.07), W*rng.uniform(.93, 1.07), a[0]+rng.uniform(-6, 6), a[1]+rng.uniform(-10, 10), 1, .9, .03, .72, .62, .02, notch=.0)
        P[..., 2] += .012*(i % 2)
        grid(pl(rotz(P, i*2*math.pi/n + rng.uniform(-.07, .07))), mat, mat, rng.random())
    for i in range(11):
        r, an = (.05*math.sqrt(i/10)), i*2.4; h = .1 + rng.uniform(-.01, .025)
        c = pl(np.array([[r*math.cos(an), r*math.sin(an), h]]))[0]
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=.0175*pl.sc*rng.uniform(.8, 1.2), location=c); o = bpy.context.object; o.data.materials.append(MAT['gold']); bpy.ops.object.shade_smooth()
def leaf(pl, L=.8, W=.17, a=(14, -8), mat='leaf'):
    grid(pl(petal(L, W, a[0]+rng.uniform(-5, 5), a[1]+rng.uniform(-8, 8), 1.2, .3, .02, .82, .95, 0, nu=11, nv=19, fold=.35, twist=rng.uniform(-.08, .08))), mat, mat, rng.random(), thick=.008)
def stem(pts, r=.014):
    cu = bpy.data.curves.new('s', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; sp = cu.splines.new('NURBS'); sp.points.add(len(pts)-1); sp.use_endpoint_u = True; sp.order_u = 3
    for q, w in zip(sp.points, pts): q.co = (*w, 1)
    cu.materials.append(MAT['stem']); sc.collection.objects.link(bpy.data.objects.new('s', cu))
def sprig(x, y, ang, n=5, L=.42, W=.1, step=.24, mat='sage', bend=.12, z=.06):
    pts = []; a = ang; px, py = x, y
    for i in range(n+1):
        pts.append((px, py, z+.02*i)); px += math.cos(a)*step; py += math.sin(a)*step; a += bend
    stem(pts, .011); a = ang
    for i in range(1, n+1):
        a += bend; s = 1-.09*i
        for sd in (-1, 1): leaf(Place(pts[i][0], pts[i][1], pts[i][2], s, 0, 0, a + sd*(.75+rng.uniform(-.12, .12))), L, W, (18, -4), mat)
    leaf(Place(*pts[-1], .8, 0, 0, a), L, W, (10, -4), mat)

D = math.radians
if plate == 'a':      # big cluster, sits in the top right corner
    for an in (150, 182, 205, 238, 262, 290, 20, 60): leaf(Place(.25+.55*math.cos(D(an)), .3+.55*math.sin(D(an)), .02, 1, 0, 0, D(an)+rng.uniform(-.2, .2)), .85, .2)
    sprig(-.5, .1, D(188), 6); sprig(.2, -.4, D(262), 6, bend=-.1); sprig(-.25, -.3, D(222), 4, bend=.05)
    rose(Place(.32, .4, .12, 1.0, D(9), D(20), 1.))
    blossom(Place(-.72, -.08, .2, 1.05, D(12), 1.1, .4), 5, 'violet'); blossom(Place(.02, -.86, .2, .95, D(14), .2, 1.2), 5, 'violet')
    blossom(Place(-.55, -.62, .16, .78, D(10), 2.2, .2), 4, 'pink', .4, .19); blossom(Place(-1.02, .42, .12, .62, D(8), 0, .9), 4, 'pink', .4, .19)
    blossom(Place(.62, -.66, .12, .62, D(9), 3, .1), 5, 'violet')
    ortho = 4.0
elif plate == 'b':    # looser cluster, bottom left
    for an in (15, 45, 80, 110, 330): leaf(Place(-.35+.45*math.cos(D(an)), -.35+.45*math.sin(D(an)), .02, 1, 0, 0, D(an)+rng.uniform(-.2, .2)), .8, .19)
    sprig(-.1, .1, D(62), 6, bend=.1); sprig(.1, -.35, D(8), 6, bend=-.08); sprig(.05, .0, D(33), 4, bend=0)
    rose(Place(-.42, -.42, .1, .92, D(10), D(200), 2.), 54)
    blossom(Place(.42, .1, .2, 1.05, D(12), .6, .1), 5, 'violet'); blossom(Place(-.1, .56, .16, .82, D(10), 2.6, .8), 4, 'pink', .4, .19)
    blossom(Place(.62, -.52, .16, .72, D(10), 1.6, .5), 4, 'pink', .4, .19); blossom(Place(-.72, .72, .12, .66, D(9), .3, .2), 5, 'violet')
    ortho = 4.0
elif plate == 'c':    # small spray for the hoops on the card
    sprig(.2, .22, D(24), 5, .30, .075, .19, bend=-.17); sprig(-.22, -.05, D(222), 4, .30, .075, .18, bend=.12)
    blossom(Place(-.18, .16, .14, 1.2, D(9), 1., .3), 5, 'violet'); blossom(Place(.30, .50, .1, .74, D(8), 2., .8), 4, 'pink', .4, .19)
    ortho = 3.0
elif plate == 'd':
    sprig(-.2, -.22, D(204), 5, .30, .075, .19, bend=-.17); sprig(.22, .05, D(42), 4, .30, .075, .18, bend=.12)
    blossom(Place(.2, -.14, .14, 1.12, D(9), 4., .9), 5, 'violet'); blossom(Place(-.28, -.50, .1, .7, D(8), 5., .2), 4, 'pink', .4, .19)
    ortho = 3.0

# window light from the upper left, soft lavender-white room
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.90, .87, 1., 1); w.node_tree.nodes['Background'].inputs[1].default_value = .62
def area(loc, sz, e, col):
    li = bpy.data.lights.new('a', 'AREA'); li.size = sz; li.energy = e; li.color = col; o = bpy.data.objects.new('a', li); o.location = loc; sc.collection.objects.link(o)
    from mathutils import Vector; o.rotation_euler = (-Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
area((-5, 5, 6.5), 1.9, 900, (1, .965, .9)); area((5, -3, 5), 5, 90, (.86, .84, 1))
# the table bounces light back up but is not in the picture
bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 0, -.02)); pl = bpy.context.object; pl.visible_camera = False
m = bpy.data.materials.new('t'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.84, .79, .93, 1); pl.data.materials.append(m)
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = ortho; co = bpy.data.objects.new('c', cam); co.location = (0, 0, 10); sc.collection.objects.link(co); sc.camera = co
r = sc.render; r.engine = 'CYCLES'; r.film_transparent = True; r.resolution_x = r.resolution_y = size; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.filepath = out
c = sc.cycles; c.samples = spp; c.use_denoising = True; c.use_adaptive_sampling = True; c.max_bounces = 6; c.transparent_max_bounces = 6
r.threads_mode = 'FIXED'; r.threads = 3
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Punchy'; sc.view_settings.exposure = .72
bpy.ops.render.render(write_still=True)
