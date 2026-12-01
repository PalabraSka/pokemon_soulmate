import { state, TEAM_SIZE_MAX } from './state.js';
import { get_pokemon_data } from './rules.js';

const teams_div_array = [
  document.getElementById("teams_div_1"),
  document.getElementById("teams_div_2"),
  document.getElementById("teams_div_3"),
  document.getElementById("teams_div_4"),
  document.getElementById("teams_div_5"),
  document.getElementById("teams_div_6")
];

const teams_filter_array = [
  document.getElementById("teams_filter_1"),
  document.getElementById("teams_filter_2"),
  document.getElementById("teams_filter_3"),
  document.getElementById("teams_filter_4"),
  document.getElementById("teams_filter_5")
];

// Kept as a no-op so encounters.js doesn't break if it still calls update_teams()
export function update_teams() {
  render_teams();
}

export function build_filter_array() {
  state.filters_array = [];
  for (let i = 0; i < teams_filter_array.length; i++) {
    const filter_pokemon = get_pokemon_data(teams_filter_array[i].value);
    if (filter_pokemon && state.pokemon_pool.includes(filter_pokemon.index)) {
      state.filters_array.push(filter_pokemon.index);
    } else {
      teams_filter_array[i].value = "";
    }
  }
  render_teams();
}

/**
 * Generates all legal teams on the fly using bitmask backtracking.
 * Only considers alive encounters and prunes type conflicts immediately.
 */
function generate_legal_teams(current_run) {
  // 1. Map all unique types to bit positions (0..17)
  const type_to_bit = new Map();
  const get_type_bit = (type) => {
    if (!type) return 0;
    if (!type_to_bit.has(type)) {
      type_to_bit.set(type, 1 << type_to_bit.size);
    }
    return type_to_bit.get(type);
  };

  // 2. Build lightweight items only for ALIVE encounters
  const alive_pairs = [];
  current_run.encounters.forEach((enc, idx) => {
    if (!enc.alive) return;
    const p1 = state.pokedex[enc.pokemon_1];
    const p2 = state.pokedex[enc.pokemon_2];
    const bit1 = get_type_bit(p1.type1);
    const bit2 = get_type_bit(p2.type1);

    // Skip if the pair itself shares a primary type
    if (bit1 & bit2) return;

    alive_pairs.push({
      idx,
      mask: bit1 | bit2,
      p1_idx: enc.pokemon_1,
      p2_idx: enc.pokemon_2
    });
  });

  // 3. Determine which encounter indices are required by active filters
  const required_encounters = new Set();
  for (const required_pkmn of state.filters_array) {
    const match = alive_pairs.find(p => p.p1_idx === required_pkmn || p.p2_idx === required_pkmn);
    if (!match) return []; // Filtered Pokémon is dead or missing -> 0 possible teams
    required_encounters.add(match.idx);
  }

  // 4. Backtracking search with immediate pruning
  const results = [];
  const current_team = [];

  function backtrack(start_index, used_mask, matched_required_count) {
    if (current_team.length > 0 && matched_required_count === required_encounters.size) {
      results.push([...current_team]);
    }
    if (current_team.length === TEAM_SIZE_MAX) return;

    for (let i = start_index; i < alive_pairs.length; i++) {
      const pair = alive_pairs[i];

      // O(1) type conflict check: skip entire branch if any type overlaps
      if ((used_mask & pair.mask) !== 0) continue;

      current_team.push(pair.idx);
      const next_matched = matched_required_count + (required_encounters.has(pair.idx) ? 1 : 0);

      backtrack(i + 1, used_mask | pair.mask, next_matched);

      current_team.pop();
    }
  }

  backtrack(0, 0, 0);
  return results;
}

export function render_teams() {
  teams_div_array.forEach(el => { if (el) el.innerHTML = ""; });
  const current_run = state.runs[state.current_run_id];
  if (!current_run) return;

  const legal_teams = generate_legal_teams(current_run);
  if (legal_teams.length === 0) return;

  for (const team of legal_teams) {
    const container = document.createElement("div");
    container.className = "team_";

    const div_p1 = create_player_div("team_player_1", current_run.player_1);
    const div_p2 = create_player_div("team_player_2", current_run.player_2);

    for (const enc_idx of team) {
      const enc = current_run.encounters[enc_idx];
      div_p1.appendChild(create_pokemon_img_div(state.pokedex[enc.pokemon_1]));
      div_p2.appendChild(create_pokemon_img_div(state.pokedex[enc.pokemon_2]));
    }

    container.append(div_p1, div_p2);
    teams_div_array[team.length - 1].appendChild(container);
  }
}

function create_player_div(className, playerName) {
  const div = document.createElement("div");
  div.className = className;
  const info = document.createElement("div");
  info.className = "team_player_infos";
  info.textContent = playerName;
  div.appendChild(info);
  return div;
}

function create_pokemon_img_div(pokemon) {
  const div = document.createElement("div");
  div.className = "team_pokemon_div";
  const img = document.createElement("img");
  img.src = pokemon.sprite;
  img.className = "team_pokemon_div_img";
  div.appendChild(img);
  return div;
}
