import { state, TEAM_SIZE_MAX, SPRITE_UNKNOWN } from './state.js';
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
const filter_preview_slots = []; // Stores { img1, img2, clear_btn } for each filter box

export function init_team_filter_listeners() {
  teams_filter_array.forEach((input, idx) => {
    if (!input) return;

    const slot = document.createElement("div");
    slot.className = "filter_slot_card";

    // Top row: Pair sprites + '×' clear button
    const preview = document.createElement("div");
    preview.className = "filter_pair_preview";

    const img1 = document.createElement("img");
    img1.src = SPRITE_UNKNOWN;
    img1.className = "filter_pair_sprite";

    const link_icon = document.createElement("span");
    link_icon.className = "filter_pair_link";
    link_icon.textContent = "🔗";

    const img2 = document.createElement("img");
    img2.src = SPRITE_UNKNOWN;
    img2.className = "filter_pair_sprite";

    const clear_btn = document.createElement("button");
    clear_btn.type = "button";
    clear_btn.className = "filter_clear_btn";
    clear_btn.textContent = "X";
    clear_btn.title = "Clear filter";
    clear_btn.style.display = "none";
    clear_btn.addEventListener("click", () => {
      input.value = "";
      sync_filters_from_inputs();
    });

    preview.append(img1, link_icon, img2);
    input.parentNode.insertBefore(slot, input);
    slot.append(clear_btn, preview, input);

    filter_preview_slots[idx] = { img1, img2, clear_btn };

    input.addEventListener("input", () => {
      sync_filters_from_inputs();
    });
  });
}

function sync_filters_from_inputs() {
  state.filters_array = [];
  const current_run = state.runs[state.current_run_id];
  if (!current_run) return;

  const pkmn_to_encounter = new Map();
  current_run.encounters.forEach(enc => {
    if (enc.alive) {
      pkmn_to_encounter.set(enc.pokemon_1, enc);
      pkmn_to_encounter.set(enc.pokemon_2, enc);
    }
  });

  teams_filter_array.forEach((input, idx) => {
    if (!input) return;
    const preview = filter_preview_slots[idx];
    const pkmn = get_pokemon_data(input.value);
    const enc = pkmn ? pkmn_to_encounter.get(pkmn.index) : null;

    if (pkmn && enc) {
      if (!state.filters_array.includes(pkmn.index)) {
        state.filters_array.push(pkmn.index);
      }
      if (preview) {
        const p1 = state.pokedex[enc.pokemon_1];
        const p2 = state.pokedex[enc.pokemon_2];
        preview.img1.src = p1.sprite;
        preview.img1.title = p1.name;
        preview.img1.classList.add("active_sprite");

        preview.img2.src = p2.sprite;
        preview.img2.title = p2.name;
        preview.img2.classList.add("active_sprite");

        preview.clear_btn.style.display = "flex";
      }
    } else if (preview) {
      preview.img1.src = SPRITE_UNKNOWN;
      preview.img1.title = "";
      preview.img1.classList.remove("active_sprite");

      preview.img2.src = SPRITE_UNKNOWN;
      preview.img2.title = "";
      preview.img2.classList.remove("active_sprite");

      preview.clear_btn.style.display = input.value ? "flex" : "none";
    }
  });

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

  const rules = current_run.rules || {};
  const strict_team_types = rules.type_clause && rules.team_type_clause;
  const alive_pairs = [];
  current_run.encounters.forEach((enc, idx) => {
    if (!enc.alive) return;
    const p1 = state.pokedex[enc.pokemon_1];
    const p2 = state.pokedex[enc.pokemon_2];
    const p1_type = get_type_bit(p1.type1);
    const p2_type = get_type_bit(p2.type1);
    if (rules.type_clause && (p1_type & p2_type)) return;

    alive_pairs.push({
      idx,
      p1_type,
      p2_type,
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

  function backtrack(start_index, p1_used_mask, p2_used_mask, matched_required_count) {
    if (current_team.length >= 2 && matched_required_count === required_encounters.size) {
      results.push([...current_team]);
    }
    if (current_team.length === TEAM_SIZE_MAX) return;

    for (let i = start_index; i < alive_pairs.length; i++) {
      const pair = alive_pairs[i];
      if ((p1_used_mask & pair.p1_type) !== 0 || (p2_used_mask & pair.p2_type) !== 0) continue;
      if (strict_team_types) {
        const combined_used_mask = p1_used_mask | p2_used_mask;
        if ((combined_used_mask & pair.p1_type) !== 0 || (combined_used_mask & pair.p2_type) !== 0) continue;
        if ((pair.p1_type & pair.p2_type) !== 0) continue;
      }

      current_team.push(pair.idx);
      const next_matched = matched_required_count + (required_encounters.has(pair.idx) ? 1 : 0);
      backtrack(
        i + 1,
        p1_used_mask | pair.p1_type,
        p2_used_mask | pair.p2_type,
        next_matched
      );
      current_team.pop();
    }
  }

  backtrack(0, 0, 0, 0);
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

  const alive_encounter_positions = new Map();
  current_run.encounters.forEach((encounter, idx) => {
    if (encounter.alive) alive_encounter_positions.set(idx, alive_encounter_positions.size);
  });
  for (let size_idx = 1; size_idx < grouped.length; size_idx += 1) {
    grouped[size_idx] = grouped[size_idx].map(team => ({
      id: get_team_id(team, alive_encounter_positions),
      team
    }));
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
      slice.forEach(({ id, team }) => {
        container.appendChild(build_team_card(team, current_run, id));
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

function build_team_card(team, current_run, team_id) {
  const card = document.createElement("div");
  card.className = "team_";

  // Left: Player names
  const labels_col = document.createElement("div");
  labels_col.className = "team_labels_col";
  const team_id_label = document.createElement("span");
  team_id_label.className = "team_id";
  team_id_label.textContent = `#${team_id}`;
  team_id_label.title = `Team ID ${team_id}`;
  const player_1_name = document.createElement("span");
  player_1_name.className = "team_player_name";
  player_1_name.textContent = current_run.player_1;
  const link_label = document.createElement("span");
  link_label.className = "team_link_divider";
  link_label.textContent = "LINK";
  const player_2_name = document.createElement("span");
  player_2_name.className = "team_player_name";
  player_2_name.textContent = current_run.player_2;
  labels_col.append(player_1_name, link_label, player_2_name);
  card.append(team_id_label, labels_col);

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

  // Right: Unresisted Weaknesses (Red) & Strictly Neutral Types (White) per player
  const right_info = document.createElement("div");
  right_info.className = "team_extra_info";

  const { types, summary: p1_def } = analyze_player_defenses(p1_team, current_run.pokedex_key);
  const { summary: p2_def } = analyze_player_defenses(p2_team, current_run.pokedex_key);

  const player_1_coverage = document.createElement("div");
  player_1_coverage.className = "coverage_row";
  player_1_coverage.title = `${current_run.player_1}'s unresisted & neutral types`;
  player_1_coverage.innerHTML = format_unresisted_list(types, p1_def);

  const divider = document.createElement("div");
  divider.className = "coverage_divider";

  const player_2_coverage = document.createElement("div");
  player_2_coverage.className = "coverage_row";
  player_2_coverage.title = `${current_run.player_2}'s unresisted & neutral types`;
  player_2_coverage.innerHTML = format_unresisted_list(types, p2_def);

  right_info.append(player_1_coverage, divider, player_2_coverage);

  card.appendChild(right_info);
  return card;
}

function get_team_id(team, encounter_positions) {
  const team_size = team.length;
  const encounter_count = encounter_positions.size;
  let rank = 0;
  let previous_position = -1;

  team.forEach((encounter_idx, team_position) => {
    const position = encounter_positions.get(encounter_idx);
    if (position === undefined) {
      throw new Error(`Team references inactive encounter ${encounter_idx}.`);
    }

    for (let candidate = previous_position + 1; candidate < position; candidate += 1) {
      rank += count_combinations(
        encounter_count - candidate - 1,
        team_size - team_position - 1
      );
    }
    previous_position = position;
  });

  let size_offset = 0;
  for (let size = TEAM_SIZE_MAX; size > team_size; size -= 1) {
    size_offset += count_combinations(encounter_count, size);
  }
  return size_offset + rank + 1;
}

function count_combinations(total, selected) {
  if (selected < 0 || selected > total) return 0;
  let count = 1;
  for (let idx = 1; idx <= selected; idx += 1) {
    count = count * (total - idx + 1) / idx;
  }
  return Math.round(count);
}

function format_unresisted_list(types, def_summary) {
  const tags = [];

  // Show unresisted weaknesses first (Red), then strictly neutral types (White)
  const unresisted_weak = [];
  const strictly_neutral = [];

  for (const type of types) {
    const { imm, res, weak } = def_summary[type];
    if (imm === 0 && res === 0) {
      if (weak > 0) {
        unresisted_weak.push(`<span class="type_tag tag_weak" title="${weak} Pokémon weak, 0 resist/immune">${type.toUpperCase()}</span>`);
      } else {
        strictly_neutral.push(`<span class="type_tag tag_neutral" title="Strictly neutral (1x) across team">${type.toUpperCase()}</span>`);
      }
    }
  }

  const all_tags = [...unresisted_weak, ...strictly_neutral];
  return all_tags.length > 0
    ? all_tags.join("")
    : `<span class="coverage_complete">All types resisted!</span>`;
}
