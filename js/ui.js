import { state, run_template, GENERATIONS_ARRAY } from './state.js';
import { save_data, fetch_games, fetch_pokedex } from './storage.js';
import { render_encounters } from './encounters.js';
import { render_teams } from './teams.js';
import { get_generation_index } from './rules.js';

const pop_up = document.getElementById("pop-up_main");
const pop_up_new_run = document.getElementById("pop-up_new_run");
const pop_up_manage_runs = document.getElementById("pop-up_manage_runs");
const pop_up_array = [pop_up_new_run, pop_up_manage_runs];
const manage_runs_list = document.getElementById("manage_runs_list");
const import_run_file = document.getElementById("import_run_file");

const pop_up_new_run_game = document.getElementById("new_run_game");
const pop_up_new_run_name = document.getElementById("new_run_name");
const pop_up_new_run_generation = document.getElementById("new_run_generation");
const pop_up_new_run_generation_label = document.getElementById("new_run_generation_label");
const pop_up_new_run_player_1 = document.getElementById("new_run_player_1");
const pop_up_new_run_player_2 = document.getElementById("new_run_player_2");
const pop_up_new_run_player_1_version = document.getElementById("new_run_player_1_version");
const pop_up_new_run_player_2_version = document.getElementById("new_run_player_2_version");
const pop_up_new_run_player_1_version_label = document.getElementById("new_run_player_1_version_label");
const pop_up_new_run_player_2_version_label = document.getElementById("new_run_player_2_version_label");
const pop_up_new_run_type_clause = document.getElementById("new_run_type_clause");
const pop_up_new_run_team_type_clause = document.getElementById("new_run_team_type_clause");
const pop_up_new_run_team_type_clause_label = document.getElementById("new_run_team_type_clause_label");
const pop_up_new_run_species_clause = document.getElementById("new_run_species_clause");
const pop_up_new_run_random_encounters = document.getElementById("new_run_random_encounters");

let game_choices = [];

export const tab_menu = document.getElementById("tablink_menu");
export const tab_encounters = document.getElementById("tablink_encounters");
export const tab_teams = document.getElementById("tablink_teams");

const bt_menu_continue = document.getElementById("bt_menu_continue");
const menu_run_info = document.getElementById("menu_run_info");

// --- Back to Top Button ---
const btn_scroll_top = document.createElement("button");
btn_scroll_top.id = "btn_scroll_top";
btn_scroll_top.className = "btn_scroll_top";
btn_scroll_top.type = "button";
btn_scroll_top.title = "Back to top";
btn_scroll_top.setAttribute("aria-label", "Back to top");
btn_scroll_top.innerHTML = `
  <svg width="16" height="16" viewBox="0 0 11 11" shape-rendering="crispEdges" aria-hidden="true">
    <path d="M5 1h1v1H5zM4 2h3v1H4zM3 3h5v1H3zM2 4h7v1H2zM4 5h3v5H4z" fill="currentColor"/>
  </svg>
`;

btn_scroll_top.addEventListener("click", () => {
  window.scrollTo({ top: 0, behavior: "smooth" });
});

document.body.appendChild(btn_scroll_top);

function update_scroll_top_button() {
  const on_allowed_tab =
    tab_encounters.classList.contains("active") ||
    tab_teams.classList.contains("active");

  if (on_allowed_tab && window.scrollY > 200) {
    btn_scroll_top.classList.add("visible");
  } else {
    btn_scroll_top.classList.remove("visible");
  }
}

window.addEventListener("scroll", update_scroll_top_button, { passive: true });
import_run_file.addEventListener("change", import_run_from_file);

export async function load_run_options() {
  const games = await fetch_games();
  const processed = new Set();
  game_choices = [];
  pop_up_new_run_game.innerHTML = "";

  const free_run_option = document.createElement("option");
  free_run_option.value = "free-run";
  free_run_option.textContent = "Free run";
  pop_up_new_run_game.appendChild(free_run_option);

  Object.entries(games).forEach(([key, game]) => {
    if (processed.has(key)) return;
    if (!Array.isArray(game.locations) || game.locations.length === 0) return;

    const variants = [key];
    if (
      game.twin &&
      games[game.twin] &&
      Array.isArray(games[game.twin].locations) &&
      games[game.twin].locations.length > 0
    ) {
      variants.push(game.twin);
    }
    variants.forEach(version => processed.add(version));

    const choice = {
      key,
      variants,
      generation: game.generation,
      label: variants.map(format_game_name).join(" / ")
    };
    game_choices.push(choice);

    const option = document.createElement("option");
    option.value = key;
    option.textContent = choice.label;
    pop_up_new_run_game.appendChild(option);
  });

  const generation_options = GENERATIONS_ARRAY.map(generation => {
    const option = document.createElement("option");
    option.value = generation;
    option.textContent = format_game_name(generation);
    return option;
  });
  pop_up_new_run_generation.replaceChildren(...generation_options);

  pop_up_new_run_game.addEventListener("change", update_new_run_form);
  pop_up_new_run_generation.addEventListener("change", update_new_run_name);
  pop_up_new_run_type_clause.addEventListener("change", update_team_type_clause_visibility);
  update_new_run_form();
  update_team_type_clause_visibility();
}

function format_game_name(value) {
  return value.split("-").map(part => part.charAt(0).toUpperCase() + part.slice(1)).join(" ");
}

function update_new_run_form() {
  const selected_key = pop_up_new_run_game.value;
  const choice = game_choices.find(candidate => candidate.key === selected_key);
  const is_free_run = selected_key === "free-run";
  const has_versions = Boolean(choice && choice.variants.length > 1);
  pop_up_new_run_generation_label.style.display = is_free_run ? "block" : "none";
  pop_up_new_run_player_1_version_label.style.display = has_versions ? "block" : "none";
  pop_up_new_run_player_2_version_label.style.display = has_versions ? "block" : "none";
  pop_up_new_run_player_1_version_label.parentElement.classList.toggle("has_versions", has_versions);
  pop_up_new_run_player_2_version_label.parentElement.classList.toggle("has_versions", has_versions);

  if (choice) {
    pop_up_new_run_generation.value = choice.generation;
    [pop_up_new_run_player_1_version, pop_up_new_run_player_2_version].forEach(select => {
      select.replaceChildren(...choice.variants.map(version => {
        const option = document.createElement("option");
        option.value = version;
        option.textContent = format_game_name(version);
        return option;
      }));
    });
    pop_up_new_run_player_1_version.value = choice.variants[0];
    pop_up_new_run_player_2_version.value = choice.variants[choice.variants.length - 1];
  } else {
    pop_up_new_run_player_1_version.replaceChildren();
    pop_up_new_run_player_2_version.replaceChildren();
  }
  update_new_run_name();
}

function update_new_run_name() {
  const game_key = pop_up_new_run_game.value;
  const choice = game_choices.find(candidate => candidate.key === game_key);
  const matching_runs = state.runs.filter(run => (run.game_key || "free-run") === game_key).length;
  const base_name = choice ? choice.label : "Free run";
  pop_up_new_run_name.value = choice
    ? `${base_name} run ${matching_runs + 1}`
    : `${base_name} ${matching_runs + 1}`;
}

function update_team_type_clause_visibility() {
  const is_disabled = !pop_up_new_run_type_clause.checked;
  pop_up_new_run_team_type_clause.disabled = is_disabled;
  pop_up_new_run_team_type_clause_label.classList.toggle("rule_disabled", is_disabled);
}

export function load_menu() {
  bt_menu_continue.disabled = !(state.current_run_id >= 0 && state.current_run_id < state.runs.length);
  render_current_run_info();
}

export function open_runs_pop_up() {
  render_manage_runs();
  toggle_pop_up(pop_up_manage_runs);
}

function render_manage_runs() {
  manage_runs_list.replaceChildren();
  if (state.runs.length === 0) {
    const empty = document.createElement("p");
    empty.className = "manage_runs_empty";
    empty.textContent = "No saved runs yet. Import a run or start a new one.";
    manage_runs_list.appendChild(empty);
    return;
  }

  const sorted_runs = state.runs
    .map((run, idx) => ({ run, idx }))
    .sort((a, b) => {
      const a_time = Date.parse(a.run.last_played_at || "") || 0;
      const b_time = Date.parse(b.run.last_played_at || "") || 0;
      return b_time - a_time || b.idx - a.idx;
    });

  sorted_runs.forEach(({ run, idx }) => {
    const item = document.createElement("article");
    item.className = run.is_active ? "manage_run_item active" : "manage_run_item";

    const details = document.createElement("div");
    details.className = "manage_run_details";
    const title = document.createElement("strong");
    title.textContent = `${run.name || `Run ${idx + 1}`}${run.is_active ? " (Active)" : ""}`;
    const status = document.createElement("span");
    const status_value = ["in_progress", "lost", "won"].includes(run.status) ? run.status : "in_progress";
    status.className = `manage_run_status ${status_value}`;
    status.textContent = status_value === "in_progress" ? "In progress" : status_value === "lost" ? "Lost" : "Won";
    const last_played = document.createElement("span");
    last_played.className = "manage_run_last_played";
    last_played.textContent = run.last_played_at
      ? `Last played: ${new Date(run.last_played_at).toLocaleString()}`
      : "Last played: Never";
    const summary = document.createElement("span");
    const game_name = run.game_key && run.game_key !== "free-run"
      ? format_game_name(run.game_key)
      : "Free run";
    const alive_count = run.encounters.filter(encounter => encounter.alive).length;
    const player_1_version = run.player_1_version ? ` (${format_game_name(run.player_1_version)})` : "";
    const player_2_version = run.player_2_version ? ` (${format_game_name(run.player_2_version)})` : "";
    const enabled_rules = Object.entries(run.rules || {})
      .filter(([, enabled]) => enabled)
      .map(([rule]) => format_game_name(rule.replace(/_/g, "-")));
    const rules_summary = enabled_rules.length ? enabled_rules.join(", ") : "No optional rules";
    summary.textContent = `${game_name} · ${format_game_name(run.pokedex_key)} · ${run.player_1}${player_1_version} / ${run.player_2}${player_2_version} · ${alive_count}/${run.encounters.length} encounters alive · Rules: ${rules_summary}`;
    details.append(title, status, last_played, summary);

    const actions = document.createElement("div");
    actions.className = "manage_run_actions";

    const load_button = document.createElement("button");
    load_button.type = "button";
    load_button.className = "manage_run_load";
    load_button.textContent = "Load";
    load_button.disabled = idx === state.current_run_id;
    load_button.addEventListener("click", async () => {
      await load_run(idx);
      close_all_pop_ups();
    });

    const export_button = document.createElement("button");
    export_button.type = "button";
    export_button.textContent = "Export";
    export_button.addEventListener("click", () => export_run(idx));

    const delete_button = document.createElement("button");
    delete_button.type = "button";
    delete_button.className = "manage_run_delete";
    delete_button.textContent = "Delete";
    delete_button.addEventListener("click", () => delete_run(idx));

    actions.append(load_button, export_button, delete_button);
    item.append(details, actions);
    manage_runs_list.appendChild(item);
  });
}

function delete_run(idx) {
  const run = state.runs[idx];
  if (!run) return;

  const run_name = run.name || `Run ${idx + 1}`;
  if (!confirm(`Delete "${run_name}" permanently? This cannot be undone.`)) return;

  const previous_runs = [...state.runs];
  const previous_current_run_id = state.current_run_id;
  const deleted_active_run = idx === state.current_run_id;

  state.runs.splice(idx, 1);
  state.runs.forEach((saved_run, run_idx) => {
    saved_run.idx = run_idx;
    if (deleted_active_run) saved_run.is_active = false;
  });

  if (deleted_active_run) {
    state.current_run_id = -1;
    tab_encounters.disabled = true;
    tab_teams.disabled = true;
    render_encounters();
    render_teams();
  } else if (idx < state.current_run_id) {
    state.current_run_id -= 1;
  }

  try {
    save_data();
  } catch (error) {
    state.runs = previous_runs;
    state.current_run_id = previous_current_run_id;
    state.runs.forEach((saved_run, run_idx) => {
      saved_run.idx = run_idx;
      saved_run.is_active = run_idx === previous_current_run_id;
    });
    if (deleted_active_run) {
      tab_encounters.disabled = false;
      tab_teams.disabled = false;
    }
    console.error("Failed to delete run:", error);
    alert("Could not delete the run because browser storage could not be updated.");
    render_manage_runs();
    return;
  }

  load_menu();
  render_manage_runs();
}

function export_run(idx) {
  const run = state.runs[idx];
  if (!run) {
    alert("Could not export this run because it no longer exists.");
    return;
  }

  const file_data = new Blob([JSON.stringify(run, null, 2)], { type: "application/json" });
  const download_url = URL.createObjectURL(file_data);
  const link = document.createElement("a");
  const safe_name = (run.name || `run-${idx + 1}`).replace(/[<>:"\/\\|?*\x00-\x1F]/g, "-");
  link.href = download_url;
  link.download = `${safe_name}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(download_url), 1000);
}

async function import_run_from_file(event) {
  const input = event.currentTarget;
  const file = input.files?.[0];
  if (!file) return;

  try {
    const imported_run = JSON.parse(await file.text());
    if (!is_valid_imported_run(imported_run)) {
      alert("This file is not a valid Pokemon Soulmate run export.");
      return;
    }

    const run = structuredClone(imported_run);
    run.idx = state.runs.length;
    run.is_active = false;
    run.generation_index = get_generation_index(run.pokedex_key);
    run.last_played_at = typeof run.last_played_at === "string" && !Number.isNaN(Date.parse(run.last_played_at))
      ? run.last_played_at
      : null;
    if (!["in_progress", "lost", "won"].includes(run.status)) run.status = "in_progress";
    if (!run.game_key) run.game_key = "free-run";
    if (!run.player_1) run.player_1 = "Player 1";
    if (!run.player_2) run.player_2 = "Player 2";
    if (!run.player_1_version) run.player_1_version = "";
    if (!run.player_2_version) run.player_2_version = "";
    run.rules = {
      type_clause: true,
      team_type_clause: true,
      species_clause: true,
      random_encounters: false,
      ...run.rules
    };
    state.runs.push(run);
    try {
      save_data();
    } catch (error) {
      state.runs.pop();
      throw error;
    }
    load_menu();
    render_manage_runs();
  } catch (error) {
    console.error("Failed to import run file:", error);
    alert("Could not import this run file. Check that it is valid JSON and that browser storage has enough space.");
  } finally {
    input.value = "";
  }
}

function is_valid_imported_run(run) {
  return Boolean(
    run &&
    typeof run === "object" &&
    typeof run.name === "string" &&
    typeof run.pokedex_key === "string" &&
    GENERATIONS_ARRAY.includes(run.pokedex_key) &&
    (run.rules === undefined || (run.rules && typeof run.rules === "object" && !Array.isArray(run.rules))) &&
    (run.game_key === undefined || typeof run.game_key === "string") &&
    (run.player_1 === undefined || typeof run.player_1 === "string") &&
    (run.player_2 === undefined || typeof run.player_2 === "string") &&
    Array.isArray(run.encounters) &&
    run.encounters.every(encounter =>
      encounter &&
      typeof encounter === "object" &&
      Number.isInteger(encounter.pokemon_1) &&
      encounter.pokemon_1 >= 0 &&
      Number.isInteger(encounter.pokemon_2) &&
      encounter.pokemon_2 >= 0 &&
      typeof encounter.location === "string" &&
      typeof encounter.alive === "boolean"
    ) &&
    Array.isArray(run.teams)
  );
}

function render_current_run_info() {
  const run = state.runs[state.current_run_id];
  menu_run_info.replaceChildren();

  if (!run) {
    const empty_message = document.createElement("p");
    empty_message.className = "menu_run_info_empty";
    empty_message.textContent = "No active run. Start a new run to see its details here.";
    menu_run_info.appendChild(empty_message);
    return;
  }

  const title = document.createElement("h2");
  title.textContent = run.name;
  menu_run_info.appendChild(title);

  const meta = document.createElement("p");
  meta.className = "menu_run_meta";
  const game = state.games[run.game_key];
  const game_label = game
    ? format_game_name(run.game_key)
    : "Free run";
  const generation = `Generation ${run.pokedex_key.replace("generation-", "").toLowerCase()}`;
  const alive_count = run.encounters.filter(encounter => encounter.alive).length;
  [
    ["Game", game_label, "menu_run_game"],
    ["Generation", generation, "menu_run_generation"],
    ["Encounters alive", `${alive_count} / ${run.encounters.length}`, "menu_run_encounter_count"]
  ].forEach(([label, value, class_name]) => {
    const item = document.createElement("div");
    item.className = `menu_run_meta_item ${class_name}`;
    const strong = document.createElement("strong");
    strong.textContent = `${label}:`;
    const detail = document.createElement("span");
    detail.textContent = value;
    item.append(strong, detail);
    meta.appendChild(item);
  });
  menu_run_info.appendChild(meta);

  const players = document.createElement("div");
  players.className = "menu_run_players";
  [
    { name: run.player_1, version: run.player_1_version },
    { name: run.player_2, version: run.player_2_version }
  ].forEach((player, index) => {
    const player_card = document.createElement("div");
    player_card.className = "menu_run_player";
    const player_name = document.createElement("strong");
    player_name.textContent = `Player ${index + 1}`;
    const details = document.createElement("span");
    details.textContent = `${player.name}${player.version ? ` · ${format_game_name(player.version)}` : ""}`;
    player_card.append(player_name, details);
    players.appendChild(player_card);
  });
  menu_run_info.appendChild(players);

  const rules = run.rules || {};
  const rule_items = [
    ["Type Clause", Boolean(rules.type_clause)],
    ["Team type clause", Boolean(rules.type_clause && rules.team_type_clause)],
    ["Species Clause", Boolean(rules.species_clause)],
    ["Random encounters", Boolean(rules.random_encounters)]
  ];
  const rule_list = document.createElement("div");
  rule_list.className = "menu_run_rules";
  rule_items.forEach(([label, enabled]) => {
    const item = document.createElement("span");
    item.className = `menu_run_rule ${enabled ? "enabled" : "disabled"}`;
    item.textContent = `${label}: ${enabled ? "On" : "Off"}`;
    rule_list.appendChild(item);
  });
  menu_run_info.appendChild(rule_list);
}

export function new_run() {
  toggle_pop_up(pop_up_new_run);
}

export async function start_new_run() {
  const selected_key = pop_up_new_run_game.value;
  const choice = game_choices.find(candidate => candidate.key === selected_key);
  const generation = choice ? choice.generation : pop_up_new_run_generation.value;
  if (!generation || get_generation_index(generation) < 0) {
    return alert("You need to select a valid generation to start a new run");
  }
  if (!choice && selected_key !== "free-run") {
    return alert("You need to select a valid game or Free run");
  }
  const created_run = structuredClone(run_template);
  created_run.idx = state.runs.length;
  created_run.name = pop_up_new_run_name.value;
  created_run.player_1 = pop_up_new_run_player_1.value || "Player 1";
  created_run.player_2 = pop_up_new_run_player_2.value || "Player 2";
  created_run.game_key = selected_key;
  created_run.player_1_version = choice ? pop_up_new_run_player_1_version.value : "";
  created_run.player_2_version = choice ? pop_up_new_run_player_2_version.value : "";
  created_run.generation_index = get_generation_index(generation);
  created_run.pokedex_key = generation;
  created_run.rules = {
    type_clause: pop_up_new_run_type_clause.checked,
    team_type_clause: pop_up_new_run_type_clause.checked && pop_up_new_run_team_type_clause.checked,
    species_clause: pop_up_new_run_species_clause.checked,
    random_encounters: pop_up_new_run_random_encounters.checked
  };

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
  render_encounters();
  render_teams();
  save_data();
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

  if (tab_name === "tab_menu") render_current_run_info();
  window.scrollTo({ top: 0, behavior: "instant" });
  update_scroll_top_button();
}
