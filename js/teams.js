import { state, TEAM_SIZE_MAX, TYPES_LOCATION, TYPES_FORMAT } from './state.js';
import { get_pokemon_data } from './rules.js';
import { analyze_player_defenses } from './type_chart.js';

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

const BATCH_SIZE = 24;

export function update_teams() {
  refresh_filter_dropdown_options();
  render_teams();
}

/**
 * Attaches live 'input' listeners to all team filter fields so filtering
 * happens dynamically without needing a "Filter" button.
 */
export function init_team_filter_listeners() {
  teams_filter_array.forEach(input => {
    if (!input) return;
    input.addEventListener("input", () => {
      sync_filters_from_inputs();
    });
  });
}

function sync_filters_from_inputs() {
  state.filters_array = [];
  const current_run = state.runs[state.current_run_id];
  if (!current_run) return;

  // Build set of all currently alive Pokémon indices
  const alive_indices = new Set();
  current_run.encounters.forEach(enc => {
    if (enc.alive) {
      alive_indices.add(enc.pokemon_1);
      alive_indices.add(enc.pokemon_2);
    }
  });

  for (const input of teams_filter_array) {
    if (!input) continue;
    const pkmn = get_pokemon_data(input.value);
    if (pkmn && alive_indices.has(pkmn.index)) {
      if (!state.filters_array.includes(pkmn.index)) {
        state.filters_array.push(pkmn.index);
      }
    }
  }

  refresh_filter_dropdown_options();
  render_teams();
}


// Kept as an alias for backward compatibility
export function build_filter_array() {
  sync_filters_from_inputs();
}

/**
 * Rebuilds `encounters_pokemons_datalist` so that any Pokémon already selected
 * in a filter—along with its Soul-Link partner—is excluded from other filter dropdowns.
 */
export function refresh_filter_dropdown_options() {
  const datalist = document.getElementById("encounters_pokemons_datalist");
  const current_run = state.runs[state.current_run_id];
  if (!datalist || !current_run) return;

  // Build set of Pokémon indices to exclude (selected Pokémon + their linked partners)
  const excluded_indices = new Set();
  for (const selected_idx of state.filters_array) {
    excluded_indices.add(selected_idx);
    const enc = current_run.encounters.find(
      e => e.alive && (e.pokemon_1 === selected_idx || e.pokemon_2 === selected_idx)
    );
    if (enc) {
      excluded_indices.add(enc.pokemon_1);
      excluded_indices.add(enc.pokemon_2);
    }
  }

  datalist.innerHTML = "";
  current_run.encounters.forEach(enc => {
    if (!enc.alive) return;
    [enc.pokemon_1, enc.pokemon_2].forEach(p_idx => {
      if (excluded_indices.has(p_idx)) return;
      const p = state.pokedex[p_idx];
      if (!p) return;

      const opt = document.createElement("option");
      opt.value = p.name;
      opt.dataset.icon = p.sprite;
      datalist.appendChild(opt);
    });
  });
}

function generate_legal_teams(current_run) {
  const type_to_bit = new Map();
  const get_type_bit = (type) => {
    if (!type) return 0;
    if (!type_to_bit.has(type)) {
      type_to_bit.set(type, 1 << type_to_bit.size);
    }
    return type_to_bit.get(type);
  };

  const alive_pairs = [];
  current_run.encounters.forEach((enc, idx) => {
    if (!enc.alive) return;
    const p1 = state.pokedex[enc.pokemon_1];
    const p2 = state.pokedex[enc.pokemon_2];
    const bit1 = get_type_bit(p1.type1);
    const bit2 = get_type_bit(p2.type1);
    if (bit1 & bit2) return;

    alive_pairs.push({
      idx,
      mask: bit1 | bit2,
      p1_idx: enc.pokemon_1,
      p2_idx: enc.pokemon_2
    });
  });

  const required_encounters = new Set();
  for (const required_pkmn of state.filters_array) {
    const match = alive_pairs.find(p => p.p1_idx === required_pkmn || p.p2_idx === required_pkmn);
    if (!match) return [];
    required_encounters.add(match.idx);
  }

  const results = [];
  const current_team = [];

  function backtrack(start_index, used_mask, matched_required_count) {
    if (current_team.length >= 2 && matched_required_count === required_encounters.size) {
      results.push([...current_team]);
    }
    if (current_team.length === TEAM_SIZE_MAX) return;

    for (let i = start_index; i < alive_pairs.length; i++) {
      const pair = alive_pairs[i];
      if ((used_mask & pair.mask) !== 0) continue;

      current_team.push(pair.idx);
      const next_matched = matched_required_count + (required_encounters.has(pair.idx) ? 1 : 0);
      backtrack(i + 1, used_mask | pair.mask, next_matched);
      current_team.pop();
    }
  }

  backtrack(0, 0, 0);
  return results;
}

export function render_teams() {
  teams_div_array.forEach(el => { if (el) el.innerHTML = ""; });
  const current_run = state.runs[state.current_run_id];
  if (!current_run) return;

  refresh_filter_dropdown_options();
  const legal_teams = generate_legal_teams(current_run);

  const grouped = [[], [], [], [], [], []];
  for (const team of legal_teams) {
    grouped[team.length - 1].push(team);
  }

  grouped.forEach((teams_of_size, size_idx) => {
    if (size_idx === 0) return; // Ignore Teams of 1
    const container = teams_div_array[size_idx];
    if (!container) return;

    // Style the section heading right above each teams_div as "Teams of X (N) ───────"
    const heading = container.previousElementSibling;
    if (heading && heading.tagName.startsWith("H")) {
      const base_title = heading.dataset.baseTitle || heading.textContent.replace(/\s*\(\d+\)$/, "").trim();
      heading.dataset.baseTitle = base_title;
      heading.className = "teams_section_header";
      heading.innerHTML = `
        <span class="teams_section_title">${base_title} (${teams_of_size.length})</span>
        <span class="teams_section_line"></span>
      `;
    }

    if (teams_of_size.length === 0) {
      container.innerHTML = `<p class="teams_empty_msg">None</p>`;
      return;
    }

    let rendered_count = 0;

    const render_next_batch = () => {
      const slice = teams_of_size.slice(rendered_count, rendered_count + BATCH_SIZE);
      slice.forEach(team => {
        container.appendChild(build_team_card(team, current_run));
      });
      rendered_count += slice.length;

      const old_btn = container.querySelector(".btn_show_more_teams");
      if (old_btn) old_btn.remove();

      if (rendered_count < teams_of_size.length) {
        const remaining = teams_of_size.length - rendered_count;
        const btn_more = document.createElement("button");
        btn_more.className = "btn_show_more_teams";
        btn_more.textContent = `Show more (${remaining} left)`;
        btn_more.onclick = render_next_batch;
        container.appendChild(btn_more);
      }
    };

    render_next_batch();
  });
}

function build_team_card(team, current_run) {
  const card = document.createElement("div");
  card.className = "team_";

  // Left: Player names
  const labels_col = document.createElement("div");
  labels_col.className = "team_labels_col";
  labels_col.innerHTML = `
    <span class="team_player_name">${current_run.player_1}</span>
    <span class="team_link_divider">LINK</span>
    <span class="team_player_name">${current_run.player_2}</span>
  `;
  card.appendChild(labels_col);

  // Center: Linked Pokémon pairs
  const pairs_row = document.createElement("div");
  pairs_row.className = "team_pairs_row";

  const p1_team = [];
  const p2_team = [];

  for (const enc_idx of team) {
    const enc = current_run.encounters[enc_idx];
    const p1 = state.pokedex[enc.pokemon_1];
    const p2 = state.pokedex[enc.pokemon_2];
    p1_team.push(p1);
    p2_team.push(p2);

    const pair_col = document.createElement("div");
    pair_col.className = "team_pair_col";
    pair_col.title = `${enc.location}${enc.name ? ` (${enc.name})` : ""}: ${p1.name} & ${p2.name}`;

    pair_col.innerHTML = `
      <div class="team_pokemon_slot">
        <img src="${p1.sprite}" alt="${p1.name}" class="team_pokemon_div_img">
      </div>
      <div class="team_pair_connector"></div>
      <div class="team_pokemon_slot">
        <img src="${p2.sprite}" alt="${p2.name}" class="team_pokemon_div_img">
      </div>
    `;
    pairs_row.appendChild(pair_col);
  }
  card.appendChild(pairs_row);

    // Right: Defensive Coverage Matrix adapted to the run's generation
  const right_info = document.createElement("div");
  right_info.className = "team_extra_info";

  const { types, summary: p1_def } = analyze_player_defenses(p1_team, current_run.pokedex_key);
  const { summary: p2_def } = analyze_player_defenses(p2_team, current_run.pokedex_key);

  const matrix = document.createElement("div");
  matrix.className = "type_matrix";
  // Ajuste dynamiquement la grille à 15, 17 ou 18 colonnes selon la génération
  matrix.style.gridTemplateColumns = `repeat(${types.length}, minmax(26px, 1fr))`;

  for (const type of types) {
    const col = document.createElement("div");
    col.className = "type_matrix_col";

    const d1 = p1_def[type];
    const d2 = p2_def[type];

    col.innerHTML = `
      <div class="type_matrix_cell" title="${current_run.player_1} vs ${type}: ${d1.imm} Imm, ${d1.res} Res, ${d1.weak} Weak">
        ${format_defense_badges(d1)}
      </div>
      <img src="${TYPES_LOCATION}${type}${TYPES_FORMAT}" alt="${type}" title="${type.toUpperCase()}" class="type_matrix_icon">
      <div class="type_matrix_cell" title="${current_run.player_2} vs ${type}: ${d2.imm} Imm, ${d2.res} Res, ${d2.weak} Weak">
        ${format_defense_badges(d2)}
      </div>
    `;
    matrix.appendChild(col);
  }

  right_info.appendChild(matrix);
  card.appendChild(right_info);

  return card;
}

function format_defense_badges({ imm, res, weak }) {
  const parts = [];
  if (imm > 0)  parts.push(`<span class="def_badge def_imm">${imm}</span>`);
  if (res > 0)  parts.push(`<span class="def_badge def_res">${res}</span>`);
  if (weak > 0) parts.push(`<span class="def_badge def_weak">${weak}</span>`);
  return parts.length > 0 ? parts.join("") : `<span class="def_neutral">-</span>`;
}

