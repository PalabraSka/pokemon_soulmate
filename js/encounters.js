import { state, encounter_template, TYPES_LOCATION, TYPES_FORMAT, TYPE_UNKNOWN, SPRITE_UNKNOWN } from './state.js';
import { save_data } from './storage.js';
import { get_pokemon_data, check_encounter_location, check_encounter_name, is_encounter_valid } from './rules.js';
import { update_teams, render_teams } from './teams.js';
import { attach_searchable_dropdown } from './dropdown.js';
import { load_datalist_pokedex } from './ui.js';

const encounters_div = document.getElementById("encounters_div");
const encounters_pokemons_datalist = document.getElementById("encounters_pokemons_datalist");

let editing_idx = null; // Index de la carte en cours d'édition (-1 pour une nouvelle rencontre)

export function render_encounters() {
  encounters_div.innerHTML = "";
  const current_run = state.runs[state.current_run_id];
  if (!current_run) return;

  encounters_pokemons_datalist.innerHTML = "";
  state.pokemon_pool = [];

  current_run.encounters.forEach((enc, idx) => {
    // Remplissage du pool pour les filtres d'équipe si vivant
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

    // Si cette carte est celle en cours d'édition, on affiche le formulaire en ligne
    if (editing_idx === idx) {
      encounters_div.appendChild(build_inline_editor(state.pop_up_encounter_object, false));
    } else {
      encounters_div.appendChild(build_encounter_card(enc, idx));
    }
  });

  // Nouvelle rencontre (editing_idx === -1) affichée tout en bas de la liste
  if (editing_idx === -1) {
    encounters_div.appendChild(build_inline_editor(state.pop_up_encounter_object, true));
  }
}

// Carte d'affichage normal
function build_encounter_card(enc, idx) {
  const container = document.createElement("div");
  container.className = enc.alive ? "encounter_" : "encounter_ encounter_dead";

  const infos = document.createElement("div");
  infos.className = "encounter_infos";
  infos.innerHTML = `
    <p class="encounter_location">${enc.location}</p>
    <p class="encounter_name">${enc.name || "—"}</p>
  `;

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
  container.append(infos, build_pokemon_display(p1), build_pokemon_display(p2), div_buttons);
  return container;
}

// Formulaire d'édition directe dans la carte
function build_inline_editor(draft_enc, is_new) {
  const container = document.createElement("div");
  container.className = "encounter_ encounter_editing";

  // Colonne Infos (Lieu + Surnom)
  const infos = document.createElement("div");
  infos.className = "encounter_infos editing_infos";

  const input_loc = document.createElement("input");
  input_loc.type = "text";
  input_loc.placeholder = "Location (ex: Route 1)";
  input_loc.value = draft_enc.location;
  input_loc.className = "inline_input";
  input_loc.addEventListener("input", () => { draft_enc.location = input_loc.value; });

  const input_name = document.createElement("input");
  input_name.type = "text";
  input_name.placeholder = "Nickname";
  input_name.value = draft_enc.name;
  input_name.className = "inline_input";
  input_name.addEventListener("input", () => { draft_enc.name = input_name.value; });

  infos.append(input_loc, input_name);
  attach_searchable_dropdown(input_loc);

  // Slots Pokémon 1 & 2 avec aperçu instantané
  const slot1 = build_pokemon_editor_slot(1, draft_enc);
  const slot2 = build_pokemon_editor_slot(2, draft_enc);

    // Boutons Save (V) / Cancel (X) côte à côte + Delete en dessous si existant
  const div_buttons = document.createElement("div");
  div_buttons.className = "encounter_div_buttons";

  const split_row = document.createElement("div");
  split_row.className = "encounter_split_buttons";

  const btn_save = document.createElement("button");
  btn_save.textContent = "V";
  btn_save.title = "Save changes";
  btn_save.className = "encounter_buttons btn_save";
  btn_save.onclick = () => save_inline_encounter(slot1.input.value, slot2.input.value);

  const btn_cancel = document.createElement("button");
  btn_cancel.textContent = "X";
  btn_cancel.title = "Cancel changes";
  btn_cancel.className = "encounter_buttons btn_cancel";
  btn_cancel.onclick = () => cancel_inline_edit();

  split_row.append(btn_save, btn_cancel);
  div_buttons.appendChild(split_row);

  if (!is_new) {
    const btn_delete = document.createElement("button");
    btn_delete.textContent = "Delete";
    btn_delete.title = "Delete encounter";
    btn_delete.className = "encounter_buttons btn_delete";
    btn_delete.onclick = () => delete_encounter(draft_enc.idx);
    div_buttons.appendChild(btn_delete);
  }

  container.append(infos, slot1.element, slot2.element, div_buttons);
  return container;
}

function build_pokemon_editor_slot(slot_num, draft_enc) {
  const pkmn_idx = slot_num === 1 ? draft_enc.pokemon_1 : draft_enc.pokemon_2;
  const initial_pkmn = pkmn_idx !== null && pkmn_idx >= 0 ? state.pokedex[pkmn_idx] : null;

  const wrapper = document.createElement("div");
  wrapper.className = "encounter_pokemon_div editing_slot";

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
  input.setAttribute("list", "datalist_pokedex");
  input.placeholder = `Pokemon ${slot_num}`;
  input.value = initial_pkmn ? initial_pkmn.name : "";
  input.className = "inline_input inline_pkmn_input";

  input.addEventListener("input", () => {
    const p = get_pokemon_data(input.value);
    if (p) {
      img.src = p.sprite;
      t1.src = `${TYPES_LOCATION}${p.type1}${TYPES_FORMAT}`;
      t2.src = `${TYPES_LOCATION}${p.type2 ?? TYPE_UNKNOWN}${TYPES_FORMAT}`;
      if (slot_num === 1) draft_enc.pokemon_1 = p.index;
      else draft_enc.pokemon_2 = p.index;
    }
  });

  wrapper.append(preview_row, input);
  attach_searchable_dropdown(input);
  return { element: wrapper, input };
}

function build_pokemon_display(p) {
  const div = document.createElement("div");
  div.className = "encounter_pokemon_div";
  const t2 = p.type2 ?? TYPE_UNKNOWN;
  div.innerHTML = `
    <img src="${p.sprite}" class="encounter_pokemon_div_img" title="${p.name}">
    <div class="encounter_div_types">
      <img src="${TYPES_LOCATION}${p.type1}${TYPES_FORMAT}" class="encounter_pokemon_div_type">
      <img src="${TYPES_LOCATION}${t2}${TYPES_FORMAT}" class="encounter_pokemon_div_type">
    </div>`;
  return div;
}

// Déclenchée par le bouton "New encounter" ou "Edit"
export function open_encounter_pop_up(idx = -1) {
  start_inline_edit(idx);
}

export function start_inline_edit(idx = -1) {
  editing_idx = idx;
  if (idx < 0) {
    state.pop_up_encounter_object = { ...encounter_template, pokemon_1: null, pokemon_2: null };
  } else {
    state.pop_up_encounter_object = { ...state.runs[state.current_run_id].encounters[idx] };
  }
  render_encounters();

  if (idx === -1 && encounters_div.lastElementChild) {
    encounters_div.lastElementChild.scrollIntoView({ behavior: "smooth", block: "center" });
  }
}


export function cancel_inline_edit() {
  editing_idx = null;
  state.pop_up_encounter_object = null;
  render_encounters();
}

function save_inline_encounter(p1_name, p2_name) {
  const obj = state.pop_up_encounter_object;
  if (!obj.location.trim()) return alert("Must enter a location name !");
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
    encounters[obj.idx] = obj;
  }

  editing_idx = null;
  update_teams(obj.idx, is_new);
  save_data();
  render_encounters();
}

export function toggle_encounter_state(idx) {
  const encounters = state.runs[state.current_run_id].encounters;
  if (idx == null || idx < 0 || idx >= encounters.length) return;

  encounters[idx].alive = !encounters[idx].alive;
  save_data();
  render_encounters();
  render_teams();
}

export function init_encounter_listeners() {
  // Plus besoin d'écouteurs statiques car ils sont attachés dynamiquement lors de l'édition en ligne
}

export function delete_encounter(idx) {
  const encounters = state.runs[state.current_run_id].encounters;
  if (idx == null || idx < 0 || idx >= encounters.length) return;

  if (!confirm(`Delete ${encounters[idx].location}?`)) return;

  encounters.splice(idx, 1);
  // Re-index remaining encounters so idx always matches array position
  encounters.forEach((enc, i) => { enc.idx = i; });

  editing_idx = null;
  state.pop_up_encounter_object = null;

  save_data();
  load_datalist_pokedex();
  render_encounters();
  render_teams();
}

