import { state, KEY_RUNS, GENERATION_DATA_URL } from './state.js';

export const RUN_CHANGED_EVENT = "pokemon-soulmate:run-changed";

export function load_runs() {
  const local_data = localStorage.getItem(KEY_RUNS);
  if (!local_data) return;

  state.runs = JSON.parse(local_data);

  for (const idx in state.runs) {
    const run = state.runs[idx];
    run.idx = Number(idx);
    if (!run.game_key) run.game_key = "free-run";
    if (!run.player_1_version) run.player_1_version = "";
    if (!run.player_2_version) run.player_2_version = "";
    if (typeof run.last_played_at !== "string" || Number.isNaN(Date.parse(run.last_played_at))) {
      run.last_played_at = null;
    }
    if (!["in_progress", "lost", "won"].includes(run.status)) run.status = "in_progress";
    if (!run.rules) {
      run.rules = {
        type_clause: true,
        team_type_clause: true,
        species_clause: true,
        random_encounters: false
      };
    }
    if (run.is_active && state.current_run_id === -1) {
      state.current_run_id = Number(idx);
    } else {
      run.is_active = false;
    }
  }
}

export function save_data() {
  const active_run = state.runs[state.current_run_id];
  if (active_run) {
    active_run.last_played_at = new Date().toISOString();
  }

  if (state.collaboration_role === "guest") {
    if (active_run) announce_run_change(active_run);
    return;
  }

  localStorage.setItem(KEY_RUNS, JSON.stringify(state.runs));
  if (active_run) announce_run_change(active_run);
}

function announce_run_change(run) {
  window.dispatchEvent(new CustomEvent(RUN_CHANGED_EVENT, {
    detail: JSON.parse(JSON.stringify(run))
  }));
}

export async function fetch_pokedex(pokedex_key) {
  const response = await fetch(`${GENERATION_DATA_URL}${pokedex_key}.json`);
  const data = await response.json();
  state.pokedex = data;
  state.pokedex_key = pokedex_key;
  return data;
}

export async function fetch_games() {
  const response = await fetch("./static/data/games.json");
  if (!response.ok) {
    throw new Error(`Failed to load games data (${response.status})`);
  }
  state.games = await response.json();
  return state.games;
}
