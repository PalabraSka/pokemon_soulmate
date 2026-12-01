import { state, TEAM_SIZE_MAX } from './state.js';
import { save_data } from './storage.js';
import { get_pokemon_data, is_team_legal, is_team_in_filter, is_team_alive } from './rules.js';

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

export function update_teams(encounter_idx, is_new) {
  const current_run = state.runs[state.current_run_id];

  if (!is_new) {
    for (let i = current_run.teams.length - 1; i >= 0; i--) {
      if (current_run.teams[i].includes(encounter_idx)) {
        current_run.teams.splice(i, 1); // Correction d'un petit bug ici (pop ignorait l'index)
      }
    }
  }

  for (let i = current_run.teams.length - 1; i >= 0; i--) {
    if (current_run.teams[i].length < TEAM_SIZE_MAX) {
      const new_team = [...current_run.teams[i], encounter_idx];
      if (is_team_legal(new_team)) {
        current_run.teams.push(new_team);
      }
    }
  }

  current_run.teams.push([encounter_idx]);
  save_data();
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

export function render_teams() {
  teams_div_array.forEach(el => { if (el) el.innerHTML = ""; });
  const current_run = state.runs[state.current_run_id];
  if (!current_run || current_run.teams.length === 0) return;

  for (let idx = 0; idx < current_run.teams.length; idx++) {
    const team = current_run.teams[idx];
    if (is_team_legal(team) && is_team_in_filter(team) && is_team_alive(team)) {
      const container = document.createElement("div");
      container.className = "team_";

      const div_p1 = create_player_div("team_player_1", current_run.player_1);
      const div_p2 = create_player_div("team_player_2", current_run.player_2);

      for (let i = 0; i < team.length; i++) {
        const enc = current_run.encounters[team[i]];
        div_p1.appendChild(create_pokemon_img_div(state.pokedex[enc.pokemon_1]));
        div_p2.appendChild(create_pokemon_img_div(state.pokedex[enc.pokemon_2]));
      }

      container.append(div_p1, div_p2);
      teams_div_array[team.length - 1].appendChild(container);
    }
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
