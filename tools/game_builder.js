const API_URL = "https://pokeapi.co/api/v2/";
const TOTAL_SPECIES = 1025;

const EXCLUDED_VERSIONS = new Set([
  "colosseum", "xd", "the-isle-of-armor", "the-crown-tundra",
  "the-teal-mask", "the-indigo-disk"
]);

const status_el = document.getElementById("status");
const btn_build = document.getElementById("btn_build");

function log(msg) {
  status_el.textContent = msg;
  console.log(msg);
}

async function fetch_json(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

function format_name(slug) {
  return slug
    .split("-")
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

async function build_all_games() {
  btn_build.disabled = true;

  try {
    log("Step 1/4: Fetching all game versions...");
    const version_list = await fetch_json(`${API_URL}version?limit=100`);

    const games_db = {};
    const version_group_cache = new Map();

    for (const v of version_list.results) {
      if (EXCLUDED_VERSIONS.has(v.name)) continue;

      const v_data = await fetch_json(v.url);
      const vg_url = v_data.version_group.url;

      if (!version_group_cache.has(vg_url)) {
        version_group_cache.set(vg_url, await fetch_json(vg_url));
      }
      const vg_data = version_group_cache.get(vg_url);

      const other_versions = vg_data.versions
        .map(item => item.name)
        .filter(name => name !== v.name && !EXCLUDED_VERSIONS.has(name));

      games_db[v.name] = {
        game: v.name,
        generation: vg_data.generation.name,
        twin: other_versions.length === 1 ? other_versions[0] : null,
        locations_map: new Map()
      };
    }

    log("Step 2/4: Fetching Pokémon species names...");
    const species_names = new Array(TOTAL_SPECIES + 1);
    const all_species = await fetch_json(`${API_URL}pokemon-species?limit=${TOTAL_SPECIES}`);
    all_species.results.forEach((sp, idx) => {
      species_names[idx + 1] = sp.name;
    });

    const area_to_location_cache = new Map();
    const BATCH_SIZE = 40;

    for (let start = 1; start <= TOTAL_SPECIES; start += BATCH_SIZE) {
      const end = Math.min(start + BATCH_SIZE - 1, TOTAL_SPECIES);
      log(`Step 3/4: Fetching encounters for Pokémon #${start} – #${end} of ${TOTAL_SPECIES}...`);

      const batch = [];
      for (let id = start; id <= end; id++) {
        batch.push(
          fetch_json(`${API_URL}pokemon/${id}/encounters`)
            .then(data => ({ id, data }))
            .catch(() => ({ id, data: [] }))
        );
      }

      const results = await Promise.all(batch);

      const missing_areas = new Set();
      for (const { data } of results) {
        for (const entry of data) {
          if (!area_to_location_cache.has(entry.location_area.url)) {
            missing_areas.add(entry.location_area.url);
          }
        }
      }

      await Promise.all(
        Array.from(missing_areas).map(async area_url => {
          const area_data = await fetch_json(area_url);
          area_to_location_cache.set(area_url, format_name(area_data.location.name));
        })
      );

      for (const { id, data } of results) {
        if (!data.length) continue;
        const pkmn_name = species_names[id];

        for (const entry of data) {
          const loc_name = area_to_location_cache.get(entry.location_area.url);

          for (const vd of entry.version_details) {
            const game_entry = games_db[vd.version.name];
            if (!game_entry) continue;

            if (!game_entry.locations_map.has(loc_name)) {
              game_entry.locations_map.set(loc_name, new Set());
            }
            game_entry.locations_map.get(loc_name).add(pkmn_name);
          }
        }
      }
    }

    log("Step 4/4: Formatting and downloading games.json...");
    const final_output = {};

    for (const [slug, data] of Object.entries(games_db)) {
      const locations = Array.from(data.locations_map.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([name, pkmn_set]) => ({
          name,
          encounters: Array.from(pkmn_set)
        }));

      final_output[slug] = {
        game: data.game,
        generation: data.generation,
        twin: data.twin,
        locations
      };
    }

    download_json(final_output, "games");
    log(`Done! Downloaded games.json with ${Object.keys(final_output).length} games.`);
  } catch (err) {
    log(`Error: ${err.message}`);
    console.error(err);
  } finally {
    btn_build.disabled = false;
  }
}

function download_json(obj, filename) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${filename}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

btn_build.addEventListener("click", build_all_games);
