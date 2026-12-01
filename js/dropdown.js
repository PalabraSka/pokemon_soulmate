/**
 * Enhances any <input list="..."> so clicking/focusing opens a custom
 * filterable dropdown with optional mini sprites/logos via option.dataset.icon.
 */
export function attach_searchable_dropdown(input) {
  if (!input || input.dataset.dropdownAttached) return;
  const list_id = input.getAttribute("list");
  if (!list_id) return;

  const datalist = document.getElementById(list_id);
  if (!datalist) return;

  input.removeAttribute("list");
  input.setAttribute("autocomplete", "off");
  input.dataset.dropdownAttached = "true";

  const wrapper = document.createElement("div");
  wrapper.className = "custom_dropdown_wrapper";
  input.parentNode.insertBefore(wrapper, input);
  wrapper.appendChild(input);

  const menu = document.createElement("div");
  menu.className = "custom_dropdown_menu";
  wrapper.appendChild(menu);

  const render_options = (filter_text = "") => {
    const query = filter_text.trim().toLowerCase();
    const options = Array.from(datalist.options).map(opt => ({
      value: opt.value,
      icon: opt.dataset.icon || ""
    }));

    const filtered = query
      ? options.filter(item => item.value.toLowerCase().includes(query))
      : options;

    menu.innerHTML = "";
    if (filtered.length === 0) {
      menu.style.display = "none";
      return;
    }

    // Cap at 60 visible matches at once to keep large Pokédex lists lag-free
    filtered.slice(0, 60).forEach(itemData => {
      const item = document.createElement("div");
      item.className = "custom_dropdown_item";

      if (itemData.icon) {
        const img = document.createElement("img");
        img.src = itemData.icon;
        img.className = "custom_dropdown_icon";
        img.loading = "lazy";
        item.appendChild(img);
      }

      const span = document.createElement("span");
      span.textContent = itemData.value;
      item.appendChild(span);

      item.addEventListener("mousedown", (e) => {
        e.preventDefault();
        input.value = itemData.value;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        menu.style.display = "none";
      });

      menu.appendChild(item);
    });

    menu.style.display = "block";
  };

  input.addEventListener("focus", () => render_options(""));
  input.addEventListener("click", () => render_options(""));
  input.addEventListener("input", () => render_options(input.value));
  input.addEventListener("blur", () => {
    setTimeout(() => { menu.style.display = "none"; }, 150);
  });
}

export function init_all_dropdowns(exclude_ids = []) {
  document.querySelectorAll("input[list]").forEach(input => {
    if (!exclude_ids.includes(input.id)) {
      attach_searchable_dropdown(input);
    }
  });
}
