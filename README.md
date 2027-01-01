# Firefly: Beyond the Shell

A scrolling 3D fan showcase for Firefly and SAM. The site supplies the worlds, camera, light, effects, sound and controls. You supply the two character models.

Live: https://fadqode.github.io/firefly-hsr-3d-intro/

## Run it

```bash
bun install
bun run dev      # http://localhost:5188
bun run build    # type check and production build
bun run deploy   # publish the last commit to GitHub Pages, without model files
```

## Add your models

**On the page:** drop a file on the window. The left half places Firefly and the right half places SAM. You can also use the button in each empty slot. Dropped models are saved in that browser (IndexedDB) and are never uploaded.

**In the project:** save them as `public/models/firefly.glb` and `public/models/sam.glb`. They load automatically and are ignored by git.

| Format | Notes |
| --- | --- |
| GLB, VRM | Best choice. One file. Draco, Meshopt and KTX2 are supported. |
| GLTF | Select or drop the `.gltf`, `.bin` and textures together. |
| FBX | Select or drop it with its textures, or drop the whole folder. |
| PMX, BLEND | Open in Blender and export as GLB first. |

Models are scaled, centred and lit for you. Animations in the file are listed in the gallery. Without any, the arms are lowered from a T-pose and breathing, gaze and hair or cloth movement are added to the skeleton.

Check the license on the page you download from. Being downloadable does not always mean it can be republished, so read it before you host the site publicly.

## Adjust things

| File | What it holds |
| --- | --- |
| `src/config/characters.ts` | Height, facing direction (`yaw`), hotspot text and positions |
| `src/config/story.ts` | Text, world and camera for each story moment |
| `src/config/shots.ts` | Camera shot for each section |
| `src/config/assets.ts` | Model paths and credits, for files that carry none |

If a model faces away, set its `yaw` to `Math.PI`.

## Poses

`tools/rig.mjs` (Firefly) and `tools/rig-sam.mjs` (SAM) read the original files in `public/models`, add a skeleton and looping poses, and write `firefly-posed.glb` and `sam-posed.glb`, which are the files the site loads. The originals are never changed. The shared part is `tools/rigger.mjs`.

```bash
bun run pose     # rebuild both after editing the POSES angles
```

Which pose plays in which section is set by `moods` in `src/config/characters.ts`. A pose picked with the buttons stays until the page is reloaded.

Joint positions are measured for these two models, so other files would need new ones. To use a model as it is, change its path in `src/config/assets.ts`.

## Character shading

`src/lib/npr.ts` follows the techniques of [StarRailNPRShader](https://github.com/stalomeow/StarRailNPRShader) by Stalo (GPL-3.0), rewritten for three.js: depth-based edge light, fringe shadow, eyes through the fringe, head-driven face shadow, stepped shine, even outlines and its tone curve. The original also reads light maps, ramps and face maps, which these models do not include. That is why this repository is under GPL-3.0 too.

## Credits

- Code: GPL-3.0, see `LICENSE`. It does not cover the characters or any model you add.
- Firefly and SAM belong to HoYoverse. This is an unofficial fan project.
- No character models, game art, music or voice lines are included.
- 3D models: original characters by HoYoverse. The GLB files were shared by an artist whose preview pictures are signed with a white dripping skull. No name came with them; add it to `MODELS` in `src/config/assets.ts` when you know it. Skeletons, poses and expressions were added for this project.
- Model credits embedded in a GLB appear in the page footer. Otherwise add them in `src/config/assets.ts`.
- Environments, shaders and synthesised sound were written for this project.
- Typeface: Archivo, SIL Open Font License.
- Decoders in `public/decoders` come from three.js: Draco (Apache 2.0) and Basis Universal (Apache 2.0).

## Expressions and touch

`tools/face.mjs` builds ten face controls into Firefly's mesh as morph targets (`blinkLeft`, `joyLeft`, `wide`, `browUp`, `browTilt`, `smile`, `open`, `round` and so on). `bun run pose` writes them into `firefly-posed.glb`. To draw every expression to an image without starting the site:

    node tools/face.mjs public/models/firefly.glb /tmp/faces.png

- `src/config/expressions.ts` mixes the controls into expressions. Add one there and it appears as a button.
- `faces` in `src/config/characters.ts` picks the expression that goes with each pose.
- `src/lib/faceController.ts` eases between expressions and blinks.
- `src/lib/reactions.ts` holds the touch reactions. Rub or press Firefly's head to pat her: a short pat earns a smile, over 2 seconds makes her shy, over 5 makes her put a hand on her heart. Tap the rest of her for a surprised look. Tap SAM for a proud stance, then an oath, then a kneel. "Pat her head" and "Salute SAM" do the same from the keyboard.

In pose tables, `reach()` places a hand at a point, `spin` turns the character once per loop, and a fifth `sway` number repeats a movement several times per loop.
