import { state } from './js/state.js';
import { load_runs, fetch_pokedex } from './js/storage.js';
import {
  load_run_options,
  load_menu,
  load_run,
  new_run,
  start_new_run,
  open_runs_pop_up,
  toggle_pop_up,
  close_all_pop_ups,
  open_tab,
  tab_menu,
  tab_encounters,
  tab_teams
} from './js/ui.js';
import { cancel_inline_edit, render_encounters, start_inline_edit } from './js/encounters.js';
import { init_all_dropdowns } from './js/dropdown.js';
import { build_filter_array, init_team_filter_listeners, render_teams } from './js/teams.js';
import { render_manage_runs } from './js/runs_manager.js';
import { init_live_collaboration } from './js/collaboration.js';


// Exposition des fonctions pour les attributs onclick/onchange du HTML
Object.assign(window, {
  open_tab,
  new_run,
  start_new_run,
  load_run,
  start_inline_edit,
  toggle_pop_up,
  close_all_pop_ups,
  build_filter_array,
  continue_run: () => tab_encounters.click(),
  open_runs_pop_up
});

async function load_page() {
  load_runs();
  close_all_pop_ups();
  await load_run_options();
  load_menu();
  init_all_dropdowns();
  init_team_filter_listeners();

  if (state.current_run_id === -1) {
    tab_encounters.disabled = true;
    tab_teams.disabled = true;
  } else {
    await load_run(state.current_run_id);
  }

  init_live_collaboration({
    refresh_run: render_live_run,
    restore_local_runs
  });
  tab_menu.click();
}

async function render_live_run(initial = false) {
  const run = state.runs[state.current_run_id];
  if (!run) throw new Error("The shared run is no longer available.");
  const generation_changed = state.pokedex_key !== run.pokedex_key;
  if (initial) {
    cancel_inline_edit(false);
  }
  if (initial || generation_changed) {
    state.filters_array = [];
    document.querySelectorAll(".teams_tab_filter input").forEach(input => {
      input.value = "";
    });
  }
  if (generation_changed) {
    await fetch_pokedex(run.pokedex_key);
  }
  if (run.encounters.some(enc => enc.pokemon_1 >= state.pokedex.length || enc.pokemon_2 >= state.pokedex.length)) {
    throw new Error("The shared run contains Pokémon outside its Pokédex.");
  }

  tab_encounters.disabled = false;
  tab_teams.disabled = false;
  load_menu();
  render_encounters(null, true);
  render_teams();
  render_manage_runs();
  if (initial) tab_encounters.click();
}

async function restore_local_runs(backup) {
  cancel_inline_edit();
  state.runs = backup.runs;
  state.current_run_id = backup.current_run_id;
  state.filters_array = backup.filters_array;

  const run = state.runs[state.current_run_id];
  if (run) {
    state.runs.forEach((saved_run, idx) => {
      saved_run.is_active = idx === state.current_run_id;
    });
    if (state.pokedex_key !== run.pokedex_key) {
      await fetch_pokedex(run.pokedex_key);
    }
    tab_encounters.disabled = false;
    tab_teams.disabled = false;
  } else {
    state.current_run_id = -1;
    tab_encounters.disabled = true;
    tab_teams.disabled = true;
  }

  load_menu();
  render_encounters();
  render_teams();
  render_manage_runs();
}

document.addEventListener("DOMContentLoaded", load_page);
