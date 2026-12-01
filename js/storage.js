import { state, KEY_RUNS, GENERATION_DATA_URL } from './state.js';

export function load_runs() {
  const local_data = localStorage.getItem(KEY_RUNS);
  if (!local_data) return;

  state.runs = JSON.parse(local_data);

  for (const idx in state.runs) {
    state.runs[idx].idx = Number(idx);
    if (state.runs[idx].is_active && state.current_run_id === -1) {
      state.current_run_id = Number(idx);
    } else {
      state.runs[idx].is_active = false;
    }
  }
}

export function save_data() {
  localStorage.setItem(KEY_RUNS, JSON.stringify(state.runs));
}

export async function fetch_pokedex(pokedex_key) {
  const response = await fetch(`${GENERATION_DATA_URL}${pokedex_key}.json`);
  const data = await response.json();
  state.pokedex = data;
  return data;
}
