import { state, GENERATIONS_ARRAY } from './state.js';

export function get_generation_index(generation) {
  return GENERATIONS_ARRAY.indexOf(generation);
}

export function get_pokemon_data(name) {
  return state.pokedex.find(p => p.name === name) || null;
}

export function is_pokemon_dupe(pokemon_, encounter_idx = -1) {
  const encounters = state.runs[state.current_run_id].encounters;
  for (let i = 0; i < encounters.length; i++) {
    const pokemon1 = state.pokedex[encounters[i].pokemon_1];
    const pokemon2 = state.pokedex[encounters[i].pokemon_2];
    if (i !== encounter_idx) {
      if (pokemon1.species === pokemon_.species || pokemon2.species === pokemon_.species) return true;
    } else {
      if (pokemon1.species === pokemon_.species && pokemon2.species === pokemon_.species) return true;
    }
  }
  return false;
}

export function is_encounter_valid(encounter) {
  const pokemon1 = state.pokedex[encounter.pokemon_1];
  const pokemon2 = state.pokedex[encounter.pokemon_2];
  if (pokemon1.species === pokemon2.species) {
    alert("Both pokemons share the same species !");
    return false;
  }
  if (is_pokemon_dupe(pokemon1, encounter.idx)) {
    alert("Pokemon 1 is a dupe !");
    return false;
  }
  if (is_pokemon_dupe(pokemon2, encounter.idx)) {
    alert("Pokemon 2 is a dupe !");
    return false;
  }
  if (pokemon1.type1 === pokemon2.type1) {
    alert("Both pokemons share the same type 1 !");
    return false;
  }
  return true;
}

export function check_encounter_location(encounter) {
  const encounters = state.runs[state.current_run_id].encounters;
  return !encounters.some((enc, i) => encounter.idx !== i && encounter.location === enc.location);
}

export function check_encounter_name(encounter) {
  const encounters = state.runs[state.current_run_id].encounters;
  return !encounters.some((enc, i) => encounter.idx !== i && encounter.name === enc.name);
}

export function is_team_legal(team) {
  const types_array = [];
  const encounters = state.runs[state.current_run_id].encounters;

  for (let idx = 0; idx < team.length; idx++) {
    const pokemon1 = state.pokedex[encounters[team[idx]].pokemon_1];
    const pokemon2 = state.pokedex[encounters[team[idx]].pokemon_2];
    if (types_array.includes(pokemon1.type1)) return false;
    types_array.push(pokemon1.type1);
    if (types_array.includes(pokemon2.type1)) return false;
    types_array.push(pokemon2.type1);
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
