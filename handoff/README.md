# 雄英英雄人生 — My Hero Academia City (AI Studio Handoff)

Fan-made private game for Lam. Original modelling/art only, no official assets, not for sale/publication as official product.

## Vision (Lam's spec, 2026-12-27/28)
- God-view city life simulation, **300 agents** (104 named MHA characters + 196 civilians), all with schedules, homes, relationships, memory, consequences.
- Real GLB character models (arena proportions) with Mixamo animations; rendering controlled by distance (near full model, far LOD, offscreen logic only) so iPhone stays smooth. **No block people, no invisible people, no fake claims.**
- Battle cuts to independent arena scene (street themed by incident/story location): third-person behind player hero, joystick, punch 3-hit combo/kick/jump/dodge i-frames/ranged/special with Quirk backlash, enemy signature moves, HP ~1000 balanced 60-90s, move names, damage numbers, combo, hit-stop/shake/particles, destructible props.
- Player fights as own created hero (own look/Quirk), not Deku.
- Enemy incident: pause world, black-white manga panels (screentone, speed lines, onomatopoeia, speech bubbles, expressions matching emotion, character likeness via hair/eyes/scar/mask/costume), story choices from real state, then arena battle or spectate/tactical intervention. Results write back: injuries, arrests/escapes, trust, rankings, relationships, news, building damage + staged rebuild over days.
- Anime storyline arcs with choices + chain consequences: entrance exam, USJ, sports festival, Stain/Hosu, forest camp, Kamino, provisional licence, Overhaul, cultural festival, joint training, liberation war, final war. Main beats follow anime, details/outcomes follow player choices and world state. Single source of truth: dead/injured/absent never offered, dialogue/news/choices match state.
- Per-person/per-family homes (~165-175 units): family houses, single apartments, student own dorm rooms, villain hideout rooms; distributed districts, staggered departures, multiple exits, lane offsets, personal space, no crowd stacking, no wall-hugging/through walls, sleep in own beds at night.
- Real city planning, not walled compound: UA campus (glass H towers), residential (Japanese houses pitched roofs/gardens, apartments balconies, convenience store, park), shopping street, station, hospital, hero agencies, park, port/reclamation, training grounds (USJ dome, Gamma), villain hideout, roads/pavements/crossings/traffic/trains, skyline/coast/hills, roads continue outward.
- Costumes super accurate per character (colors/patterns/accessories/gauntlets/masks/boots), faces best-effort likeness. Toon/cel shading, ink outlines, matte not plastic. Cantonese UI, phone portrait first, headings below iPhone safe area, text never split words/truncated, battle HUD compact arc buttons not covering fighters.

## Assets already built (in Muse workspace ~/workspace/mha-3d/, NOT in this repo yet)
| Asset | Count | Size | Notes |
|---|---|---|---|
| characters/ static GLB | 104 | 95MB | full density |
| characters-anim/ GLB | 104 | 119MB | 20-bone skin, 21 clips |
| characters-lod/mid | 104 | ~90MB | ~50% faces |
| characters-lod/far | 104 | ~49MB | ~15% faces |
| civilians/ GLB | 196 | 100MB | varied age/build/hair/clothes |
| animations/ Mixamo FBX combat | 11 | 6.3MB | idle/run/jump/punch/hook/kick/knee/dodge/hit/fall/landing |
| animations-daily/ Mixamo FBX | 10 | 6.9MB | walk/sit/stand_to_sit/sleep/talk/drink/typing/wave/clap/holding_walk |
Each animated GLB has 21 clips (11 combat + 10 daily), verified parse. Manifests in each folder. Tools: tools/factory/ parametric character factory + retarget pipeline, tools/README.md, CITY-INTEGRATION.md, PROGRESS.md.
Upload route: Git LFS for GLBs (far LOD + civilians first, ~150MB) or GitHub Release assets / Firebase Storage; do NOT commit 450MB raw into git history. Arena proof: Deku vs Bakugo street battle worked smooth on iPhone (Lam praised).

## Firebase plan
Hosting (web.app link, home screen), Auth (email), Firestore (cloud save/world state), Storage (GLB streaming). Keys in backend config/Secret only, never public code/chat. Check free quota before enabling paid/Blaze.

## Known defects (honest, from Lam phone testing v4.1-v6.2)
City GLB streaming failed 0/56 then partially fixed; block/invisible people appeared; battle in city map was chaotic (enemy 101m away, camera in buildings, side-on flat, nude mannequin costume texture missing, 3s KO); buildings overlapped exposed interiors, beds bigger than buildings, signs occluded, wall-hugging, crowd stacking, vehicles overlapping, colored debug squares, manga generic cute faces wrong emotion, words split lines, plastic art style, residential blob, walled-compound feel. Arena standalone battle is the quality reference; city integration is the unsolved part.

## Rules
Audit first, staged, verify with screenshots on phone size before claiming done; no placeholder/fake stats; report FPS and loaded model count honestly; private fan use only.
