import { state } from './js/state.js';
import { load_runs } from './js/storage.js';
import {
  load_datalist_generations,
  load_menu,
  load_run,
  new_run,
  start_new_run,
  toggle_pop_up,
  close_all_pop_ups,
  open_tab,
  tab_menu,
  tab_encounters,
  tab_teams
} from './js/ui.js';
import {
  open_encounter_pop_up,
  init_encounter_listeners
} from './js/encounters.js';
import { init_all_dropdowns } from './js/dropdown.js';
import { build_filter_array, init_team_filter_listeners } from './js/teams.js';


// Exposition des fonctions pour les attributs onclick/onchange du HTML
Object.assign(window, {
  open_tab,
  new_run,
  start_new_run,
  load_run,
  open_encounter_pop_up,
  toggle_pop_up,
  close_all_pop_ups,
  build_filter_array,
  continue_run: () => tab_encounters.click(),
  open_runs_pop_up: () => {},
  close_runs_pop_up: () => {}
});

async function load_page() {
  load_runs();
  load_datalist_generations();
  close_all_pop_ups();
  load_menu();
  init_all_dropdowns();
  init_encounter_listeners();
  init_team_filter_listeners();

  if (state.current_run_id === -1) {
    tab_encounters.disabled = true;
    tab_teams.disabled = true;
  } else {
    await load_run(state.current_run_id);
  }

  tab_menu.click();
}

document.addEventListener("DOMContentLoaded", load_page);
