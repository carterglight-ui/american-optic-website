# Streetframe

A first-person street photography game that runs in the browser. Open `index.html` from any web server (it uses ES modules, so `file://` won't work), for example `python3 -m http.server` in this folder.

- `js/main.js`: game loop, input, camera exposure, capture, gallery, assignments
- `js/world.js`: procedural city, lighting, time of day, weather
- `js/life.js`: pedestrians and traffic
- `js/post.js`: lens (depth of field, exposure, grain) and eye-blur shader passes
- `js/dslr.js`: the camera model held in front of you
- `js/settings.js`: camera setting values and exposure maths
- `js/textures.js`, `js/geo.js`: procedural textures and geometry merging

three.js is loaded from jsDelivr.
