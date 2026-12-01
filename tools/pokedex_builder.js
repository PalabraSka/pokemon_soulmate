const generations_array = ["generation-i", "generation-ii", "generation-iii", "generation-iv", "generation-v", "generation-vi", "generation-vii", "generation-viii", "generation-ix"]
const encounter_class = "encounter"
const encounters_div = document.getElementById("encounters_div")

const api_url = "https://pokeapi.co/api/v2/"
const generation_url = "generation/"
const pokemon_species_url = "pokemon-species/"
const generations_nb = [151, 100, 135, 107, 156, 72, 88, 96, 120]

let pokedex = []
let dex_size = -1

const pokemon = {
  index: -1,
  name: "",
  sprite: "",
  species: "",
  type1: null,
  type2: null,
  evolves_to: []
};

function pokemon_(pk_name, pk_sprite, pk_species, pk_type1, pk_type2=null) {
  this.name = pk_name
  this.sprite = pk_sprite
  this.species = pk_species
  this.type1 = pk_type1
  this.type2 = pk_type2
}

function render_page() {
  for (let i = 0; i < generations_array.length; i++) {
    const container = document.createElement("div")
    container.id = i.toString()
    container.className = encounter_class
    
    const text = document.createElement("p")
    text.id = i.toString()
    text.appendChild(document.createTextNode(generations_array[i]))
    text.style.display = "inline"
    text.width = "250px";
    text.className = encounter_class

    const button_create = document.createElement("button")
    button_create.textContent = "download"
    button_create.onclick = () => build_pokedex(i)
    button_create.className = encounter_class
    
    container.appendChild(text)
    container.appendChild(button_create)
    
    encounters_div.appendChild(container)
  }
}

/*********************************************************************
*  POKEDEX BUILDER !!!!!!!!!!!
*********************************************************************/
function build_pokedex(generation) {
  
  // check if generation exists
  if (generation < 0 || generation >= generations_array.length) {
    return
  }

  console.log("build_pokedex(generation = '" + generation + "')")
  
  // set pokedex to be empty 
  pokedex = []

  // count how many pokemon is in the dex
  const nb_species = count_species(generation)
  dex_size = 0

  // for each pokemon in the dex, get their species information on the poke api
  for (let idx = 1; idx <= nb_species; idx++) {
    fetch(api_url + pokemon_species_url + idx.toString())
    .then(response => response.json())
    .then(function(pokemon_species) {
      
      //console.log(allpokemon.results)
      //console.log(pokemon_species)
      //console.log(pokemon_species.varieties.length)

      // for each varieties of the pokemon, build the variety data 
      pokemon_species.varieties.forEach(function(pokemon_variety) {
        fetch_pokemon_data(pokemon_variety.pokemon, generation)
      })
    })
  }
  check_dex_size(generation)
}

function fetch_pokemon_data(pokemon_variety, gen) {

  // Check if vaeriety isn't a mega, a gmax, a totem or a pikachu form
  if (pokemon_variety.name.indexOf('-mega') > -1) {
    return
  }

  if (pokemon_variety.name.indexOf('-gmax') > -1) {
    return
  }

  if (pokemon_variety.name.indexOf('pikachu-') > -1) {
    return
  }

  if (pokemon_variety.name.indexOf('-totem') > -1) {
    return
  }
  
  let url = pokemon_variety.url // <--- this is saving the pokemon url to a variable to use in the fetch. 
  let new_pokemon
  dex_size++

  //console.log("fetch_pokemon_data(): processing data for pokemon variety :")
  //console.log(pokemon_variety)
  
  // fetch the data for the ongoing pokemon variety
  fetch(url)
    .then(response => response.json())
    .then(function(pokeData){

        // create and prepare the pokemon_object to add to the pokedex
        const new_name = pokeData.name
        const new_sprite = pokeData.sprites.front_default

        //console.log("Checking types for " + new_name)
        const new_type1 = get_type_1(pokeData, gen)
        const new_type2 = get_type_2(pokeData, gen)

        new_pokemon = structuredClone(pokemon)
        new_pokemon.name = new_name
        new_pokemon.sprite = new_sprite
        new_pokemon.type1 = new_type1
        new_pokemon.type2 = new_type2
        new_pokemon.species = null

        // pass on current fetch result and current pokemon object to get the evolution chain for species clause
        get_first_evolution(pokeData, gen, new_pokemon)
    })
}

function get_first_evolution(pokemon, gen, poke_obj) {
  fetch(pokemon.species.url)
    .then(response => response.json())
    .then(function(pokeData) {
      if (!pokeData.evolution_chain?.url) {
        poke_obj.species = pokeData.name;
        poke_obj.evolves_to = [];
        pokedex.push(poke_obj);
        return;
      }

      fetch(pokeData.evolution_chain.url)
        .then(response => response.json())
        .then(function(pokeData2) {
          poke_obj.species = pokeData2.chain.species.name;
          poke_obj.evolves_to = extract_next_evolutions(
            pokeData2.chain,
            pokeData.name,
            poke_obj.name
          );
          pokedex.push(poke_obj);
        });
    });
}

/**
 * Walks PokeAPI's evolution_chain tree to find the immediate next evolutions
 * for `species_name`, preserving regional suffixes (e.g. -alola, -galar, -hisui, -paldea).
 */
function extract_next_evolutions(chain_node, target_species, full_variety_name) {
  if (!chain_node) return [];

  // Detect regional suffix on the current Pokémon (e.g. "rattata-alola" -> "-alola")
  const regional_match = full_variety_name.match(/-(alola|galar|hisui|paldea)$/);
  const regional_suffix = regional_match ? regional_match[0] : "";

  if (chain_node.species.name === target_species) {
    return chain_node.evolves_to.map(next_node => next_node.species.name + regional_suffix);
  }

  for (const child of chain_node.evolves_to) {
    const found = extract_next_evolutions(child, target_species, full_variety_name);
    if (found.length > 0) return found;
  }

  return [];
}


function get_type_1(pokemon, gen) {
  if (pokemon.past_types["0"]) {
    if (is_this_gen_included(gen, pokemon.past_types["0"].generation.name)) {
      return pokemon.past_types["0"].types["0"].type.name
    }
  }
  return pokemon.types["0"].type.name
}

function get_type_2(pokemon, gen) {
  if (pokemon.past_types["0"]) {
    if (is_this_gen_included(gen, pokemon.past_types["0"].generation.name)) {
      if (pokemon.past_types["0"].types.length > 1) {
        return pokemon.past_types["0"].types[1].type.name
      }
      return "unknown"
    }    
  }
  if (pokemon.types.length > 1) {
    return pokemon.types["1"].type.name
  }
  return "unknown"
}

function is_this_gen_included(generation_to_check, generation) {
  var idx = generations_array.indexOf(generation)
  //console.log(generation)
  //console.log(idx)
  if (generation_to_check <= idx) {
    return true
  } else {
    return false
  }
}

function count_species(generation) {
    var current_gen = 0
    var nb_species = 0
  
    while (current_gen <= generation) {
      nb_species = nb_species + generations_nb[current_gen]
      current_gen = ++current_gen
    }

    return nb_species
}

function check_dex_size(generation) {
  if(pokedex.length < dex_size || dex_size < count_species(generation)) {
    window.setTimeout(function() { check_dex_size(generation); }, 100); /* this checks the flag every 100 milliseconds*/
  } else {
    console.log("Pokedex fully built !")
    //load_datalist_pokedex()
    //const string_pokedex = JSON.stringify(pokedex)
    //localStorage.setItem(generations_array[generation], string_pokedex)
    console.log(pokedex)
    assign_pokemons_index()
    download_pokedex(pokedex, generations_array[generation])
  }
}

function assign_pokemons_index() {
  // Sort deterministically by National Dex ID from sprite URL, then assign index
  pokedex.sort((a, b) => {
    const idA = Number(a.sprite?.match(/\/(\d+)\.png$/)?.[1] ?? 99999);
    const idB = Number(b.sprite?.match(/\/(\d+)\.png$/)?.[1] ?? 99999);
    return idA - idB;
  });

  const valid_names = new Set(pokedex.map(p => p.name));

  for (let i = 0; i < pokedex.length; i++) {
    pokedex[i].index = i;
    pokedex[i].evolves_to = (pokedex[i].evolves_to || [])
      .map(evo_name => {
        if (valid_names.has(evo_name)) return evo_name;
        // Fallback if regional pre-evo evolves into standard form (e.g., cubone-alola -> marowak-alola)
        const base_name = evo_name.replace(/-(alola|galar|hisui|paldea)$/, "");
        return valid_names.has(base_name) ? base_name : null;
      })
      .filter(Boolean);
  }
}


function download_pokedex(exportObj, exportName){
  var dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(exportObj));
  var downloadAnchorNode = document.createElement('a');
  downloadAnchorNode.setAttribute("href",     dataStr);
  downloadAnchorNode.setAttribute("download", exportName + ".json");
  document.body.appendChild(downloadAnchorNode); // required for firefox
  downloadAnchorNode.click();
  downloadAnchorNode.remove();
}

/*function check_dex_size(generation, download) {
  if(pokedex.length < dex_size) {
    window.setTimeout(function() { check_dex_size(generation, download); }, 100); // this checks the flag every 100 milliseconds
  } else {
    const string_pokedex = JSON.stringify(pokedex)
    console.log(pokedex.length)
    console.log(download)

    
    
    if (download == true) {
      console.log("DOWNLOAD POKEDEX !!")
      download_pokedex(pokedex, generations_array[generation])
    } else {
      localStorage.setItem(generations_array[generation], string_pokedex)
    }
    
  }
}*/

function download_pokedex(exportObj, exportName){
  var dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(exportObj));
  var downloadAnchorNode = document.createElement('a');
  downloadAnchorNode.setAttribute("href",     dataStr);
  downloadAnchorNode.setAttribute("download", exportName + ".json");
  document.body.appendChild(downloadAnchorNode); // required for firefox
  downloadAnchorNode.click();
  downloadAnchorNode.remove();
}

render_page()
