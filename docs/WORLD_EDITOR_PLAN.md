# AbeeC: World map editor (admin) and mission markers

Plan and to-do list. Status: approved 2026-11-30. Phase 1 built (local, not deployed yet); phase 2 next.

---

## 0. Main requirements (read before every task)

1. **One world for everybody.** The admin draws the map; players all get the same, published map.
   There are no player-made maps.
2. **CIV-style hex map.** The admin paints terrain tiles (grass, sand, water, forest, hills,
   mountains, paths, bridges), places objects (trees, rocks, flowers, houses...) and puts
   **markers** on tiles.
3. **Markers start missions.**
   - **Main marker**: the region's main mission. Finishing it **blows away the fog clouds** over the
     next region(s) and opens them, like unexplored land in CIV.
   - **Side marker**: an extra mission given by an NPC (Allie, Beeper, Coco, Dotty...) standing there.
   - Each marker chooses a **mission type** from a list. A brand-new kind of mission is written in code
     once; after that it can be placed anywhere, any number of times, from the editor.
4. **Draft and Publish.** Save keeps a draft that only the admin sees and can test. Players get the map
   only when the admin presses Publish. Every publish keeps a backup that can be restored.
5. **Players notice nothing until the new world is ready.** The old world keeps running until the map
   version plays at least as well (phase 4 switches over).
6. **Mobile first, light, offline** (as today): the game loads the published map once and keeps a copy
   for offline play; the editor is loaded only when the admin opens it, so players never download it.
7. **No new npm dependencies.**
8. **Players never see the hex grid.** Hexes exist only to make building quick in the editor. The 3D
   world turns them into one smooth, organic landscape: merged land with rounded coastlines and
   gentle shores, terrain colours that fade into each other, smooth hills instead of steps, one
   continuous sea, objects shifted and turned a little inside their tile (forest tiles become natural
   tree clusters; the randomness is fixed per tile, so everyone sees the same map), and Pip walking
   smooth curved paths instead of hex to hex. The only visible hint is a soft glow where the player
   taps and on markers.

---

## 1. Map format (`world.json`, version 1)

```jsonc
{
  "v": 1,
  "name": "Alphabet Island",
  "hexSize": 1,                       // world units from a tile's centre to a corner
  "start": { "q": 0, "r": 0 },        // where Pip starts
  "regions": [                        // fog areas, opened by main missions
    { "id": "start", "name": "Home Meadow", "color": "#84cc16", "open": true },
    { "id": "zoneA", "name": "Letter A", "color": "#f59e0b" }
  ],
  "tiles": [                          // one entry per painted tile; unpainted = open sea
    { "q": 0, "r": 0, "t": "grass", "h": 0, "reg": "start" }
  ],
  "objects": [
    { "id": "o1", "kind": "tree", "q": 1, "r": 0, "rot": 2, "s": 1 }
  ],
  "markers": [
    { "id": "m1", "type": "main", "q": 2, "r": -1, "mission": "letter-build",
      "params": { "letter": "A" }, "unlocks": ["zoneB"], "title": "Build the A" },
    { "id": "m2", "type": "side", "q": 3, "r": 1, "mission": "bridge-repair",
      "npc": "allie", "params": {}, "title": "Fix the bridge" }
  ]
}
```

- Coordinates are **axial hex coordinates** (q, r), pointy-top, the same maths as `src/game/hexGrid.ts`.
- **Terrain** (`t`): `deep`, `water`, `sand`, `grass`, `path`, `forest`, `hill`, `mountain`, `bridge`.
  Walkable: sand, grass, path, forest, hill, bridge. `h` is an optional height step (0–3).
- **Objects** are decoration; `rot` is a turn in 60° steps, `s` an optional size.
- A **region** is the set of tiles tagged with its id. A main marker's `unlocks` lists the regions it opens.
- Limits (keep it fast on phones): up to 6,000 tiles, 1,500 objects, 100 markers, 30 regions.

## 2. Mission types (code, chosen per marker in the editor)

| Mission type | Today in the game as | Typical marker |
|---|---|---|
| `raft-build` | Build the raft on the first meadow | main |
| `pond-crossing` | Steer the raft across the pond | main |
| `letter-build` (letter param) | Build the big letter A / B / C / D from pieces | main |
| `bridge-repair` | Allie: fix the broken bridge | side |
| `gear-arch` | Beeper: fix the rainbow gear arch | side |
| `turtle-rescue` | Coco: rescue the turtle, light the lighthouse | side |
| `magnet-dock` | Dotty: magnet toy rescue | side |
| `treasure-hunt` | Collect stars / gems / acorns | side |

Each mission type is one module with the same shape (start, its scene on the marker's tile, done).
New kinds are added here over time.

## 3. Where things live

- **Server** (`server.ts`):
  - `GET /api/world`: the published map (public, cached by the game for offline).
  - `GET/PUT /api/world/draft`, `POST /api/world/publish`, `GET /api/world/history`,
    `POST /api/world/restore`: admin only.
  - Files are kept in a data folder **outside** the app folder, so deploys never delete them:
    `/var/www/play/abc-data/` on the server (`DATA_DIR`), `./data/` locally (git-ignored).
  - Admin password: a file `DATA_DIR/admin-token` on the server, never in git.
- **Game**: if no map was ever published, it uses the map bundled with the build
  (`src/world/defaultWorld.ts`).
- **Editor**: `https://play.widev.pro/abc/?admin`, asks for the admin password once per device.

## 4. Phases

### Phase 1: foundation and the editor (players see no change)
- [x] Map format, checks and limits (`src/world/worldTypes.ts`).
- [x] Server storage: draft, publish, history and backups, admin password.
- [x] Admin editor (2D, top-down, lazy-loaded):
  - [x] pan and zoom (mouse wheel / drag, two fingers on a tablet);
  - [x] terrain brush (1 tile or 7 tiles), height, eraser;
  - [x] region painting with colours;
  - [x] objects palette, rotate, delete;
  - [x] markers: main / side, mission type, parameters, NPC, regions it unlocks;
  - [x] Pip's start tile;
  - [x] undo / redo, Save draft, Publish, Export / Import JSON, warnings (no start, marker on water...).

### Phase 2: the 3D world from the map (behind `?world=map`)
- [ ] Tiles, heights, water, objects and fog clouds drawn from the map (instanced, fast on phones).
- [ ] Pip walks tile to tile: tap a tile, he finds a path and walks it (walk animation from the rig).
- [ ] Camera follows; regions open and close by state; markers glow on their tiles.
- [ ] Editor "Test" opens the game with the draft map.

### Phase 3: missions as modules
- [ ] One mission interface; markers start missions; main missions open regions.
- [ ] Port today's missions one by one (table in section 2), then NPC side missions.
- [ ] Save progress per player on the device (which markers are done, which regions are open).

### Phase 4: switch over
- [ ] Rebuild today's world (meadow, pond, zones A–D, creeks, bridges, NPCs) in the editor as the first map.
- [ ] Players move to the map world; the old hard-coded world is removed.

### Phase 5: polish
- [ ] Editor on phones, copy / paste areas, more terrain and objects, more mission types.
