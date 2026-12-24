extends SceneTree

# Cinematic Expanse verification. Use the actual catalog and local planet,
# without reading either of their aligned EXR alternatives.
var folder = ProjectSettings.globalize_path("res://../../samples/mixed/")

func img(name):
    return Image.load_from_file(folder+name)

func face_uv(d:Vector3,size:int) -> Vector3:
    var a = d.abs()
    var uv:Vector2
    var face:int
    if a.x >= max(a.y,a.z):
        face = 0 if d.x>0 else 1
        uv = Vector2(-sign(d.x)*d.z,-d.y)/a.x
    elif a.y >= a.z:
        face = 2 if d.y>0 else 3
        uv = Vector2(d.x,sign(d.y)*d.z)/a.y
    else:
        face = 4 if d.z>0 else 5
        uv = Vector2(sign(d.z)*d.x,-d.y)/a.z
    return Vector3((uv.x+1)*size*.5-.5,(uv.y+1)*size*.5-.5,face)

func sample(image:Image,x:float,y:float) -> Color:
    x=clampf(x,0,image.get_width()-1)
    y=clampf(y,0,image.get_height()-1)
    var l=floori(x)
    var r=ceili(x)
    var t=floori(y)
    var b=ceili(y)
    return image.get_pixel(l,t).lerp(image.get_pixel(r,t),x-l).lerp(image.get_pixel(l,b).lerp(image.get_pixel(r,b),x-l),y-t)

func raster(catalog,size):
    var faces = []
    for i in 6:
        faces.append(Image.create(size,size,false,Image.FORMAT_RGBF))
    for i in int(catalog.count):
        var positions = catalog.positions
        var colors = catalog.colors
        var uv = face_uv(Vector3(positions[i*3],positions[i*3+1],positions[i*3+2]),size)
        var flux = Color(colors[i*4],colors[i*4+1],colors[i*4+2])
        var face = faces[int(uv.z)]
        assert(catalog.sizes[i]==1)
        for y in range(floori(uv.y),floori(uv.y)+2):
            for x in range(floori(uv.x),floori(uv.x)+2):
                # Fold the tent onto the last texel, matching the clamped sampler.
                var u=clampi(x,0,size-1)
                var v=clampi(y,0,size-1)
                var weight=(1-abs(x-uv.x))*(1-abs(y-uv.y))
                face.set_pixel(u,v,face.get_pixel(u,v)+flux*weight)
    return faces

func parse_catalog(text):
    var parser = JSON.new()
    if parser.parse(text)!=OK:
        return null
    var data = parser.data
    if not data is Dictionary or not data.has("count") or typeof(data.count)!=TYPE_FLOAT:
        return null
    if data.count<=0 or floor(data.count)!=data.count:
        return null
    for key in ["positions","colors","sizes"]:
        var stride = {"positions":3,"colors":4,"sizes":1}[key]
        if not data.get(key) is Array or data[key].size()!=stride*data.count:
            return null
        for value in data[key]:
            if typeof(value)!=TYPE_FLOAT or not is_finite(value):
                return null
    return data

func read_catalog(file):
    if not FileAccess.file_exists(folder+file):
        return null
    return parse_catalog(FileAccess.get_file_as_string(folder+file))

func _initialize():
    if read_catalog("missing-catalog.json")!=null or parse_catalog("{")!=null or parse_catalog('{"count":1,"positions":[0,1],"colors":[1,1,1,1],"sizes":[1]}')!=null:
        quit(1)
        return
    var probe=raster({"count":2,"positions":[1,1,0,1,1,1],"colors":[1,0,0,1,0,1,0,1],"sizes":[1,1]},8)
    var energy=Color.BLACK
    for y in 8:
        for x in 8:
            energy+=probe[0].get_pixel(x,y)
    print("Edge and corner energy ",energy.r," ",energy.g)
    if energy.r!=1 or energy.g!=1:
        quit(1)
        return
    var nursery="--nursery" in OS.get_cmdline_user_args()
    if nursery:
        folder=ProjectSettings.globalize_path("res://../../samples/nursery/")
    var manifest = JSON.parse_string(FileAccess.get_file_as_string(folder+"environment.json"))
    var recipe=manifest.recipe
    var base=img(recipe.pop_front().emission) if nursery else null
    var catalog=read_catalog(recipe[0].catalog)
    if catalog==null:
        push_error("Missing or malformed star catalog")
        quit(1)
        return
    var w=int(manifest.width)
    var h=int(manifest.height)
    var faces=raster(catalog,h)
    var gas=img(recipe[1].emission)
    var dust=img(recipe[1].transmission)
    var meta=recipe[2].texture
    var planet=img(meta.path)
    var m=meta.transform
    var right=Vector3(m[0],m[1],m[2])
    var up=Vector3(m[4],m[5],m[6])
    var pos=Vector3(m[12],m[13],m[14])
    var n=pos.normalized()
    var near_stars=img(recipe[3].emission)
    var intrinsic=img(recipe[3].intrinsic)
    var reference=img(manifest.reference)
    var lighting=img(manifest.lighting)
    var out=Image.create(w,h,false,Image.FORMAT_RGB8)
    var error=0.
    var peak=0.
    var lit_error=0.
    var bad=0
    var planet_pixels=0
    for y in h:
        var lat=(.5-(y+.5)/h)*PI
        for x in w:
            var lon=((x+.5)/w-.5)*TAU
            var ray=Vector3(sin(lon)*cos(lat),sin(lat),-cos(lon)*cos(lat))
            var uv=face_uv(ray,h)
            var stars=sample(faces[int(uv.z)],uv.x,uv.y)
            if base: stars+=base.get_pixel(x,y)
            var c=gas.get_pixel(x,y)+dust.get_pixel(x,y)*stars
            var ld=c+intrinsic.get_pixel(x,y)-lighting.get_pixel(x,y)
            lit_error+=max(abs(ld.r),abs(ld.g),abs(ld.b))
            if n.dot(ray)>0:
                var hit=ray*pos.length()/n.dot(ray)-pos
                var u=.5+hit.dot(right)/meta.quad[0]
                var v=.5-hit.dot(up)/meta.quad[1]
                if u>=0 and u<=1 and v>=0 and v<=1:
                    var texel=sample(planet,u*meta.width-.5,v*meta.height-.5)
                    c=texel+c*(1.-texel.a)
                    if texel.a>.9: planet_pixels+=1
            c+=near_stars.get_pixel(x,y)
            var d=c-reference.get_pixel(x,y)
            var e=max(abs(d.r),abs(d.g),abs(d.b))
            peak=max(e,peak)
            error+=e
            if e>.05: bad+=1
            out.set_pixel(x,y,c.linear_to_srgb())
    out.save_png(folder+"native.png")
    print("Native stars ",catalog.count," planet pixels ",planet_pixels," mean ",error/(w*h)," peak ",peak," pixels over .05 ",bad," lighting mean ",lit_error/(w*h))
    quit(0 if planet_pixels>500 and error/(w*h)<.0005 and bad<.001*w*h and lit_error/(w*h)<.0001 else 1)
