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

  const position_menu = () => {
    const rect = input.getBoundingClientRect();
    menu.style.left = `${rect.left}px`;
    menu.style.top = `${rect.bottom + 4}px`;
    menu.style.width = `${rect.width}px`;
  };

  const render_options = (filter_text = "") => {
      const query = filter_text.trim().toLowerCase();
      const options = Array.from(datalist.options).map(opt => ({
        value: opt.value,
        icon: opt.dataset.icon || "",
        badge: opt.dataset.badge || "",
        is_dupe: opt.dataset.badge === "DUPE",
        muted: opt.dataset.muted === "true"
      }));

    const filtered = query
      ? options.filter(item => item.value.toLowerCase().includes(query))
      : options;

    menu.innerHTML = "";
    if (filtered.length === 0) {
      menu.style.display = "none";
      return;
    }

    const visible = [
      ...filtered.filter(item => !item.is_dupe && !item.muted),
      ...filtered.filter(item => !item.is_dupe && item.muted),
      ...filtered.filter(item => item.is_dupe && !item.muted),
      ...filtered.filter(item => item.is_dupe && item.muted)
    ].slice(0, 60);

    visible.forEach(itemData => {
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
        input.value = itemData.value;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        menu.style.display = "none";
      });

      menu.appendChild(item);
    });

    position_menu();
    menu.style.display = "block";
  };

  input.addEventListener("focus", () => render_options(""));
  input.addEventListener("click", () => render_options(""));
  input.addEventListener("input", () => render_options(input.value));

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
