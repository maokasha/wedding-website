These scripts made the pictures in `assets/`. The website does not need them to run.

Run them from a working folder that contains `fonts/GreatVibes-Regular.ttf` (Google Fonts) and an empty `art/` folder.

- `flowers.py a 1024 48 art/a.png` renders a flower plate with Blender (`pip install bpy`). Plates are a, b, c and d.
- `lettering.py` turns the names into handwriting. Red is the ink, green is the moment the pen passes. Needed only if the names change.
- `textures.py seal linen paper gobo` makes the wax seal, cloth, paper and leaf shade.
- `pack.py tex flora` compresses everything into `assets/`.
