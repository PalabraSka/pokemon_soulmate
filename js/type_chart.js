const TYPES_GEN_1 = [
  "normal", "fire", "water", "electric", "grass", "ice",
  "fighting", "poison", "ground", "flying", "psychic", "bug",
  "rock", "ghost", "dragon"
];

const TYPES_GEN_2_5 = [
  ...TYPES_GEN_1,
  "dark", "steel"
];

const TYPES_GEN_6_PLUS = [
  ...TYPES_GEN_2_5,
  "fairy"
];

// Table moderne (Gen 6+) : TYPE_DÉFENSEUR -> { TYPE_ATTAQUANT: multiplicateur }
const CHART_GEN_6_PLUS = {
  normal:   { fighting: 2, ghost: 0 },
  fire:     { fire: 0.5, water: 2, grass: 0.5, ice: 0.5, ground: 2, bug: 0.5, rock: 2, steel: 0.5, fairy: 0.5 },
  water:    { fire: 0.5, water: 0.5, electric: 2, grass: 2, ice: 0.5, steel: 0.5 },
  electric: { electric: 0.5, ground: 2, flying: 0.5, steel: 0.5 },
  grass:    { fire: 2, water: 0.5, electric: 0.5, grass: 0.5, ice: 2, poison: 2, ground: 0.5, flying: 2, bug: 2 },
  ice:      { fire: 2, ice: 0.5, fighting: 2, rock: 2, steel: 2 },
  fighting: { flying: 2, psychic: 2, bug: 0.5, rock: 0.5, dark: 0.5, fairy: 2 },
  poison:   { grass: 0.5, fighting: 0.5, poison: 0.5, ground: 2, psychic: 2, bug: 0.5, fairy: 0.5 },
  ground:   { water: 2, electric: 0, grass: 2, ice: 2, poison: 0.5, rock: 0.5 },
  flying:   { electric: 2, grass: 0.5, ice: 2, fighting: 0.5, ground: 0, bug: 0.5, rock: 2 },
  psychic:  { fighting: 0.5, psychic: 0.5, bug: 2, ghost: 2, dark: 2 },
  bug:      { fire: 2, grass: 0.5, fighting: 0.5, ground: 0.5, flying: 2, rock: 2 },
  rock:     { normal: 0.5, fire: 0.5, water: 2, grass: 2, fighting: 2, poison: 0.5, ground: 2, flying: 0.5, steel: 2 },
  ghost:    { normal: 0, fighting: 0, poison: 0.5, bug: 0.5, ghost: 2, dark: 2 },
  dragon:   { fire: 0.5, water: 0.5, electric: 0.5, grass: 0.5, ice: 2, dragon: 2, fairy: 2 },
  dark:     { fighting: 2, psychic: 0, bug: 2, ghost: 0.5, dark: 0.5, fairy: 2 },
  steel:    { normal: 0.5, fire: 2, grass: 0.5, ice: 0.5, fighting: 2, poison: 0, ground: 2, flying: 0.5, psychic: 0.5, bug: 0.5, rock: 0.5, dragon: 0.5, steel: 0.5, fairy: 0.5 },
  fairy:    { fighting: 0.5, poison: 2, bug: 0.5, dragon: 0, dark: 0.5, steel: 2 }
};

// Table Gen 2 à 5 : Acier résiste encore à Spectre et Ténèbres
const CHART_GEN_2_5 = {
  ...CHART_GEN_6_PLUS,
  steel: {
    ...CHART_GEN_6_PLUS.steel,
    ghost: 0.5,
    dark: 0.5
  }
};

// Table Gen 1 : Spectre 0x sur Psy, Poison 2x sur Insecte, Insecte 2x sur Poison, Glace 1x sur Feu
const CHART_GEN_1 = {
  ...CHART_GEN_2_5,
  fire:    { ...CHART_GEN_2_5.fire, ice: 1 },
  psychic: { ...CHART_GEN_2_5.psychic, ghost: 0 },
  bug:     { ...CHART_GEN_2_5.bug, poison: 2 },
  poison:  { ...CHART_GEN_2_5.poison, bug: 2 }
};

/**
 * Retourne la liste des types actifs et la table défensive selon la génération de la run.
 */
export function get_generation_type_rules(pokedex_key) {
  if (pokedex_key === "generation-i") {
    return { types: TYPES_GEN_1, chart: CHART_GEN_1 };
  }
  if (["generation-ii", "generation-iii", "generation-iv", "generation-v"].includes(pokedex_key)) {
    return { types: TYPES_GEN_2_5, chart: CHART_GEN_2_5 };
  }
  return { types: TYPES_GEN_6_PLUS, chart: CHART_GEN_6_PLUS };
}

export function get_defensive_multiplier(attack_type, def_type1, def_type2, chart) {
  const atk = attack_type?.toLowerCase();
  const t1 = def_type1?.toLowerCase();
  const t2 = def_type2?.toLowerCase();

  const m1 = (t1 && chart[t1]?.[atk] !== undefined) ? chart[t1][atk] : 1;
  const m2 = (t2 && t2 !== "unknown" && t2 !== t1 && chart[t2]?.[atk] !== undefined)
    ? chart[t2][atk]
    : 1;

  return m1 * m2;
}

export function analyze_player_defenses(pokemon_list, pokedex_key) {
  const { types, chart } = get_generation_type_rules(pokedex_key);
  const summary = {};

  for (const atk_type of types) {
    let imm = 0;
    let res = 0;
    let weak = 0;

    for (const pkmn of pokemon_list) {
      if (!pkmn) continue;
      const mult = get_defensive_multiplier(atk_type, pkmn.type1, pkmn.type2, chart);
      if (mult === 0) imm++;
      else if (mult < 1) res++;
      else if (mult > 1) weak++;
    }

    summary[atk_type] = { imm, res, weak };
  }

  return { types, summary };
}
