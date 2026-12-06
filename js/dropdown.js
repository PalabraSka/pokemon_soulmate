import { normalize_text } from './utils.js';

export function attach_searchable_dropdown(input) {
  if (!input || input.dataset.dropdownAttached) return;
  const list_id = input.getAttribute("list");
  if (!list_id) return;

  const datalist = document.getElementById(list_id) ||
    Array.from(input.parentElement?.querySelectorAll("datalist") || []).find(list => list.id === list_id);
  if (!datalist) return;

  input.removeAttribute("list");
  input.setAttribute("autocomplete", "off");
  input.dataset.dropdownAttached = "true";

  // Le menu est attaché au <body> en position fixed : aucun impact sur le layout !
  const menu = document.createElement("div");
  menu.className = "custom_dropdown_menu";
  document.body.appendChild(menu);
  let visible_options = [];

  const position_menu = () => {
    const rect = input.getBoundingClientRect();
    const gap = 4;
    const space_below = Math.max(0, window.innerHeight - rect.bottom - gap);
    const space_above = Math.max(0, rect.top - gap);

    menu.style.maxHeight = "216px";
    const menu_height = menu.getBoundingClientRect().height;
    const opens_above = menu_height > space_below && space_above > space_below;
    const available_space = opens_above ? space_above : space_below;
    menu.style.maxHeight = `${available_space}px`;

    menu.style.left = `${rect.left}px`;
    menu.style.top = opens_above
      ? `${rect.top - gap - menu.getBoundingClientRect().height}px`
      : `${rect.bottom + gap}px`;
    menu.style.width = `${rect.width}px`;
  };

  const render_options = (filter_text = "") => {
    const query = normalize_text(filter_text);
    const options = Array.from(datalist.options).map(opt => ({
      value: opt.value,
      icon: opt.dataset.icon || "",
      badge: opt.dataset.badge || "",
      is_dupe: opt.dataset.badge === "DUPE",
      muted: opt.dataset.muted === "true"
    }));

    const filtered = query
      ? options.filter(item => normalize_text(item.value).includes(query))
      : options;

    menu.innerHTML = "";
    if (filtered.length === 0) {
      visible_options = [];
      menu.style.display = "none";
      return;
    }

    visible_options = [
      ...filtered.filter(item => !item.is_dupe && !item.muted),
      ...filtered.filter(item => !item.is_dupe && item.muted),
      ...filtered.filter(item => item.is_dupe && !item.muted),
      ...filtered.filter(item => item.is_dupe && item.muted)
    ].slice(0, 60);

    visible_options.forEach(itemData => {
      const item = document.createElement("div");
      item.className = "custom_dropdown_item";
      if (itemData.badge) item.classList.add("item_dupe");
      if (itemData.muted) item.classList.add("item_muted");

      if (itemData.icon) {
        const img = document.createElement("img");
        img.src = itemData.icon;
        img.className = "custom_dropdown_icon";
        img.loading = "lazy";
        img.onerror = () => img.remove();
        item.appendChild(img);
      }

      const span = document.createElement("span");
      span.className = "custom_dropdown_text";
      span.textContent = itemData.value;
      item.appendChild(span);

      if (itemData.badge) {
        const badge = document.createElement("span");
        badge.className = "custom_dropdown_badge";
        badge.textContent = itemData.badge;
        item.appendChild(badge);
      }

      item.addEventListener("mousedown", (e) => {
        e.preventDefault();
        select_option(itemData);
      });

      menu.appendChild(item);
    });

    menu.style.display = "block";
    position_menu();
  };

  const select_option = (itemData) => {
    input.value = itemData.value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    menu.style.display = "none";
  };

  input.addEventListener("focus", () => render_options(""));
  input.addEventListener("click", () => render_options(""));
  input.addEventListener("input", () => render_options(input.value));
  input.addEventListener("keydown", (e) => {
    if (e.key !== "Tab") return;
    const query = normalize_text(input.value);
    if (!query) return;

    const best_match = visible_options.find(item => normalize_text(item.value) === query) ||
      visible_options.find(item => normalize_text(item.value).startsWith(query)) ||
      visible_options[0];
    if (best_match) select_option(best_match);
  });

  input.addEventListener("blur", () => {
    setTimeout(() => { menu.style.display = "none"; }, 150);
  });

  // Repositionne ou ferme si la page défile / change de taille
  window.addEventListener("resize", () => {
    if (menu.style.display === "block") position_menu();
  });
  window.addEventListener("scroll", () => {
    if (menu.style.display === "block") position_menu();
  }, true);
}

export function init_all_dropdowns(exclude_ids = []) {
  document.querySelectorAll("input[list]").forEach(input => {
    if (!exclude_ids.includes(input.id)) {
      attach_searchable_dropdown(input);
    }
  });
}
