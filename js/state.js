export const state = {
  runs: [],
  pokedex: [],
  pokemon_pool: [],
  current_run_id: -1,
  filters_array: [],
  pop_up_encounter_object: null
};

export const run_template = {
  idx: -1,
  name: "",
  player_1: "Player 1",
  player_2: "Player 2",
  is_active: false,
  generation_index: "",
  pokedex_key: "",
  encounters: [],
  teams: []
};

export const encounter_template = {
  idx: -1,
  location: "",
  name: "",
  pokemon_1: -1,
  pokemon_2: -1,
  alive: true
};

export const KEY_RUNS = "runs";
export const GENERATION_DATA_URL = "./static/data/";
export const GENERATIONS_ARRAY = [
  "generation-i", "generation-ii", "generation-iii",
  "generation-iv", "generation-v", "generation-vi",
  "generation-vii", "generation-viii", "generation-ix"
];
export const TYPES_LOCATION = "./static/images/types/";
export const TYPES_FORMAT = ".png";
export const TYPE_UNKNOWN = "unknown";
export const SPRITE_UNKNOWN = "https://cdn.fusiondex.org/R-yDrtQc7ovLHBn-v-0w8I94/dn/pif/201f.png";
export const TEAM_SIZE_MAX = 6;
