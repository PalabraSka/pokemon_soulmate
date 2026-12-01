import { state, run_template, GENERATIONS_ARRAY } from './state.js';
import { save_data, fetch_pokedex } from './storage.js';
import { get_generation_index } from './rules.js';
import { render_encounters } from './encounters.js';
import { render_teams } from './teams.js';
import { get_generation_index, is_pokemon_dupe } from './rules.js';

const pop_up = document.getElementById("pop-up_main");
const pop_up_encounter = document.getElementById("pop-up_encounter");
const pop_up_new_run = document.getElementById("pop-up_new_run");
const pop_up_array = [pop_up_encounter, pop_up_new_run];

const pop_up_new_run_name = document.getElementById("new_run_name");
const pop_up_new_run_generation = document.getElementById("new_run_generation_input");
const pop_up_new_run_player_1 = document.getElementById("new_run_player_1");
const pop_up_new_run_player_2 = document.getElementById("new_run_player_2");

export const tab_menu = document.getElementById("tablink_menu");
export const tab_encounters = document.getElementById("tablink_encounters");
export const tab_teams = document.getElementById("tablink_teams");

const bt_menu_continue = document.getElementById("bt_menu_continue");
const bt_menu_load = document.getElementById("bt_menu_load_run");

// Optional: map generation keys to logo paths in static/images/ (or leave empty if none yet)
const GENERATION_LOGOS = {
  "generation-i": "./static/images/generations/generation-i.png",
  "generation-ii": "./static/images/generations/generation-ii.png",
  "generation-iii": "./static/images/generations/generation-iii.png",
  "generation-iv": "./static/images/generations/generation-iv.png",
  "generation-v": "./static/images/generations/generation-v.png",
  "generation-vi": "./static/images/generations/generation-vi.png",
  "generation-vii": "./static/images/generations/generation-vii.png",
  "generation-viii": "./static/images/generations/generation-viii.png",
  "generation-ix": "./static/images/generations/generation-ix.png"
};

export function load_datalist_generations() {
  const datalist = document.getElementById("datalist_generations");
  datalist.innerHTML = "";
  GENERATIONS_ARRAY.forEach(gen => {
    const option = document.createElement("option");
    option.value = gen;
    if (GENERATION_LOGOS[gen]) {
      option.dataset.icon = GENERATION_LOGOS[gen];
    }
    datalist.appendChild(option);
  });
}

export function load_datalist_pokedex() {
  const datalist = document.getElementById("datalist_pokedex");
  if (!datalist) return;
  datalist.innerHTML = "";

  const has_active_run = state.current_run_id >= 0 && state.runs[state.current_run_id];

  state.pokedex.forEach(p => {
    const option = document.createElement("option");
    option.value = p.name;
    option.dataset.icon = p.sprite;

    if (has_active_run && is_pokemon_dupe(p)) {
      option.dataset.badge = "DUPE";
    }

    datalist.appendChild(option);
  });
}


export function load_menu() {
  bt_menu_continue.disabled = !(state.current_run_id >= 0 && state.current_run_id < state.runs.length);
  bt_menu_load.disabled = state.runs.length === 0;
}

export function new_run() {
  toggle_pop_up(pop_up_new_run);
}

export async function start_new_run() {
  if (!pop_up_new_run_generation.value) {
    return alert("You need to select a generation to start a new run");
  }

  const created_run = structuredClone(run_template);
  created_run.idx = state.runs.length;
  created_run.name = pop_up_new_run_name.value || `Run ${created_run.idx + 1}`;
  created_run.player_1 = pop_up_new_run_player_1.value || "Player 1";
  created_run.player_2 = pop_up_new_run_player_2.value || "Player 2";
  created_run.generation_index = get_generation_index(pop_up_new_run_generation.value);
  created_run.pokedex_key = pop_up_new_run_generation.value;

  state.runs.push(created_run);
  await load_run(created_run.idx);
  save_data();
  close_all_pop_ups();
  tab_encounters.click();
}

export async function load_run(idx) {
  save_data();
  state.runs.forEach(r => r.is_active = false);
  state.runs[idx].is_active = true;
  state.current_run_id = idx;

  tab_encounters.disabled = false;
  tab_teams.disabled = false;

  load_menu();
  await fetch_pokedex(state.runs[state.current_run_id].pokedex_key);
  load_datalist_pokedex();
  render_encounters();
  render_teams();
}

export function toggle_pop_up(target = null) {
  close_all_pop_ups();
  if (target) {
    pop_up.style.display = "block";
    target.style.display = "block";
  }
}

export function close_all_pop_ups() {
  pop_up.style.display = "none";
  pop_up_array.forEach(p => p.style.display = "none");
}

export function open_tab(evt, tab_name) {
  const tabs = document.getElementsByClassName("tab");
  for (let i = 0; i < tabs.length; i++) tabs[i].style.display = "none";

  const tablinks = document.getElementsByClassName("tablink");
  for (let i = 0; i < tablinks.length; i++) {
    tablinks[i].className = tablinks[i].className.replace(" active", "");
  }

  document.getElementById(tab_name).style.display = "block";
  evt.currentTarget.className += " active";
}
