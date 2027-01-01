# Firefly: Beyond the Shell

A scrolling 3D fan showcase for Firefly and SAM. The site supplies the worlds, camera, light, effects, sound and controls. Both characters are in it from the start.

Live: https://fadqode.github.io/firefly-hsr-3d-intro/

## Run it

```bash
bun install
bun run dev      # http://localhost:5188
bun run build    # type check and production build
bun run deploy   # publish the last commit to GitHub Pages, without model files
```

## The characters

Visitors see Firefly and SAM straight away, with nothing to add. There are two versions of them:

| Where | What is shown |
| --- | --- |
| The built site | Loops and turnarounds in `public/film`, standing in the live 3D world. They can be posed, turned, patted and saluted. |
| `bun run dev` | The 3D models, when `public/models/firefly-posed.glb` and `sam-posed.glb` exist. Otherwise the same as the built site. Add `?film` to the address to see what visitors see. |

The model files are ignored by git and never published. After changing a model, a pose or a camera shot, film the characters again while `bun run dev` is running. This needs Edge or Chrome:

```bash
node tools/film.mjs                  # everything, about 4 minutes
node tools/film.mjs firefly/Wave     # one pose
```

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
- No character model files, music or voice lines are included. `public/film` holds pictures rendered from the models.
- 3D models: original characters by HoYoverse. The GLB files were shared by an artist whose preview pictures are signed with a white dripping skull. No name came with them; add it to `MODELS` in `src/config/assets.ts` when you know it. Skeletons, poses and expressions were added for this project.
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
