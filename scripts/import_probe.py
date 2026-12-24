"""Import the two Cinematic Expanse assets in a disposable Unreal project."""
import os
import unreal

base = os.path.abspath(os.path.join(os.path.dirname(__file__), "../samples/mixed"))
for name, dimensions in [("lighting.exr", (1024, 512)), ("part-003.png", (768, 768))]:
    task = unreal.AssetImportTask()
    task.set_editor_property("filename", os.path.join(base, name))
    task.set_editor_property("destination_path", "/Game/SkyProbe")
    task.set_editor_property("automated", True)
    task.set_editor_property("save", False)
    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
    assets = task.get_objects()
    assert assets, name
    tex = assets[0]
    size = (tex.blueprint_get_size_x(), tex.blueprint_get_size_y())
    unreal.log("SKY_IMPORT %s %s %s" % (name, tex.get_class().get_name(), size))
    assert size == dimensions, size
    tex.set_editor_property("srgb", False)
    assert not tex.get_editor_property("srgb")
unreal.log("SKY_PROBE_OK")
