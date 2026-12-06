import { state, GENERATIONS_ARRAY } from './state.js';
import { normalize_text } from './utils.js';

export function get_generation_index(generation) {
  return GENERATIONS_ARRAY.indexOf(generation);
}

export function get_pokemon_data(name) {
  const normalized_name = normalize_text(name);
  return state.pokedex.find(p => normalize_text(p.name) === normalized_name) || null;
}

export function is_pokemon_dupe(pokemon_, player_num, encounter_idx = -1) {
  const run = state.runs[state.current_run_id];
  if (!run) return false;
  const encounters = run.encounters;
  const player_key = player_num === 1 ? "pokemon_1" : "pokemon_2";
  const other_player_key = player_num === 1 ? "pokemon_2" : "pokemon_1";

  for (let i = 0; i < encounters.length; i++) {
    if (i === encounter_idx) continue;
    const same_player = state.pokedex[encounters[i][player_key]];
    if (same_player?.species === pokemon_.species) return true;

    if (run.rules?.species_clause) {
      const other_player = state.pokedex[encounters[i][other_player_key]];
      if (other_player?.species === pokemon_.species) return true;
    }
  }
  return false;
}

export function is_encounter_valid(encounter) {
  const pokemon1 = state.pokedex[encounter.pokemon_1];
  const pokemon2 = state.pokedex[encounter.pokemon_2];
  const rules = state.runs[state.current_run_id].rules || {};
  if (rules.species_clause && pokemon1.species === pokemon2.species) {
    alert("Both pokemons share the same species !");
    return false;
  }
  if (is_pokemon_dupe(pokemon1, 1, encounter.idx)) {
    alert(rules.species_clause
      ? "This species is already used by one of the players !"
      : "Player 1 already has this species !");
    return false;
  }
  if (is_pokemon_dupe(pokemon2, 2, encounter.idx)) {
    alert(rules.species_clause
      ? "This species is already used by one of the players !"
      : "Player 2 already has this species !");
    return false;
  }
  if (rules.type_clause && pokemon1.type1 === pokemon2.type1) {
    alert("Both pokemons share the same type 1 !");
    return false;
  }
  return true;
}

export function check_encounter_location(encounter) {
  const encounters = state.runs[state.current_run_id].encounters;
  const location = normalize_text(encounter.location);
  return !encounters.some((enc, i) =>
    encounter.idx !== i && normalize_text(enc.location) === location
  );
}

export function check_encounter_name(encounter) {
  const encounters = state.runs[state.current_run_id].encounters;
  const name = normalize_text(encounter.name);
  return !encounters.some((enc, i) =>
    encounter.idx !== i && normalize_text(enc.name) === name
  );
}

export function is_team_legal(team) {
  const run = state.runs[state.current_run_id];
  if (!run) return false;
  const encounters = run.encounters;
  const rules = run.rules || {};
  const player_types = [new Set(), new Set()];
  const all_types = new Set();

  for (let idx = 0; idx < team.length; idx++) {
    const pokemon1 = state.pokedex[encounters[team[idx]].pokemon_1];
    const pokemon2 = state.pokedex[encounters[team[idx]].pokemon_2];
    if (rules.type_clause && pokemon1.type1 === pokemon2.type1) return false;
    for (const [player_idx, pokemon] of [pokemon1, pokemon2].entries()) {
      if (player_types[player_idx].has(pokemon.type1)) return false;
      if (rules.type_clause && rules.team_type_clause && all_types.has(pokemon.type1)) return false;
      player_types[player_idx].add(pokemon.type1);
      all_types.add(pokemon.type1);
    }
  }
  return true;
}

export function is_team_alive(team) {
  const encounters = state.runs[state.current_run_id].encounters;
  return team.every(idx => encounters[idx].alive);
}

export function is_team_in_filter(team) {
  let count_filters = 0;
  const encounters = state.runs[state.current_run_id].encounters;

  for (let idx = 0; idx < team.length; idx++) {
    if (state.filters_array.includes(encounters[team[idx]].pokemon_1)) count_filters++;
    if (state.filters_array.includes(encounters[team[idx]].pokemon_2)) count_filters++;
  }
  return count_filters === state.filters_array.length;
}

/**
 * Returns an array of Pokémon objects that `pkmn` can directly evolve into,
 * using the `evolves_to` array generated in your Pokédex JSONs.
 */
export function get_available_evolutions(pkmn) {
  if (!pkmn || !Array.isArray(pkmn.evolves_to) || pkmn.evolves_to.length === 0) {
    return [];
  }

  return pkmn.evolves_to
    .map(evo_name => state.pokedex.find(p => p.name === evo_name))
    .filter(Boolean);
}
