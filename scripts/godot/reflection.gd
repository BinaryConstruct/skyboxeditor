extends SceneTree

func _initialize():
    run.call_deferred()

func run():
    var path = ProjectSettings.globalize_path("res://../../samples/mixed/")
    var viewport = SubViewport.new()
    viewport.size = Vector2i(640,360)
    viewport.render_target_update_mode = SubViewport.UPDATE_ALWAYS
    root.add_child(viewport)
    var image = Image.load_from_file(path+"lighting.exr")
    var material = PanoramaSkyMaterial.new()
    material.panorama = ImageTexture.create_from_image(image)
    material.energy_multiplier = 3.0
    var env = Environment.new()
    env.sky_rotation = Vector3(0,PI,0)
    env.sky = Sky.new()
    env.sky.sky_material = material
    env.background_mode = Environment.BG_SKY
    env.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
    var cam = Camera3D.new()
    cam.environment = env
    viewport.add_child(cam)
    for i in 2:
        var ball = MeshInstance3D.new()
        ball.mesh = SphereMesh.new()
        var surface = StandardMaterial3D.new()
        surface.metallic = 1.
        surface.roughness = .03 if i==0 else .35
        ball.material_override = surface
        ball.position = Vector3(i*1.35-.675,0,-2.1)
        viewport.add_child(ball)
    for i in 20:
        await RenderingServer.frame_post_draw
    print(RenderingServer.get_video_adapter_name())
    var rendered = viewport.get_texture().get_image()
    rendered.save_png(path+"reflection.png")
    quit()
