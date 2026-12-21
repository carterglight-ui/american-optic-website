# Streetframe

A first-person street photography game that runs in the browser. Open `index.html` from any web server (it uses ES modules, so `file://` won't work), for example `python3 -m http.server` in this folder.

- `js/main.js`: game loop, input, camera exposure and light meter, capture, gallery, assignments
- `js/world.js`: city, photo materials, sky and sun lighting, time of day, weather
- `js/life.js`: pedestrians and traffic
- `js/post.js`: lens (depth of field, exposure, grain), eye blur and meter passes
- `js/dslr.js`: the camera model held in front of you
- `js/settings.js`: camera setting values and exposure maths
- `js/textures.js`, `js/geo.js`: drawn textures (facades, signs, leaves) and geometry merging
- `tex/`, `sky/`: photo textures and sky panoramas
- `tools/`: the scripts that made `tex/` and `sky/` from the original downloads

three.js is loaded from jsDelivr.

## Credits

Surface textures and sky panoramas are from [Poly Haven](https://polyhaven.com) (CC0), resized and re-encoded:
asphalt_02, large_square_pattern_01, cobblestone_floor_08, granite_tile_04, leafy_grass, brick_wall_005,
painted_plaster_wall, concrete_wall_008, plastered_wall_02, rectangular_facade_tiles, bark_platanus,
large_sandstone_blocks; skies qwantani_mid_morning, kloofendal_48d_partly_cloudy, syferfontein_6d_clear,
qwantani_dusk_2, kloppenheim_02, kloofendal_overcast and overcast_soil (all `_puresky`).
