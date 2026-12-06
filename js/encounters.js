import { state, encounter_template, TYPES_LOCATION, TYPES_FORMAT, TYPE_UNKNOWN, SPRITE_UNKNOWN } from './state.js';
import { save_data } from './storage.js';
import { get_pokemon_data, is_pokemon_dupe, check_encounter_location, check_encounter_name, is_encounter_valid, get_available_evolutions } from './rules.js';
import { update_teams, render_teams } from './teams.js';
import { attach_searchable_dropdown } from './dropdown.js';
import { normalize_text } from './utils.js';

const encounters_div = document.getElementById("encounters_div");
const encounters_pokemons_datalist = document.getElementById("encounters_pokemons_datalist");

let editing_idx = null; // Index de la carte en cours d'édition (-1 pour une nouvelle rencontre)
let draft_encounter = null;
const draft_encounter_changes = new Set();
const inline_editor_sync = new WeakMap();

export function render_encounters(animation_target = null, preserve_editor = false) {
  const current_run = state.runs[state.current_run_id];
  if (!current_run) {
    encounters_div.innerHTML = "";
    return;
  }

  const existing_editor = preserve_editor
    ? encounters_div.querySelector(".encounter_editing")
    : null;
  if (existing_editor && editing_idx >= 0) {
    const latest_encounter = current_run.encounters[editing_idx];
    if (latest_encounter) {
      ["location", "name", "pokemon_1", "pokemon_2", "alive"].forEach(field => {
        if (!draft_encounter_changes.has(field)) {
          draft_encounter[field] = latest_encounter[field];
        }
      });
    }
  }

  if (existing_editor) {
    inline_editor_sync.get(existing_editor)?.();
    Array.from(encounters_div.children)
      .filter(child => child !== existing_editor)
      .forEach(child => child.remove());
  } else {
    encounters_div.innerHTML = "";
  }

  encounters_pokemons_datalist.innerHTML = "";
  state.pokemon_pool = [];

  current_run.encounters.forEach((enc, idx) => {
    if (enc.alive) {
      const p1 = state.pokedex[enc.pokemon_1];
      const p2 = state.pokedex[enc.pokemon_2];
      [p1, p2].forEach(p => {
        const opt = document.createElement("option");
        opt.value = p.name;
        opt.dataset.icon = p.sprite;
        encounters_pokemons_datalist.appendChild(opt);
        state.pokemon_pool.push(p.index);
      });
    }
  });

  const species_names = new Map();
  state.pokedex.forEach(pokemon => {
    const species = pokemon.species ? normalize_text(pokemon.species) : "";
    if (!species) return;
    if (!species_names.has(species)) species_names.set(species, []);
    species_names.get(species).push(normalize_text(pokemon.name));
  });

  const query = normalize_text(document.getElementById("encounter_search").value);
  const ordered_encounters = current_run.encounters
    .map((enc, idx) => ({ enc, idx }))
    .reverse()
    .filter(({ enc, idx }) => {
      if (!query || idx === editing_idx) return true;
      const search_terms = [normalize_text(enc.location), normalize_text(enc.name)];
      [enc.pokemon_1, enc.pokemon_2].forEach(pokemon_idx => {
        const pokemon = state.pokedex[pokemon_idx];
        if (!pokemon) return;
        search_terms.push(normalize_text(pokemon.name));
        search_terms.push(...(species_names.get(pokemon.species ? normalize_text(pokemon.species) : "") || []));
      });
      return search_terms.some(term => term.includes(query));
    });

  const rendered_items = ordered_encounters.map(({ enc, idx }) => {
    if (idx === editing_idx && existing_editor) return existing_editor;
    return idx === editing_idx
      ? build_inline_editor(draft_encounter)
      : build_encounter_card(enc, idx, animation_target);
  });

  if (editing_idx === -1) {
    rendered_items.unshift(existing_editor || build_inline_editor(draft_encounter));
  } else if (editing_idx === null) {
    const add_card = document.createElement("button");
    add_card.type = "button";
    add_card.className = "encounter_add_card";
    add_card.innerHTML = `<span class="encounter_add_plus">+</span> New Encounter`;
    add_card.onclick = () => start_inline_edit(-1);
    rendered_items.unshift(add_card);
  }

  if (query && ordered_encounters.length === 0) {
    const empty_message = document.createElement("p");
    empty_message.className = "encounter_search_empty";
    empty_message.textContent = "No encounters match your search.";
    rendered_items.push(empty_message);
  }

  if (existing_editor) {
    const editor_position = rendered_items.indexOf(existing_editor);
    rendered_items.slice(0, editor_position)
      .forEach(item => encounters_div.insertBefore(item, existing_editor));
    rendered_items.slice(editor_position + 1)
      .forEach(item => encounters_div.appendChild(item));
  } else {
    encounters_div.replaceChildren(...rendered_items);
  }
}

document.getElementById("encounter_search").addEventListener("input", () => {
  render_encounters(null, true);
});

// Carte d'affichage normal
function build_encounter_card(enc, idx, animation_target) {
  const container = document.createElement("div");
  container.className = enc.alive ? "encounter_" : "encounter_ encounter_dead";

  const infos = document.createElement("div");
  infos.className = "encounter_infos";
  const location = document.createElement("p");
  location.className = "encounter_location";
  location.textContent = enc.location;
  const name = document.createElement("p");
  name.className = "encounter_name";
  name.textContent = enc.name || "—";
  infos.append(location, name);

  const p1 = state.pokedex[enc.pokemon_1];
  const p2 = state.pokedex[enc.pokemon_2];

  const div_buttons = document.createElement("div");
  div_buttons.className = "encounter_div_buttons";

  const btn_edit = document.createElement("button");
  btn_edit.textContent = "Edit";
  btn_edit.className = "encounter_buttons btn_edit";
  btn_edit.onclick = () => start_inline_edit(idx);

  const btn_state = document.createElement("button");
  btn_state.textContent = enc.alive ? "KO" : "Revive";
  btn_state.className = enc.alive ? "encounter_buttons btn_kill" : "encounter_buttons btn_revive";
  btn_state.onclick = () => toggle_encounter_state(idx);

  div_buttons.append(btn_edit, btn_state);
  container.append(
  infos,
  build_pokemon_display(p1, idx, 1, enc.alive, animation_target),
  build_pokemon_display(p2, idx, 2, enc.alive, animation_target),
  div_buttons
);

  return container;
}

// Formulaire d'édition directe dans la carte
function build_inline_editor(draft_enc) {
  const container = document.createElement("div");
  container.className = "encounter_ encounter_editing";
  const run = state.runs[state.current_run_id];

  // Colonne Infos (Lieu + Surnom)
  const infos = document.createElement("div");
  infos.className = "encounter_infos editing_infos";

  const input_loc = document.createElement("input");
  input_loc.type = "text";
  input_loc.placeholder = "Location (ex: Route 1)";
  input_loc.value = draft_enc.location;
  input_loc.className = "inline_input";
  let location_datalist = null;

  const location_warning = document.createElement("span");
  location_warning.className = "location_warning";
  location_warning.setAttribute("role", "status");
  location_warning.setAttribute("aria-live", "polite");
  location_warning.innerHTML = `
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 1.5 15 14H1L8 1.5Z" fill="currentColor"/>
      <path d="M7.25 5h1.5v4h-1.5zm0 5h1.5v1.5h-1.5z" fill="#131620"/>
    </svg>
    <span>Not in game data</span>
  `;
  location_warning.hidden = true;

  const input_name = document.createElement("input");
  input_name.type = "text";
  input_name.placeholder = "Nickname";
  input_name.value = draft_enc.name;
  input_name.className = "inline_input";
  input_name.addEventListener("input", () => {
    draft_encounter_changes.add("name");
    draft_enc.name = input_name.value;
  });

  if (run.game_key !== "free-run") {
    location_datalist = document.createElement("datalist");
    location_datalist.id = "encounter_locations_datalist";
    input_loc.setAttribute("list", location_datalist.id);
    fill_location_datalist(location_datalist, draft_enc.idx);
    infos.append(input_loc, location_datalist, location_warning, input_name);
  } else {
    infos.append(input_loc, input_name);
  }

  // Slots Pokémon 1 & 2 avec aperçu instantané
  let refresh_pokemon_options = () => {};
  const slot1 = build_pokemon_editor_slot(1, draft_enc, () => refresh_pokemon_options());
  const slot2 = build_pokemon_editor_slot(2, draft_enc, () => refresh_pokemon_options());
  refresh_pokemon_options = () => {
    slot1.refresh_options();
    slot2.refresh_options();
  };
  const update_location_warning = () => {
    const is_unlisted = Boolean(input_loc.value) && !is_valid_run_location(input_loc.value);
    input_loc.classList.toggle("unlisted_location", is_unlisted);
    location_warning.hidden = !is_unlisted;
  };
  input_loc.addEventListener("input", () => {
    draft_encounter_changes.add("location");
    draft_enc.location = input_loc.value;
    update_location_warning();
    refresh_pokemon_options();
  });
  update_location_warning();

  // Boutons Save / Cancel
  const div_buttons = document.createElement("div");
  div_buttons.className = "encounter_div_buttons";

  const btn_save = document.createElement("button");
  btn_save.textContent = "Save";
  btn_save.className = "encounter_buttons btn_save";
  btn_save.onclick = () => save_inline_encounter(slot1.input.value, slot2.input.value);

  const btn_cancel = document.createElement("button");
  btn_cancel.textContent = "Cancel";
  btn_cancel.className = "encounter_buttons btn_cancel";
  btn_cancel.onclick = () => cancel_inline_edit();

  div_buttons.append(btn_save, btn_cancel);
  container.append(infos, slot1.element, slot2.element, div_buttons);
  inline_editor_sync.set(container, () => {
    if (!draft_encounter_changes.has("location")) {
      input_loc.value = draft_enc.location;
      update_location_warning();
    }
    if (!draft_encounter_changes.has("name")) input_name.value = draft_enc.name;
    if (!draft_encounter_changes.has("pokemon_1")) slot1.sync_value();
    if (!draft_encounter_changes.has("pokemon_2")) slot2.sync_value();
    if (location_datalist) fill_location_datalist(location_datalist, draft_enc.idx);
    refresh_pokemon_options();
  });
  if (run.game_key !== "free-run") attach_searchable_dropdown(input_loc);
  attach_searchable_dropdown(slot1.input);
  attach_searchable_dropdown(slot2.input);
  return container;
}

function build_pokemon_editor_slot(slot_num, draft_enc, on_pokemon_change) {
  const pkmn_idx = slot_num === 1 ? draft_enc.pokemon_1 : draft_enc.pokemon_2;
  const pokemon_field = slot_num === 1 ? "pokemon_1" : "pokemon_2";
  const initial_pkmn = pkmn_idx !== null && pkmn_idx >= 0 ? state.pokedex[pkmn_idx] : null;

  const wrapper = document.createElement("div");
  wrapper.className = "encounter_pokemon_div editing_slot";
  const datalist = document.createElement("datalist");
  datalist.id = `encounter_pokedex_player_${slot_num}`;

  const preview_row = document.createElement("div");
  preview_row.className = "editing_preview_row";

  const img = document.createElement("img");
  img.className = "encounter_pokemon_div_img";
  img.src = initial_pkmn ? initial_pkmn.sprite : SPRITE_UNKNOWN;

  const types_div = document.createElement("div");
  types_div.className = "encounter_div_types";

  const t1 = document.createElement("img");
  t1.className = "encounter_pokemon_div_type";
  t1.src = `${TYPES_LOCATION}${initial_pkmn ? initial_pkmn.type1 : TYPE_UNKNOWN}${TYPES_FORMAT}`;

  const t2 = document.createElement("img");
  t2.className = "encounter_pokemon_div_type";
  t2.src = `${TYPES_LOCATION}${initial_pkmn && initial_pkmn.type2 ? initial_pkmn.type2 : TYPE_UNKNOWN}${TYPES_FORMAT}`;

  types_div.append(t1, t2);
  preview_row.append(img, types_div);

  const input = document.createElement("input");
  input.type = "text";
  input.setAttribute("list", datalist.id);
  input.placeholder = `Pokemon ${slot_num}`;
  input.value = initial_pkmn ? initial_pkmn.name : "";
  input.className = "inline_input inline_pkmn_input";

  input.addEventListener("input", () => {
    draft_encounter_changes.add(pokemon_field);
    const p = get_pokemon_data(input.value);
    if (p) {
      img.src = p.sprite;
      t1.src = `${TYPES_LOCATION}${p.type1}${TYPES_FORMAT}`;
      t2.src = `${TYPES_LOCATION}${p.type2 ?? TYPE_UNKNOWN}${TYPES_FORMAT}`;
      if (slot_num === 1) draft_enc.pokemon_1 = p.index;
      else draft_enc.pokemon_2 = p.index;
      on_pokemon_change();
    }
  });

  const sync_value = () => {
    const pokemon_idx = slot_num === 1 ? draft_enc.pokemon_1 : draft_enc.pokemon_2;
    const pokemon = pokemon_idx !== null && pokemon_idx >= 0 ? state.pokedex[pokemon_idx] : null;
    input.value = pokemon ? pokemon.name : "";
    img.src = pokemon ? pokemon.sprite : SPRITE_UNKNOWN;
    t1.src = `${TYPES_LOCATION}${pokemon ? pokemon.type1 : TYPE_UNKNOWN}${TYPES_FORMAT}`;
    t2.src = `${TYPES_LOCATION}${pokemon && pokemon.type2 ? pokemon.type2 : TYPE_UNKNOWN}${TYPES_FORMAT}`;
  };

  wrapper.append(preview_row, input, datalist);
  const refresh_options = () => fill_pokemon_datalist(datalist, slot_num, draft_enc);
  refresh_options();
  return { element: wrapper, input, refresh_options, sync_value };
}

function fill_location_datalist(datalist, exclude_encounter_idx) {
  const run = state.runs[state.current_run_id];
  const locations_by_name = new Map();
  [run.player_1_version, run.player_2_version].forEach(version => {
    const game = state.games[version];
    game?.locations?.forEach(location => {
      if (!locations_by_name.has(location.name)) locations_by_name.set(location.name, location);
    });
  });

  datalist.replaceChildren();
  const used_locations = new Set(run.encounters
    .filter((enc, idx) => idx !== exclude_encounter_idx)
    .map(enc => normalize_text(enc.location)));
  [...locations_by_name.keys()]
    .sort((a, b) =>
      Number(used_locations.has(normalize_text(a))) - Number(used_locations.has(normalize_text(b))) ||
      a.localeCompare(b)
    )
    .forEach(location_name => {
      const option = document.createElement("option");
      option.value = location_name;
      if (used_locations.has(normalize_text(location_name))) option.dataset.badge = "DONE";
      datalist.appendChild(option);
    });
}

function fill_pokemon_datalist(datalist, slot_num, draft_enc) {
  const run = state.runs[state.current_run_id];
  const version = slot_num === 1 ? run.player_1_version : run.player_2_version;
  const is_game_run = run.game_key !== "free-run";
  const normalized_location = normalize_text(draft_enc.location);
  const location = state.games[version]?.locations?.find(item =>
    normalize_text(item.name) === normalized_location
  );
  const available_names = !is_game_run || run.rules?.random_encounters || !draft_enc.location || !location
    ? null
    : new Set(location?.encounters || []);

  const pokemon_list = [...state.pokedex].map(pokemon => ({
    pokemon,
    is_available: !available_names || available_names.has(pokemon.name)
  }));
  pokemon_list.sort((a, b) => Number(b.is_available) - Number(a.is_available));

  datalist.replaceChildren();
  pokemon_list.forEach(({ pokemon, is_available }) => {
    const option = document.createElement("option");
    option.value = pokemon.name;
    option.dataset.icon = pokemon.sprite;
    if (is_pokemon_dupe(pokemon, slot_num, draft_enc.idx)) {
      option.dataset.badge = "DUPE";
    }

    const other_idx = slot_num === 1 ? draft_enc.pokemon_2 : draft_enc.pokemon_1;
    const other_pokemon = state.pokedex[other_idx];
    if (run.rules?.species_clause && other_pokemon?.species === pokemon.species) {
      option.dataset.badge = "DUPE";
    }
    if (available_names && !is_available) option.dataset.muted = "true";
    datalist.appendChild(option);
  });
}

function build_pokemon_display(p, enc_idx, slot_num, is_alive, animation_target) {
  const div = document.createElement("div");
  div.className = "encounter_pokemon_div";

  // Left side (opposite typing): Custom "UP" Evolve button if evolutions exist & Pokémon is alive
  const evolutions = is_alive ? get_available_evolutions(p) : [];
  if (evolutions.length > 0) {
    const btn_evo = document.createElement("button");
    btn_evo.type = "button";
    btn_evo.className = "btn_evolve_pkmn";
    btn_evo.title = evolutions.length === 1
      ? `Evolve into ${evolutions[0].name}`
      : `Choose evolution (${evolutions.map(e => e.name).join(", ")})`;

    btn_evo.innerHTML = `
      <svg class="btn_evolve_icon" viewBox="0 0 11 11" shape-rendering="crispEdges" aria-hidden="true">
        <path d="M5 1h1v1H5zM4 2h3v1H4zM3 3h5v1H3zM2 4h7v1H2z" fill="currentColor"/>
        <path d="M1 6h1v3h2V6h1v4H1zM6 6h4v3H7v2H6zm1 1v1h2V7z" fill="currentColor"/>
      </svg>
    `;

    btn_evo.addEventListener("click", (e) => {
      e.stopPropagation();
      if (evolutions.length === 1) {
        evolve_pokemon_slot(enc_idx, slot_num, evolutions[0].index);
      } else {
        open_evolution_picker(btn_evo, evolutions, (chosen_idx) => {
          evolve_pokemon_slot(enc_idx, slot_num, chosen_idx);
        });
      }
    });
    div.appendChild(btn_evo);
  }

  // Center: Sprite
  const img = document.createElement("img");
  img.src = p.sprite;
  img.className = animation_target?.encounter_idx === enc_idx && animation_target.slot_num === slot_num
    ? "encounter_pokemon_div_img pokemon_evolving"
    : "encounter_pokemon_div_img";
  img.title = p.name;
  div.appendChild(img);

  // Right side: Types (only render type2 if present)
  const types_div = document.createElement("div");
  types_div.className = "encounter_div_types";
  types_div.innerHTML = `
    <img src="${TYPES_LOCATION}${p.type1}${TYPES_FORMAT}" class="encounter_pokemon_div_type">
    ${p.type2 && p.type2 !== TYPE_UNKNOWN
      ? `<img src="${TYPES_LOCATION}${p.type2}${TYPES_FORMAT}" class="encounter_pokemon_div_type">`
      : ""}
  `;
  div.appendChild(types_div);


  return div;
}

function evolve_pokemon_slot(enc_idx, slot_num, new_pkmn_idx) {
  const run = state.runs[state.current_run_id];
  const enc = run.encounters[enc_idx];
  if (!enc) return;

  const pokemon = state.pokedex[new_pkmn_idx];
  if (is_pokemon_dupe(pokemon, slot_num, enc_idx)) {
    return alert(`Player ${slot_num} already has this species !`);
  }
  const partner_idx = slot_num === 1 ? enc.pokemon_2 : enc.pokemon_1;
  const partner = state.pokedex[partner_idx];
  if (run.rules?.species_clause && partner.species === pokemon.species) {
    return alert("Both pokemons share the same species !");
  }
  if (run.rules?.type_clause && partner.type1 === pokemon.type1) {
    return alert("Both pokemons share the same type 1 !");
  }

  if (slot_num === 1) enc.pokemon_1 = new_pkmn_idx;
  else enc.pokemon_2 = new_pkmn_idx;

  save_data();
  render_encounters({ encounter_idx: enc_idx, slot_num });
  render_teams();
}

function open_evolution_picker(anchor_btn, evolutions, on_select) {
  document.querySelectorAll(".evo_picker_menu").forEach(el => el.remove());

  const menu = document.createElement("div");
  menu.className = "evo_picker_menu";

  evolutions.forEach(evo => {
    const item = document.createElement("div");
    item.className = "evo_picker_item";
    item.innerHTML = `
      <img src="${evo.sprite}" class="custom_dropdown_icon">
      <span>${evo.name}</span>
    `;
    item.addEventListener("mousedown", (e) => {
      e.preventDefault();
      menu.remove();
      on_select(evo.index);
    });
    menu.appendChild(item);
  });

  document.body.appendChild(menu);
  const rect = anchor_btn.getBoundingClientRect();
  menu.style.left = `${rect.left}px`;
  menu.style.top = `${rect.bottom + 4}px`;

  const close_handler = () => {
    menu.remove();
    document.removeEventListener("mousedown", close_handler);
  };
  setTimeout(() => document.addEventListener("mousedown", close_handler), 0);
}

export function start_inline_edit(idx = -1) {
  editing_idx = idx;
  draft_encounter_changes.clear();

  if (idx < 0) {
    draft_encounter = { ...encounter_template, pokemon_1: null, pokemon_2: null };
  } else {
    draft_encounter = { ...state.runs[state.current_run_id].encounters[idx] };
  }
  render_encounters();
}


export function cancel_inline_edit(render = true) {
  editing_idx = null;
  draft_encounter = null;
  draft_encounter_changes.clear();
  if (render) render_encounters();
}

function save_inline_encounter(p1_name, p2_name) {
  const obj = draft_encounter;
  if (!obj.location.trim()) return alert("Must enter a location name !");
  obj.location = find_run_location(obj.location)?.name || obj.location;
  if (!check_encounter_location(obj)) return alert("You need to choose a unique location !");
  if (obj.name && !check_encounter_name(obj)) return alert("You need to choose a unique nickname !");
  if (!get_pokemon_data(p1_name)) return alert("Pokemon 1 isn't in the dex !");
  if (!get_pokemon_data(p2_name)) return alert("Pokemon 2 isn't in the dex !");
  if (!is_encounter_valid(obj)) return;

  const encounters = state.runs[state.current_run_id].encounters;
  const is_new = obj.idx < 0;

  if (is_new) {
    obj.idx = encounters.length;
    encounters.push(obj);
  } else {
    const updated_encounter = { ...encounters[obj.idx] };
    draft_encounter_changes.forEach(field => {
      updated_encounter[field] = obj[field];
    });
    encounters[obj.idx] = updated_encounter;
  }

  draft_encounter_changes.clear();
  editing_idx = null;
  draft_encounter = null;
  update_teams(obj.idx, is_new);
  save_data();
  render_encounters();

}

function is_valid_run_location(location_name) {
  const run = state.runs[state.current_run_id];
  if (run.game_key === "free-run") return true;
  return Boolean(find_run_location(location_name));
}

function find_run_location(location_name) {
  const run = state.runs[state.current_run_id];
  const normalized_location = normalize_text(location_name);
  return [run.player_1_version, run.player_2_version]
    .flatMap(version => state.games[version]?.locations || [])
    .find(location => normalize_text(location.name) === normalized_location) || null;
}

export function toggle_encounter_state(idx) {
  const encounters = state.runs[state.current_run_id].encounters;
  if (idx == null || idx < 0 || idx >= encounters.length) return;

  encounters[idx].alive = !encounters[idx].alive;
  save_data();
  render_encounters();
  render_teams();
}
