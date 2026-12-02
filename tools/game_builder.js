const API_URL = "https://pokeapi.com/api/v2/";
const GENERATIONS_ARRAY = [
  "generation-i", "generation-ii", "generation-iii",
  "generation-iv", "generation-v", "generation-vi",
  "generation-vii", "generation-viii", "generation-ix"
];
const GENERATIONS_NB = 9;

// Helper: Fetch JSON with simple retry for PokeAPI rate limits
async function fetch_json(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} on ${url}`);
  return res.json();
}

// Helper: Clean up PokeAPI slugs (e.g., "kanto-route-2-south-towards-viridian-city" -> "Kanto Route 2")
function format_location_name(area_slug) {
  return area_slug
    .replace(/-area$/, "")
    .split("-")
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/**
 * Builds and downloads a JSON file for a given PokeAPI version slug (e.g., "silver", "emerald", "black-2")
 */
async function build_game_data(version_slug) {
  console.log(`Building game data for: ${version_slug}...`);

  // 1. Fetch Version & Version Group (for generation + twin)
  const version_data = await fetch_json(`${API_URL}version/${version_slug}`);
  const version_group = await fetch_json(version_data.version_group.url);

  const generation = version_group.generation.name;
  const gen_index = GENERATIONS_ARRAY.indexOf(generation);

  // Deduce twin from version_group.versions (e.g. gold <-> silver, null for emerald/platinum)
  const other_versions = version_group.versions
    .map(v => v.name)
    .filter(name => name !== version_slug);
  const twin = other_versions.length === 1 ? other_versions[0] : null;

  // 2. Count total species up to this generation
  let max_species_id = 0;
  for (let i = 0; i <= gen_index; i++) {
    max_species_id += GENERATIONS_NB[i];
  }

  // 3. Query /pokemon/{id}/encounters in batches to avoid browser connection stalls
  const locations_map = new Map(); // location_name -> Set of pokemon names
  const BATCH_SIZE = 30;

  for (let start = 1; start <= max_species_id; start += BATCH_SIZE) {
    const batch = [];
    for (let id = start; id < start + BATCH_SIZE && id <= max_species_id; id++) {
      batch.push(
        fetch_json(`${API_URL}pokemon/${id}/encounters`)
          .then(encounters => ({ id, encounters }))
          .catch(() => null)
      );
    }

    const results = await Promise.all(batch);

    for (const item of results) {
      if (!item || !item.encounters.length) continue;

      // Get species/pokemon name from first encounter or fetch species name
      const species_data = await fetch_json(`${API_URL}pokemon-species/${item.id}`);
      const pkmn_name = species_data.name;

      for (const loc_entry of item.encounters) {
        const appears_in_version = loc_entry.version_details.some(
          vd => vd.version.name === version_slug
        );

        if (appears_in_version) {
          // Use the parent location name (strips sub-areas like "-1f", "-area", etc.)
          const area_data = await fetch_json(loc_entry.location_area.url);
          const loc_name = format_location_name(area_data.location.name);

          if (!locations_map.has(loc_name)) {
            locations_map.set(loc_name, new Set());
          }
          locations_map.get(loc_name).add(pkmn_name);
        }
      }
    }
    console.log(`Processed ${Math.min(start + BATCH_SIZE - 1, max_species_id)} / ${max_species_id} Pokémon...`);
  }

  // 4. Format final output object
  const locations = Array.from(locations_map.entries())
    .sort(([locA], [locB]) => locA.localeCompare(locB))
    .map(([location, pkmn_set]) => ({
      name: location,
      encounters: Array.from(pkmn_set)
    }));

  const game_json = {
    game: version_slug,
    generation,
    twin,
    locations
  };

  console.log("Done!", game_json);
  download_json(game_json, version_slug);
}

function download_json(obj, filename) {
  const data_str = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(obj, null, 2));
  const a = document.createElement("a");
  a.href = data_str;
  a.download = `${filename}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
