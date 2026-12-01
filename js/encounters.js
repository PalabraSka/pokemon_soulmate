import { state, encounter_template, TYPES_LOCATION, TYPES_FORMAT, TYPE_UNKNOWN, SPRITE_UNKNOWN } from './state.js';
import { save_data } from './storage.js';
import { get_pokemon_data, check_encounter_location, check_encounter_name, is_encounter_valid } from './rules.js';
import { update_teams, render_teams } from './teams.js';
import { toggle_pop_up } from './ui.js';

const encounters_div = document.getElementById("encounters_div");
const encounters_pokemons_datalist = document.getElementById("encounters_pokemons_datalist");
const pop_up_encounter = document.getElementById("pop-up_encounter");
const pop_up_encounter_location = document.getElementById("encounter_location");
const pop_up_encounter_name = document.getElementById("encounter_name");
const pop_up_encounter_pokemon1 = document.getElementById("encounter_pokemon_1");
const pop_up_encounter_pokemon1_img = document.getElementById("encounter_pokemon_1_img");
const pop_up_encounter_pokemon1_type1 = document.getElementById("encounter_pokemon_1_type_1");
const pop_up_encounter_pokemon1_type2 = document.getElementById("encounter_pokemon_1_type_2");
const pop_up_encounter_pokemon2 = document.getElementById("encounter_pokemon_2");
const pop_up_encounter_pokemon2_img = document.getElementById("encounter_pokemon_2_img");
const pop_up_encounter_pokemon2_type1 = document.getElementById("encounter_pokemon_2_type_1");
const pop_up_encounter_pokemon2_type2 = document.getElementById("encounter_pokemon_2_type_2");

export function render_encounters() {
  encounters_div.innerHTML = "";
  const current_run = state.runs[state.current_run_id];
  if (!current_run || current_run.encounters.length === 0) return;

  encounters_pokemons_datalist.innerHTML = "";
  state.pokemon_pool = [];

  current_run.encounters.forEach((enc, idx) => {
    const container = document.createElement("div");
    container.className = "encounter_";
    if (!enc.alive) container.style.background = "#555555";

    const infos = document.createElement("div");
    infos.className = "encounter_infos";
    infos.innerHTML = `<p class="encounter_location">${enc.location}</p><p class="encounter_name">${enc.name}</p>`;

    const p1 = state.pokedex[enc.pokemon_1];
    const p2 = state.pokedex[enc.pokemon_2];

    const div_buttons = document.createElement("div");
    div_buttons.className = "encounter_div_buttons";

    const btn_edit = document.createElement("button");
    btn_edit.textContent = "edit";
    btn_edit.className = "encounter_buttons";
    btn_edit.onclick = () => open_encounter_pop_up(idx);

    const btn_state = document.createElement("button");
    btn_state.className = "encounter_buttons";
    btn_state.onclick = () => toggle_encounter_state(idx);

    if (enc.alive) {
      btn_state.textContent = "kill";
      [p1, p2].forEach(p => {
        const opt = document.createElement("option");
        opt.value = p.name;
        encounters_pokemons_datalist.appendChild(opt);
        state.pokemon_pool.push(p.index);
      });
    } else {
      btn_state.textContent = "revive";
    }

    div_buttons.append(btn_edit, btn_state);
    container.append(infos, build_pokemon_card(p1), build_pokemon_card(p2), div_buttons);
    encounters_div.appendChild(container);
  });
}

function build_pokemon_card(p) {
  const div = document.createElement("div");
  div.className = "encounter_pokemon_div";
  const t2 = p.type2 ?? TYPE_UNKNOWN;
  div.innerHTML = `
    <img src="${p.sprite}" class="encounter_pokemon_div_img">
    <div class="encounter_div_types">
      <img src="${TYPES_LOCATION}${p.type1}${TYPES_FORMAT}" class="encounter_pokemon_div_type">
      <img src="${TYPES_LOCATION}${t2}${TYPES_FORMAT}" class="encounter_pokemon_div_type">
    </div>`;
  return div;
}

export function toggle_encounter_state(idx, force_state = null) {
  const encounters = state.runs[state.current_run_id].encounters;
  if (idx == null || idx < 0 || idx >= encounters.length) return;

  encounters[idx].alive = typeof force_state === "boolean" ? force_state : !encounters[idx].alive;
  save_data();
  render_encounters();
  render_teams();
}

export function open_encounter_pop_up(idx = -1) {
  if (idx < 0) {
    state.pop_up_encounter_object = { ...encounter_template, pokemon_1: null, pokemon_2: null };
    render_encounter_pop_up(null);
  } else {
    state.pop_up_encounter_object = { ...state.runs[state.current_run_id].encounters[idx] };
    render_encounter_pop_up(state.pop_up_encounter_object);
  }
  toggle_pop_up(pop_up_encounter);
}

function render_encounter_pop_up(enc) {
  if (!enc) {
    pop_up_encounter_location.value = "";
    pop_up_encounter_name.value = "";
    reset_pokemon_preview(1);
    reset_pokemon_preview(2);
  } else {
    pop_up_encounter_location.value = enc.location;
    pop_up_encounter_name.value = enc.name;
    render_pokemon_preview(1, state.pokedex[enc.pokemon_1]);
    render_pokemon_preview(2, state.pokedex[enc.pokemon_2]);
  }
}

function reset_pokemon_preview(slot) {
  const input = slot === 1 ? pop_up_encounter_pokemon1 : pop_up_encounter_pokemon2;
  const img = slot === 1 ? pop_up_encounter_pokemon1_img : pop_up_encounter_pokemon2_img;
  const t1 = slot === 1 ? pop_up_encounter_pokemon1_type1 : pop_up_encounter_pokemon2_type1;
  const t2 = slot === 1 ? pop_up_encounter_pokemon1_type2 : pop_up_encounter_pokemon2_type2;

  input.value = "";
  img.src = SPRITE_UNKNOWN;
  t1.src = `${TYPES_LOCATION}${TYPE_UNKNOWN}${TYPES_FORMAT}`;
  t2.src = `${TYPES_LOCATION}${TYPE_UNKNOWN}${TYPES_FORMAT}`;
}

function render_pokemon_preview(slot, p) {
  const input = slot === 1 ? pop_up_encounter_pokemon1 : pop_up_encounter_pokemon2;
  const img = slot === 1 ? pop_up_encounter_pokemon1_img : pop_up_encounter_pokemon2_img;
  const t1 = slot === 1 ? pop_up_encounter_pokemon1_type1 : pop_up_encounter_pokemon2_type1;
  const t2 = slot === 1 ? pop_up_encounter_pokemon1_type2 : pop_up_encounter_pokemon2_type2;

  input.value = p.name;
  img.src = p.sprite;
  t1.src = `${TYPES_LOCATION}${p.type1}${TYPES_FORMAT}`;
  t2.src = `${TYPES_LOCATION}${p.type2 ?? TYPE_UNKNOWN}${TYPES_FORMAT}`;
}

export function save_encounter() {
  const obj = state.pop_up_encounter_object;
  if (!obj.location) return alert("Must enter a location name !");
  if (!check_encounter_location(obj)) return alert("You need to chose a unique location !");
  if (!check_encounter_name(obj)) return alert("You need to chose a unique nickname !");
  if (!get_pokemon_data(pop_up_encounter_pokemon1.value)) return alert("Pokemon 1 isn't in the dex !");
  if (!get_pokemon_data(pop_up_encounter_pokemon2.value)) return alert("Pokemon 2 isn't in the dex !");
  if (!is_encounter_valid(obj)) return;

  const encounters = state.runs[state.current_run_id].encounters;
  const is_new = obj.idx < 0;

  if (is_new) {
    obj.idx = encounters.length;
    encounters.push(obj);
  } else {
    encounters[obj.idx] = obj;
  }

  update_teams(obj.idx, is_new);
  save_data();
  render_encounters();
  toggle_pop_up();
}

export function init_encounter_listeners() {
  pop_up_encounter_location.addEventListener('input', () => {
    state.pop_up_encounter_object.location = pop_up_encounter_location.value;
  });
  pop_up_encounter_name.addEventListener('input', () => {
    state.pop_up_encounter_object.name = pop_up_encounter_name.value;
  });
  pop_up_encounter_pokemon1.addEventListener('input', () => {
    const p = get_pokemon_data(pop_up_encounter_pokemon1.value);
    if (p) {
      render_pokemon_preview(1, p);
      state.pop_up_encounter_object.pokemon_1 = p.index;
    }
  });
  pop_up_encounter_pokemon2.addEventListener('input', () => {
    const p = get_pokemon_data(pop_up_encounter_pokemon2.value);
    if (p) {
      render_pokemon_preview(2, p);
      state.pop_up_encounter_object.pokemon_2 = p.index;
    }
  });
}
