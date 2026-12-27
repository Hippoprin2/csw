# Spaces, items, economy — techniques

## Blender blockout with the real character
- Script: `scripts/blender/world_blockout.py` (room | garden | yard, elevation arg, optional `close` for face close-up).
- Run with the rig file as the base scene so the hippo is already there: `blender -b design/character/3d/rig/hippo_rig_idle.blend --python scripts/blender/world_blockout.py -- room 0.5 /ABS/PATH/out.png`. The rig file has only EyeDecal/Hippo/HippoRig (no camera/lights) — add ART_BIBLE lights + ortho camera in the script; move the character via `HippoRig.location`.
- Output path MUST be absolute: Blender resolves relative paths against the .blend dir and fails with "cannot save".
- Reuse `props.py` helpers (`mat`, `box` beveled, `cylinder`, `obj_from_bm`) via `sys.path.insert(0, dirname(__file__))` so blockouts match art-bible shapes/materials.
- Camera: direction `(0.35, -1, elev)` normalized; elev 0.12 ≈ 6.5° (character default — floor becomes a thin strip, rugs/plots/yard depth unreadable), 0.28 ≈ 15°, 0.5 ≈ 25° (desk scene; floor and walk area readable, face still cute). Ortho means a character sprite rendered at the same direction composites exactly onto a space background — only scale differs (px per unit = canvas px / ortho_scale).
- Portrait canvas: Blender's AUTO sensor fit applies ortho_scale to the LONGER side, so set `ortho_scale = width_units * RY / RX` to keep the 2.7-unit width (= same pet size). To grow the frame downward while keeping the top edge, move the camera by `-up * (RY-RX)/2 / px_per_unit` (up = camera +Y in world). Extend the grass toward the front too or the bottom shows void. yard.py `VIEW_H=1860 ... preview` does this.
- App space card sizes: room card ≈ 361×360pt (square). A yard card that reaches down to the tab bar ≈ 361×620pt (ratio ≈ 1.72 → 1080×1860 at 400px/unit = 2.7 × 4.65 units). At 25° the extra height is mostly front grass, which becomes walk room and the place where later zones connect.
- Scrolling/expanding worlds: an ortho camera means panning = translating one big pre-rendered image (no re-render per view). Ship it as 1080px tiles, and keep the walk polygons per zone so they can be merged.
- Comparison sheets without PIL: `ffmpeg -i a.png -i b.png -i c.png -filter_complex "[0][1][2]hstack=3" out.png`; `vstack` + `crop` + `drawtext` for labeled grids (fontconfig warning is harmless).
- Check renders with vision before sending; blockout artifacts (overlapping primitives) are fine if labeled as temporary.

## Real room props (scripts/blender/room.py)
- One builder function per app item id (supabase `items.id`), so the export can name files after the ids.
- Before baking transforms into mesh data (scaling or drooping plants around a base point), call `bpy.context.view_layer.update()`. matrix_world is stale right after setting location/rotation, so the parts end up floating at the origin.
- Garden at 25°: the hippo must stand behind the middle plot. In front, its 1.0-unit body hides that plot. Render every crop image from one shared plot-centred camera (512px = 1.5u, centre 0.42 above the soil) so the app can place crops by plot anchor alone. Dozing = a vertex bend that grows with height, not separate models.
- Room sill: the hippo's head hides the left half. Keep harvest decorations right of the head and left of the bookshelf (x 0.07..0.41).
- Always pass `profile=0.5` to `bmesh.ops.bevel`. The default profile is 0, which makes rounded edges look like stacked plates or stair steps. It looks like a shading problem but isn't, and Weighted Normal doesn't fix it. Check a close-up thumbnail, not just the full room.
- Transparent containers (aquarium) in Eevee: use a single BLENDED glass material with alpha around 0.26 and backface culling. An opaque water block inside hides everything in it.
- Organic shapes:
  - Fruit: `lathe()` (bmesh spin of a (radius, z) profile) plus a SUBSURF modifier. Subsurf shrinks the body by about 5%, so set surface details (seeds) at 0.95× radius or they stick out of the silhouette as bumps.
  - Flowers: overlapping scaled ellipsoids arranged radially, thin axis pointing outward, top tipped inward (Euler XYZ = (tilt, 0, angle − 90°)).
  - To place a part built at the origin, use `bake(parts, Matrix.Translation(loc) @ rot)`.
- Plants read small at room/garden scale. After the first render, scale fruit and flowers up about 20%.
- Smooth-shaded beveled boxes put a dark gradient across large faces and make books look faceted. Add a WEIGHTED_NORMAL modifier (FACE_AREA, weight 50, keep_sharp) to every box/cylinder; spheres don't need it. Debug shading like this by rendering one object with one light.
- Keep the bevel offset at or below 0.42 × the shortest side and use clamp_overlap. At 0.5 the edges tear (jagged headboard).
- At the 6.5° room camera a side wall only shows as a dark strip and casts a big shadow. Use the back wall only, made wider than the frame. Run the floor past the bottom of the frame and the wall past the top.
- Plush toys: overlapping scaled spheres work. Metaballs came out as separated beads at doll scale.
- Sun `angle` around 12° gives soft room shadows; ART_BIBLE rotations and energies stay unchanged.
- App room card is about 361×360pt (square). Render 1080². The app's PET_W sets the hippo scale, so state the pet size implied by the framing.
- Placement math for the 3/4 camera: screen_x ≈ (x + 0.35·y)/1.06. Use it to keep items inside the frame (back-wall items shift left, front items shift right) and out from behind the hippo (it covers screen x ≈ -0.33..0.27 up to z 0.5). Items that end up hidden (e.g. a guitar behind the table) should move to the wall.
- Shop thumbnails (`room.py -- thumbs`): put the camera at target + d·12, where d = (0.35, -1, elev) points from the target to the camera. Using minus renders the items from behind. Elev 0.45 makes rugs and tables readable. Leave long hanging strings out of the bbox or the item ends up tiny.
- Contact sheets: scripts/contact_sheet.py (ffmpeg xstack). A lavfi color source needs `-frames:v 1` or the muxer errors.

## Widening a space (room_wide.py)
- Keep camera target, elev and 400 px/unit; widen only the canvas (ortho_scale = 2.7 × screens) so the old 1080 frame sits inside unchanged and existing item coords just shift by the offset. `room.W` only drives floor/wall strip widths, so raising it extends the base.
- Things the user must tap or see (jar slots) stay above the bottom ~1/6 (input bar): put a closed cupboard under glass shelves instead of shelves down to the floor.
- Glass doors: alpha ≈ 0.05 and faint non-emissive streaks. Emissive white streaks and alpha 0.12 panes grey out everything behind them.
- Repeated dynamic objects (jars in N cabinet slots): render ONE back/front sprite pair at slot 0 and give each slot its offset — ortho projection makes every slot a pure 2D shift. Export per slot: back/front draw positions, the content rect the app fills (marbles), and a tap rect = the whole slot (the object itself is too small to hit). Split glass doors into their own layer drawn over the slot contents.
- The same object shown in two places (big jar on the jar tab, small jar in the room cabinet) must share one shape: import/copy the other thread's lathe profile and scale it (s = r_small / r_big), and reuse its content layout (7×8 marble grid). At ~50px, thin trim (coral band) disappears — thicken just that and say so. Check each sprite enlarged on a plain backdrop; seen through cabinet glass it always looks duller.
- Cast crop/bbox numbers to `int` before writing the manifest — numpy int64 crashes json.dump at the very end of a long export.
- Full room export ≈ 17 min (22 items × ~45 s): run it with terminal(background=true, notify=true). To re-export only a few layers (jar sprites, glass), run `ONLY=<one item>` into a scratch dir holding a COPY of the manifest (ONLY rewrites spaces.room items with just that one), then convert the needed PNGs to WebP into the real export and splice only the changed manifest key (e.g. `jar_cabinet`) — assert unchanged keys (glass) still match.
- Verify with a manifest-only composite (`scripts/blender/compose_room_wide_preview.py -- <export> <character export> <out.png> <jars> [none]`): full room with N jars + empty first room, red frame on the start view. Attach that, not the raw Blender preview.
- Widening shifts every room coordinate; write in STATUS that the app generators (`gen_world.py`, `export_app_assets.py`) must run in the same commit as the screen change.

## App export of layered spaces (scripts/blender/export_world.py)
- Don't estimate per-item shadows by diffing Eevee renders with and without the item. Eevee shadow maps change whenever the scene changes, so the diff gives wall-wide blotches and square cut-offs.
- Recipe: take the item colour from an Eevee render of the item alone with film_transparent. Take its shadow from a Cycles shadow-catcher pass: background objects `is_shadow_catcher=True` with `visible_shadow=False`, item objects `is_holdout=True`, only the key light with `use_shadow`, world strength 0, 128 samples + denoise on the METAL GPU. Then layer = item over black with the shadow alpha. Limit the shadow to a feathered dilation of the item mask (220px reach, 50px feather) and set alpha below 0.045 to 0. At 32 samples, denoiser blotches show up on the wall.
- Fill the ghost-shadow and blotch gaps with checks. Composite the export alone (bg + layers + character poster) and look at it before handing off: compose_world_preview.py.
- Pet placement: character clips are 600×800 with ortho 1.45 and centre at world (0,0,0.07). A space canvas at 1080/2.7 = 400px per unit gives clip scale 0.725. Project with world_to_camera_view.
- Garden framing: centre the camera target on the middle plot's screen x. Otherwise the left plot runs off the canvas.
- Ship WebP (lossy q88, yuva420p alpha) through scripts/world_export_webp.py: 75 files come to about 0.9MB versus 11MB of PNG. The manifest points at .webp.

## Yard (scripts/blender/yard.py, export_world.py `yard`/`walk`)
- Walking spaces: export the pet as a feet anchor (`walk.pet.feet_to_center` + clip w/h) and give every sorted layer a `sort_y` = screen y of its footprint front; the app sorts items + pet by it. Flat ground items (mat) go in a separate layer under everything.
- Walk polygon: clip the screen rect against world-y limits by inverting the ortho projection on the ground plane (affine), then subtract ellipse/rect footprints. Interaction stand points may sit inside an item footprint (pet steps in last).
- Night lit layers (lamp/tent): drawn above the night overlay, so never ship the plain lit render — it makes the whole object glow. Ship day layer pre-darkened by the overlay + only the extra light (lit−day), with emissive pixels at full brightness, plus a baked halo; compute the crop after adding the halo.
- Use the pure-python projection (screen_x/y from d=(0.35,-1,0.5), right=(1,0.35,0)) to place items before rendering — cheaper than render loops. Leave sky visible in the yard for the night variant.
- Verify the export the way the app will draw it: `blender -b --python scripts/blender/compose_yard_preview.py -- design/world/export/v1 design/character/export/v1 <out.png> [walk] [stage]` composes day|night from the manifest only (and overlays walk polygons with `walk`). Attach that image, not the raw Blender preview.
- `ONLY=` partial yard export rewrites spaces.yard with just those items — run the full `yard` export (~4 min) instead.
- Hammock stripes: use material_index on the cloth faces, not boxes laid on the curved cloth (they float).

## Yard v2 (big canvas + zones)
- Yard = one 2160x3100 canvas (zones 1-4), 400 px/unit; `Y.px()` / `Y.ground()` convert world<->canvas px exactly; `place_cam_rect(rect)` frames any canvas rect (camera pulled back 40 units, clip_end 200, or the near zone gets clipped).
- Background is baked (trees not sorted): keep every walk area where nothing baked stands in front of the pet (stop above forest crowns, skip corners under crowns).
- Full `yard` export takes ~9 min: run it with terminal(background=true, notify=true) + process wait; a foreground terminal call times out at 420 s and kills Blender.
- Before webp conversion delete stale yard/*.webp with no matching png (renamed files linger otherwise).

## Seed economy simulation
- Daily sim: scripts/sim_seed_economy.py (room+yard pools, greedy cheapest-first, launch user vs post-update user). Raising yard prices barely delays heavy users (<1 wk) but halves light users' early buys — fix the heavy-user seed pile with content cadence, not prices.
- Gates/unlocks: count cumulative RECORDED DAYS (never a streak, never record count). A streak resets on a missed day, which is a loss mechanic. Yard opens at 7 recorded days. Model seed-bought expansions (zones) in the sim and report when each archetype can afford them; light users must find zone 1 complete on its own.
- Archetypes (FEATURES 7장): light 3 days/4 records per week, normal 5/10, heavy 7/21, max 7/70 (cap 10 rewarded/day). Income = records×3, +6 onboarding gift.
- Garden spend/week = plots × (recorded days ÷ 9) × planting cost — growth depends on recorded DAYS, so it never rewards record count.
- Greedy cheapest-first purchase loop per week → report items owned at week 1, week 4, weeks to buy everything, with and without garden.
- Targets: cheapest item = gift + first record (9) so first purchase happens day 1; catalog total > max first-week income (216) so nobody finishes in week 1; normal user owns ~3–4 items at trial end (day 7); prices in multiples of 3 so they read as "기록 N개". Heavy users finishing early sets the deadline for the next content update.
- Keep planting cheap (3 = one record): time already gates gardens, and a 6-seed crop ate ~50% of a light user's income.

## Art counting for pre-rendered spaces
- Per space: 1 background + 1 in-place transparent render per item (render full frame with the space camera, crop to bbox, export {x,y,w,h,layer} JSON) + 1 shop thumbnail per item.
- Crops: share one 'planted mound' image; per crop × growth stages × (awake/dozing). Per-day micro-progress via UI dots + small app-side scale, not extra art.
- External cost of scripted Blender assets ≈ $0; alternatives to cite: AI 2D (cheap, mismatched perspective, no transparency), outsourced 3D (KRW 3–10만/prop, estimate), asset packs (style mismatch).
- A camera change for spaces forces re-render/re-export of every character clip — say so and route it to the character thread.
