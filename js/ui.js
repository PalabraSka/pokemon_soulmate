import { state, run_template, GENERATIONS_ARRAY } from './state.js';
import { save_data, fetch_games, fetch_pokedex } from './storage.js';
import { render_encounters } from './encounters.js';
import { render_teams } from './teams.js';
import { get_generation_index } from './rules.js';
import { init_runs_manager, open_runs_pop_up } from './runs_manager.js';
import { format_label } from './utils.js';

export { open_runs_pop_up };

const pop_up = document.getElementById("pop-up_main");
const pop_up_new_run = document.getElementById("pop-up_new_run");
const pop_up_manage_runs = document.getElementById("pop-up_manage_runs");
const pop_up_array = [pop_up_new_run, pop_up_manage_runs];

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
      label: variants.map(format_label).join(" / ")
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
    option.textContent = format_label(generation);
    return option;
  });
  pop_up_new_run_generation.replaceChildren(...generation_options);

  pop_up_new_run_game.addEventListener("change", update_new_run_form);
  pop_up_new_run_generation.addEventListener("change", update_new_run_name);
  pop_up_new_run_type_clause.addEventListener("change", update_team_type_clause_visibility);
  update_new_run_form();
  update_team_type_clause_visibility();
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
        option.textContent = format_label(version);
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
    ? format_label(run.game_key)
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
    details.textContent = `${player.name}${player.version ? ` · ${format_label(player.version)}` : ""}`;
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

init_runs_manager({
  load_run,
  load_menu,
  new_run,
  toggle_pop_up,
  close_all_pop_ups
});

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
