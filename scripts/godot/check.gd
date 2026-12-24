extends SceneTree

# Independent reader for the Cinematic Expanse fixture from scripts/package.mjs.
var folder = ProjectSettings.globalize_path("res://../../samples/mixed/")

func image_file(file):
    var img = Image.load_from_file(folder + file)
    assert(img != null and not img.is_empty())
    return img

func _initialize():
    if "--large" in OS.get_cmdline_user_args():
        folder = ProjectSettings.globalize_path("res://../../samples/large/")
    var manifest = JSON.parse_string(FileAccess.get_file_as_string(folder + "environment.json"))
    var ref = image_file(manifest.reference)
    var w = ref.get_width()
    var h = ref.get_height()
    var canvas = Image.create(w,h,false,Image.FORMAT_RGBAF)
    var recipe = manifest.recipe
    var catalog = JSON.parse_string(FileAccess.get_file_as_string(folder + recipe[0].catalog))
    assert(catalog.positions.size() == catalog.count*3 and catalog.colors.size() == catalog.count*4)
    var lighting = image_file(manifest.lighting)
    var sky = PanoramaSkyMaterial.new()
    sky.panorama = ImageTexture.create_from_image(lighting)
    var env = Environment.new()
    env.sky = Sky.new()
    env.sky.sky_material = sky
    env.background_mode = Environment.BG_SKY
    print("Godot ", Engine.get_version_info().string, " lighting ",lighting.get_size(), " stars ",catalog.count)
    var worst = 0.0
    var mean = 0.0
    var local_error = 0.0
    var local_count = 0
    for part in recipe:
        var light = image_file(part.emission)
        var through = image_file(part.transmission) if part.has("transmission") else null
        for y in h:
            for x in w:
                var t = through.get_pixel(x,y) if through else Color.WHITE
                canvas.set_pixel(x,y,light.get_pixel(x,y)+t*canvas.get_pixel(x,y))
        if part.active=="texture":
            var meta = part.texture
            var tex = image_file(meta.path)
            var m = meta.transform
            var right = Vector3(m[0],m[1],m[2])
            var up = Vector3(m[4],m[5],m[6])
            var pos = Vector3(m[12],m[13],m[14])
            var n = pos.normalized()
            for y in h:
                var lat = (.5-(y+.5)/h)*PI
                for x in w:
                    var lon = ((x+.5)/w-.5)*TAU
                    var ray = Vector3(sin(lon)*cos(lat),sin(lat),-cos(lon)*cos(lat))
                    if n.dot(ray)<=0: continue
                    var hit = ray * pos.length()/n.dot(ray)-pos
                    var u = .5+hit.dot(right)/meta.quad[0]
                    var v = .5-hit.dot(up)/meta.quad[1]
                    if u<0 or u>=1 or v<0 or v>=1: continue
                    var pixel = tex.get_pixel(int(u*meta.width),int(v*meta.height))
                    local_error += abs(pixel.a-(1-through.get_pixel(x,y).r))
                    local_count += 1
    for y in h:
        for x in w:
            var c = canvas.get_pixel(x,y)
            var d = c-ref.get_pixel(x,y)
            var err = max(abs(d.r),abs(d.g),abs(d.b))
            worst = max(worst,err)
            mean += err
            canvas.set_pixel(x,y,Color(c.r,c.g,c.b,1).linear_to_srgb())
    canvas.convert(Image.FORMAT_RGBA8)
    canvas.save_png(folder+"rebuilt.png")
    print("Aligned mean ",mean/(w*h)," peak ",worst," local coverage MAE ",local_error/max(1,local_count))
    for field in manifest.get("volumes",[]):
        if not check_volume(field):
            quit(1)
            return
    quit(0 if mean/(w*h)<.001 and worst<.05 and local_count>100 and local_error/local_count<.03 else 1)

func check_volume(field):
    var n=int(field.dimensions[0])
    if n not in [64,128] or field.spacing!=2.0/n or field.images.size()!=n: return false
    if "--large" in OS.get_cmdline_user_args() and (n!=128 or field.get("emission",[]).size()!=n): return false
    var luminous=0
    var start = Time.get_ticks_msec()
    var images:Array[Image] = []
    var projected = PackedInt32Array()
    projected.resize(n*n)
    var max_value = 0
    for z in n:
        var img = image_file(field.images[z])
        img.convert(Image.FORMAT_R8)
        if img.get_width()!=n or img.get_height()!=n: return false
        if field.has("emission"):
            var light=image_file(field.emission[z])
            for y in n:
                for x in n:
                    var value=light.get_pixel(x,y).r
                    if not is_finite(value) or value<0: return false
                    if value>0:
                        luminous+=1
                        if img.get_pixel(x,y).r==0: return false
        img.flip_y()
        images.append(img)
        var data = img.get_data()
        var total = 0
        for i in data.size():
            projected[i] += data[i]
            total += data[i]
            max_value = max(max_value, data[i])
        if total != field.totals[z]:
            return false
    for i in projected.size():
        if projected[i] != field.projection[i]:
            return false
    if max_value != field.peak: return false
    var volume = ImageTexture3D.new()
    var result = volume.create(Image.FORMAT_R8,n,n,n,false,images)
    if field.has("emission") and not luminous: return false
    print("Grid ",n," luminous cells ",luminous)
    print("Volume decode + validation ms ",Time.get_ticks_msec()-start," peak ",max_value," Texture3D ",result)
    var pair = Image.create(256,128,false,Image.FORMAT_RGB8)
    for eye in 2:
        for y in 128:
            for x in 128:
                var sum = 0.0
                for z in range(n>>1):
                    var depth = n*.5-z
                    var u = int(n*.5 + (x-64)*depth/48.0 + (eye*2-1)*n/16.)
                    var v = int(n*.5 + (64-y)*depth/48.0)
                    if u>=0 and u<n and v>=0 and v<n:
                        sum += images[z].get_pixel(u,v).r
                var intensity = 1.0-exp(-sum*.45*64/n)
                pair.set_pixel(x+128*eye,y,Color(intensity,intensity,intensity))
    pair.save_png(folder+"offset.png")
    return result==OK
