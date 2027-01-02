# 3D body tools

Run by hand on a computer, never by the app. They make the files in `public/body`.

- `bake.ts`: our moves (`lib/motion3d`) → poses for the body. Run after any change to a move: `npx tsx tools/body3d/bake.ts [move-key]`. `--check` lists joints that jump, twists and feet that are off, and elbows or knees that bend differently from the move.
- `grips.ts`: which way the palms face.
- `mesh.py` and `bind.ts`: the moving body file, from the sculpted skins (not in this repo).
- `rig.ts` (MIT) and `skel.json` come from human-muscle-rig by Robin Neubauer. The body is CC BY 4.0: see the credit on "Your 3D body".

Phones keep these files for good. If a file changes after it has shipped, change the version in its name (`moves-v1`, `-move-v1`) here and in `lib/body3d/mover.ts`.
