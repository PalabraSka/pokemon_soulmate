import { state, GENERATIONS_ARRAY } from './state.js';
import { save_data } from './storage.js';
import { render_encounters } from './encounters.js';
import { render_teams } from './teams.js';
import { get_generation_index } from './rules.js';
import { format_label } from './utils.js';

const pop_up_manage_runs = document.getElementById("pop-up_manage_runs");
const manage_runs_list = document.getElementById("manage_runs_list");
const import_run_file = document.getElementById("import_run_file");

const tab_encounters = document.getElementById("tablink_encounters");
const tab_teams = document.getElementById("tablink_teams");

const RULE_LABELS = {
  type_clause: "Type Clause",
  team_type_clause: "Team Type",
  species_clause: "Species Clause",
  random_encounters: "Random"
};

let ui_callbacks = {
  load_run: async () => {},
  load_menu: () => {},
  new_run: () => {},
  toggle_pop_up: () => {},
  close_all_pop_ups: () => {}
};

export function init_runs_manager(callbacks) {
  ui_callbacks = { ...ui_callbacks, ...callbacks };
  import_run_file.addEventListener("change", import_run_from_file);
}

export function open_runs_pop_up() {
  render_manage_runs();
  ui_callbacks.toggle_pop_up(pop_up_manage_runs);
}

const STATUS_ICONS = {
  // 9x9 Pixel-Art Crown (Won)
  won: `<svg width="16" height="16" viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true">
          <path d="M1 2h1v1h1v1h1V2h1v2h1V3h1V2h1v5H1V2zm0 6h7v1H1V8z" fill="currentColor"/>
        </svg>`,
  // 9x9 Pixel-Art Skull (KO / Lost)
  lost: `<svg width="16" height="16" viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true">
           <path d="M2 0h5v1h1v4H7v1H6v2H5V7H4v1H3V6H2V5H1V1h1V0zm1 2v2h1V2H3zm2 0v2h1V2H5z" fill="currentColor"/>
         </svg>`,
  // 9x9 Pixel-Art Undo / Curved Back Arrow (Resume)
  resume: `<svg width="16" height="16" viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true">
             <path d="M3 1h1v1h3v1h1v3H7v1H4V6h3V3H4v1H3V3H2V2h1V1z" fill="currentColor"/>
           </svg>`
};

export function render_manage_runs() {
  manage_runs_list.replaceChildren();

  if (state.runs.length === 0) {
    const empty = document.createElement("div");
    empty.className = "manage_runs_empty";

    const msg = document.createElement("p");
    msg.textContent = "No saved runs yet. Import a run or start a new one.";

    const start_btn = document.createElement("button");
    start_btn.type = "button";
    start_btn.className = "manage_run_empty_cta";
    start_btn.textContent = "+ Start New Run";
    start_btn.addEventListener("click", () => ui_callbacks.new_run());

    empty.append(msg, start_btn);
    manage_runs_list.appendChild(empty);
    return;
  }

  const sorted_runs = state.runs
    .map((run, idx) => ({ run, idx }))
    .sort((a, b) => {
      const a_is_past = a.run.status === "lost" || a.run.status === "won";
      const b_is_past = b.run.status === "lost" || b.run.status === "won";
      if (a_is_past !== b_is_past) return Number(a_is_past) - Number(b_is_past);

      const a_time = Date.parse(a.run.last_played_at || "") || 0;
      const b_time = Date.parse(b.run.last_played_at || "") || 0;
      return b_time - a_time || b.idx - a.idx;
    });

  let past_runs_separator_added = false;
  sorted_runs.forEach(({ run, idx }) => {
    const status_value = ["in_progress", "lost", "won"].includes(run.status)
      ? run.status
      : "in_progress";

    const is_past_run = status_value === "lost" || status_value === "won";
    if (is_past_run && !past_runs_separator_added) {
      const separator = document.createElement("h3");
      separator.className = "manage_runs_separator";
      separator.textContent = "Past runs";
      manage_runs_list.appendChild(separator);
      past_runs_separator_added = true;
    }

    const is_current = idx === state.current_run_id;
    const item = document.createElement("article");
    item.className = `manage_run_item status_${status_value}${is_current ? " active" : ""}`;
    if (is_past_run) {
      item.dataset.stamp = status_value === "won" ? "WON" : "LOST";
    }

    // --- Row 1: Title, Active Pill & Status Actions ---
    const top_row = document.createElement("div");
    top_row.className = "manage_run_top";

    const title_group = document.createElement("div");
    title_group.className = "manage_run_title_group";

    const title = document.createElement("strong");
    title.className = "manage_run_title";
    title.textContent = run.name || `Run ${idx + 1}`;
    title_group.appendChild(title);

    if (is_current) {
      const active_badge = document.createElement("span");
      active_badge.className = "manage_run_active_badge";
      active_badge.textContent = "Active";
      title_group.appendChild(active_badge);
    }

    const status_controls = document.createElement("div");
    status_controls.className = "manage_run_status_controls";

    const add_status_button = (new_status, icon_key, title_text, aria_label) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `manage_run_icon_btn manage_run_status_btn ${icon_key}`;
      button.title = title_text;
      button.setAttribute("aria-label", aria_label);
      button.innerHTML = STATUS_ICONS[icon_key];
      button.addEventListener("click", () => update_run_status(idx, new_status));
      status_controls.appendChild(button);
    };

    if (status_value === "in_progress") {
      add_status_button("won", "won", "Mark as Won", `Mark ${title.textContent} as won`);
      add_status_button("lost", "lost", "Mark as KO / Lost", `Mark ${title.textContent} as lost`);
    } else {
      add_status_button("in_progress", "resume", "Resume run", `Resume ${title.textContent}`);
    }

    top_row.append(title_group, status_controls);

    // --- Row 2: Game/Gen, Players & Date ---
    const middle_row = document.createElement("div");
    middle_row.className = "manage_run_middle";

    const game_name = run.game_key && run.game_key !== "free-run"
      ? format_label(run.game_key)
      : "Free run";
    const p1_str = `${run.player_1 || "P1"}${run.player_1_version ? ` (${format_label(run.player_1_version)})` : ""}`;
    const p2_str = `${run.player_2 || "P2"}${run.player_2_version ? ` (${format_label(run.player_2_version)})` : ""}`;

    const info_line = document.createElement("span");
    info_line.className = "manage_run_info_line";
    info_line.textContent = `${game_name} · ${format_label(run.pokedex_key)} · ${p1_str} & ${p2_str}`;
    middle_row.appendChild(info_line);

    const details_row = document.createElement("div");
    details_row.className = "manage_run_details";

    if (run.last_played_at) {
      const date_span = document.createElement("span");
      date_span.className = "manage_run_last_played";
      date_span.textContent = `Played ${new Date(run.last_played_at).toLocaleDateString()}`;
      details_row.appendChild(date_span);
    }

    const alive_count = run.encounters.filter(enc => enc.alive).length;
    const encounter_count = document.createElement("span");
    encounter_count.className = "manage_run_encounter_count";
    encounter_count.textContent = `${alive_count}/${run.encounters.length} Alive`;
    details_row.appendChild(encounter_count);
    middle_row.appendChild(details_row);

    // --- Row 3: Tags (Left) & Actions (Right) ---
    const bottom_row = document.createElement("div");
    bottom_row.className = "manage_run_bottom";

    const tags_group = document.createElement("div");
    tags_group.className = "manage_run_tags";

    Object.entries(run.rules || {}).forEach(([rule_key, enabled]) => {
      if (!enabled) return;
      if (rule_key === "team_type_clause" && !run.rules.type_clause) return;
      const rule_tag = document.createElement("span");
      rule_tag.className = "manage_run_tag rule";
      rule_tag.textContent = RULE_LABELS[rule_key] || format_label(rule_key.replace(/_/g, "-"));
      tags_group.appendChild(rule_tag);
    });

    const actions = document.createElement("div");
    actions.className = "manage_run_actions";

    const load_button = document.createElement("button");
    load_button.type = "button";
    load_button.className = "manage_run_icon_btn manage_run_load";
    load_button.title = is_current ? "Currently loaded run" : "Load run";
    load_button.setAttribute("aria-label", is_current ? "Currently loaded run" : "Load run");
    load_button.disabled = is_current;
    load_button.innerHTML = `
      <svg width="18" height="18" viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true">
        <path d="M2 1h1v1h2v1h2v1h1v1H7v1H5v1H3v1H2V1z" fill="currentColor"/>
      </svg>
    `;
    load_button.addEventListener("click", async () => {
      await ui_callbacks.load_run(idx);
      ui_callbacks.close_all_pop_ups();
      tab_encounters.click();
    });

    const export_button = document.createElement("button");
    export_button.type = "button";
    export_button.className = "manage_run_icon_btn manage_run_export";
    export_button.title = "Export run JSON";
    export_button.setAttribute("aria-label", "Export run");
    export_button.innerHTML = `
      <svg width="18" height="18" viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true">
        <path d="M4 0h1v4h2v1H6v1H5v1H4V6H3V5H2V4h2V0zM1 8h7v1H1V8z" fill="currentColor"/>
      </svg>
    `;
    export_button.addEventListener("click", () => export_run(idx));

    const delete_button = document.createElement("button");
    delete_button.type = "button";
    delete_button.className = "manage_run_icon_btn manage_run_delete";
    delete_button.title = "Delete run";
    delete_button.setAttribute("aria-label", "Delete run");
    delete_button.innerHTML = `
      <svg width="18" height="18" viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true">
        <path d="M3 0h3v1H3V0zM1 1h7v1H1V1zm1 2h5v6H2V3zm1 1v4h1V4H3zm2 0v4h1V4H5z" fill="currentColor"/>
      </svg>
    `;
    delete_button.addEventListener("click", () => confirm_delete_run(idx));

    actions.append(load_button, export_button, delete_button);
    bottom_row.append(tags_group, actions);

    item.append(top_row, middle_row, bottom_row);
    manage_runs_list.appendChild(item);
  });
}



function update_run_status(idx, new_status) {
  const run = state.runs[idx];
  if (!run || !["in_progress", "lost", "won"].includes(new_status)) return;

  const previous_status = run.status;
  run.status = new_status;
  try {
    save_data();
  } catch (error) {
    run.status = previous_status;
    console.error("Failed to update run status:", error);
    alert("Could not update the run status because browser storage could not be updated.");
  }
  render_manage_runs();
}


function confirm_delete_run(idx) {
  const run = state.runs[idx];
  if (!run) return;

  // Remove any existing confirm dialog
  document.getElementById("run_confirm_overlay")?.remove();

  const overlay = document.createElement("div");
  overlay.id = "run_confirm_overlay";
  overlay.className = "run_confirm_overlay";

  const box = document.createElement("div");
  box.className = "run_confirm_box";
  box.setAttribute("role", "alertdialog");
  box.setAttribute("aria-modal", "true");

  const title = document.createElement("h3");
  title.className = "run_confirm_title";
  title.textContent = "Delete Run?";

  const text = document.createElement("p");
  text.className = "run_confirm_text";
  text.textContent = `Permanently delete "${run.name || `Run ${idx + 1}`}"? This cannot be undone.`;

  const btn_row = document.createElement("div");
  btn_row.className = "run_confirm_actions";

  const cancel_btn = document.createElement("button");
  cancel_btn.type = "button";
  cancel_btn.className = "run_confirm_cancel";
  cancel_btn.textContent = "Cancel";
  cancel_btn.addEventListener("click", () => overlay.remove());

  const confirm_btn = document.createElement("button");
  confirm_btn.type = "button";
  confirm_btn.className = "run_confirm_delete";
  confirm_btn.textContent = "Delete";
  confirm_btn.addEventListener("click", () => {
    overlay.remove();
    delete_run(idx);
  });

  // Close when clicking backdrop
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) overlay.remove();
  });

  btn_row.append(cancel_btn, confirm_btn);
  box.append(title, text, btn_row);
  overlay.appendChild(box);
  document.body.appendChild(overlay);
  cancel_btn.focus();
}


function delete_run(idx) {
  const run = state.runs[idx];
  if (!run) return;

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
      render_encounters();
      render_teams();
    }
    console.error("Failed to delete run:", error);
    alert("Could not delete the run because browser storage could not be updated.");
    render_manage_runs();
    return;
  }

  ui_callbacks.load_menu();
  render_manage_runs();
}

function export_run(idx) {
  const run = state.runs[idx];
  if (!run) {
    alert("Could not export this run because it no longer exists.");
    return;
  }

  const file_data = new Blob([JSON.stringify(run, null, 2)], {
    type: "application/json"
  });
  const download_url = URL.createObjectURL(file_data);
  const link = document.createElement("a");
  const safe_name = (run.name || `Run ${idx + 1}`).replace(/[<>:"\/\\|?*\x00-\x1F]/g, "-");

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
    run.last_played_at =
      typeof run.last_played_at === "string" &&
      !Number.isNaN(Date.parse(run.last_played_at))
        ? run.last_played_at
        : null;

    if (!["in_progress", "lost", "won"].includes(run.status)) {
      run.status = "in_progress";
    }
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

    ui_callbacks.load_menu();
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
      (run.rules === undefined ||
        (run.rules && typeof run.rules === "object" && !Array.isArray(run.rules))) &&
      (run.game_key === undefined || typeof run.game_key === "string") &&
      (run.player_1 === undefined || typeof run.player_1 === "string") &&
      (run.player_2 === undefined || typeof run.player_2 === "string") &&
      Array.isArray(run.encounters) &&
      run.encounters.every(
        encounter =>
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