import { GENERATIONS_ARRAY, state } from './state.js';
import { RUN_CHANGED_EVENT, save_data } from './storage.js';

const collaboration_status = document.getElementById("collaboration_status");
const collaboration_controls = document.getElementById("collaboration_controls");
const collaboration_host = document.getElementById("collaboration_host");
const collaboration_peer_id = document.getElementById("collaboration_peer_id");
const collaboration_join = document.getElementById("collaboration_join");
const collaboration_share = document.getElementById("collaboration_share");
const collaboration_local_peer_id = document.getElementById("collaboration_local_peer_id");
const collaboration_copy = document.getElementById("collaboration_copy");
const collaboration_disconnect = document.getElementById("collaboration_disconnect");

let callbacks = {
  refresh_run: async () => {},
  restore_local_runs: async () => {}
};
let peer = null;
let connection = null;
let role = "idle";
let host_run_idx = -1;
let guest_backup = null;
let received_snapshot = false;
let snapshot_scheduled = false;
let incoming_updates = Promise.resolve();
let peer_library_promise = null;
let host_revision = 0;
let host_snapshots = new Map();
let guest_revision = 0;

export function init_live_collaboration(next_callbacks) {
  callbacks = { ...callbacks, ...next_callbacks };
  collaboration_host.addEventListener("click", start_host_session);
  collaboration_join.addEventListener("click", start_guest_session);
  collaboration_copy.addEventListener("click", copy_peer_id);
  collaboration_disconnect.addEventListener("click", () => {
    void end_session("Disconnected.", true, true);
  });
  window.addEventListener(RUN_CHANGED_EVENT, event => {
    if (!connection?.open || !event.detail) return;
    if (role === "host" && state.current_run_id === host_run_idx) {
      publish_host_run(connection, event.detail);
    } else if (role === "guest" && received_snapshot) {
      send_message(connection, {
        type: "update",
        base_revision: guest_revision,
        run: event.detail
      });
    }
  });
}

function set_panel_state(active, is_guest = false, peer_id = "") {
  document.body.classList.toggle("collaboration-active", active);
  document.body.classList.toggle("collaboration-guest", active && is_guest);
  collaboration_controls.hidden = active;
  collaboration_share.hidden = !active || is_guest || !peer_id;
  collaboration_disconnect.hidden = !active;
  collaboration_local_peer_id.textContent = peer_id;
}

function set_status(message) {
  collaboration_status.textContent = message;
}

function peer_constructor() {
  if (!window.isSecureContext) {
    return Promise.reject(new Error("Live editing requires HTTPS or localhost."));
  }
  if (typeof window.Peer === "function") return Promise.resolve(window.Peer);
  if (!peer_library_promise) {
    peer_library_promise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js";
      script.onload = () => {
        if (typeof window.Peer === "function") resolve(window.Peer);
        else reject(new Error("PeerJS loaded without its browser API."));
      };
      script.onerror = () => reject(new Error("Could not load PeerJS from jsDelivr."));
      document.head.appendChild(script);
    }).catch(error => {
      peer_library_promise = null;
      throw error;
    });
  }
  return peer_library_promise;
}

async function start_host_session() {
  if (role !== "idle") return;
  const run = state.runs[state.current_run_id];
  if (!run) {
    set_status("Start or load a run before hosting a live session.");
    return;
  }

  role = "starting_host";
  state.collaboration_role = "host";
  host_run_idx = state.current_run_id;
  host_revision = 0;
  host_snapshots.clear();
  set_panel_state(true);
  set_status("Loading PeerJS and connecting to its signaling service...");

  let Peer;
  try {
    Peer = await peer_constructor();
  } catch (error) {
    console.error("Could not load PeerJS:", error);
    void end_session("Could not load PeerJS. Live editing needs internet access and HTTPS or localhost.", false);
    return;
  }
  if (role !== "starting_host") return;
  role = "host";
  set_status("Connecting to PeerJS. Your Peer ID will appear here.");

  try {
    peer = new Peer();
  } catch (error) {
    console.error("Could not start the PeerJS host:", error);
    void end_session("Could not start hosting. Check your internet connection.", false);
    return;
  }

  const host_peer = peer;
  host_peer.on("open", id => {
    if (peer !== host_peer || role !== "host") return;
    collaboration_local_peer_id.textContent = id;
    collaboration_share.hidden = false;
    set_status("Waiting for one player to connect.");
  });
  host_peer.on("connection", incoming_connection => {
    if (peer !== host_peer || role !== "host") {
      incoming_connection.close();
      return;
    }
    if (connection) {
      incoming_connection.close();
      return;
    }
    bind_host_connection(incoming_connection);
  });
  host_peer.on("error", error => {
    if (peer === host_peer) handle_peer_error(error);
  });
}

function bind_host_connection(host_connection) {
  connection = host_connection;
  host_connection.on("open", () => {
    if (connection !== host_connection || role !== "host") return;
    set_status("One player connected. Changes are shared live and saved on this device.");
    const run = state.runs[host_run_idx];
    if (run) publish_host_run(host_connection, run);
  });
  host_connection.on("data", message => {
    if (connection === host_connection && role === "host") {
      void handle_host_message(host_connection, message);
    }
  });
  host_connection.on("close", () => handle_connection_close(host_connection));
  host_connection.on("error", error => {
    console.error("PeerJS data connection error:", error);
    set_status("The player connection encountered an error.");
  });
}

async function start_guest_session() {
  if (role !== "idle") return;
  const peer_id = collaboration_peer_id.value.trim();
  if (!peer_id) {
    set_status("Enter the host's Peer ID to join.");
    collaboration_peer_id.focus();
    return;
  }
  guest_backup = {
    runs: clone_run(state.runs),
    current_run_id: state.current_run_id,
    filters_array: [...state.filters_array]
  };
  role = "starting_guest";
  state.collaboration_role = "guest";
  guest_revision = 0;
  received_snapshot = false;
  snapshot_scheduled = false;
  incoming_updates = Promise.resolve();
  host_revision = 0;
  host_snapshots.clear();
  guest_revision = 0;
  set_panel_state(true, true);
  set_status("Loading PeerJS and connecting to the host...");

  let Peer;
  try {
    Peer = await peer_constructor();
  } catch (error) {
    console.error("Could not load PeerJS:", error);
    void end_session("Could not load PeerJS. Live editing needs internet access and HTTPS or localhost.", true);
    return;
  }
  if (role !== "starting_guest") return;
  role = "guest";
  set_status("Connecting to the host...");

  try {
    peer = new Peer();
  } catch (error) {
    console.error("Could not start the PeerJS client:", error);
    void end_session("Could not start joining. Check your internet connection.", true);
    return;
  }

  const guest_peer = peer;
  guest_peer.on("open", () => {
    if (peer !== guest_peer || role !== "guest") return;
    try {
      connection = guest_peer.connect(peer_id, { reliable: true });
      bind_guest_connection(connection);
    } catch (error) {
      console.error("Could not connect to the host:", error);
      void end_session("Could not connect to that Peer ID.", true);
    }
  });
  guest_peer.on("error", error => {
    if (peer === guest_peer) handle_peer_error(error);
  });
}

function bind_guest_connection(guest_connection) {
  guest_connection.on("open", () => {
    if (connection !== guest_connection || role !== "guest") return;
    set_status("Connected to the host. Waiting for the shared run...");
  });
  guest_connection.on("data", message => {
    if (connection === guest_connection && role === "guest") {
      handle_guest_message(guest_connection, message);
    }
  });
  guest_connection.on("close", () => handle_connection_close(guest_connection));
  guest_connection.on("error", error => {
    console.error("PeerJS data connection error:", error);
    set_status("The host connection encountered an error.");
  });
}

async function handle_host_message(host_connection, message) {
  if (message?.type === "leave") {
    host_connection.close();
    return;
  }
  if (
    message?.type !== "update" ||
    !Number.isInteger(message.base_revision) ||
    !is_valid_shared_run(message.run)
  ) return;

  const current_run = state.runs[host_run_idx];
  const base_run = host_snapshots.get(message.base_revision);
  if (
    !current_run ||
    !base_run ||
    message.run.pokedex_key !== current_run.pokedex_key
  ) {
    set_status("A shared update was invalid and has been ignored.");
    if (current_run) publish_host_run(host_connection, current_run);
    send_message(host_connection, { type: "error", message: "A stale or invalid edit was resynced from the host." });
    return;
  }

  const previous_run = current_run;
  const updated_run = merge_values(base_run, message.run, current_run);
  if (!is_valid_shared_run(updated_run) || !has_valid_pokemon_indexes(updated_run)) {
    set_status("A shared update was invalid and has been ignored.");
    publish_host_run(host_connection, current_run);
    send_message(host_connection, { type: "error", message: "The host rejected an invalid run update." });
    return;
  }
  updated_run.idx = host_run_idx;
  updated_run.is_active = true;
  state.runs[host_run_idx] = updated_run;
  state.current_run_id = host_run_idx;

  try {
    save_data();
  } catch (error) {
    state.runs[host_run_idx] = previous_run;
    console.error("Could not save a peer's run update:", error);
    set_status("Could not save the shared change. The previous run state was restored.");
    publish_host_run(host_connection, previous_run);
    return;
  }

  try {
    await callbacks.refresh_run(false);
  } catch (error) {
    console.error("Could not refresh the host view after a peer update:", error);
    set_status("A shared change was saved, but this view could not be refreshed.");
  }
}

function handle_guest_message(guest_connection, message) {
  if (message?.type === "error") {
    set_status(message.message || "The host rejected a run update.");
    return;
  }
  if (
    message?.type !== "run" ||
    !Number.isInteger(message.revision) ||
    !is_valid_shared_run(message.run)
  ) {
    set_status("Received invalid run data from the host.");
    return;
  }

  const run = clone_run(message.run);
  run.idx = 0;
  run.is_active = true;
  const initial = !snapshot_scheduled;
  snapshot_scheduled = true;

  incoming_updates = incoming_updates.then(async () => {
    if (connection !== guest_connection || role !== "guest") return;
    if (initial) {
      state.runs = [run];
      state.current_run_id = 0;
    } else {
      state.runs[0] = run;
    }
    await callbacks.refresh_run(initial);
    guest_revision = message.revision;
    if (initial) {
      received_snapshot = true;
      set_status("Connected. Changes sync live; this device will not save the run.");
    }
  }).catch(error => {
    console.error("Could not apply the shared run:", error);
    void end_session("Could not load the shared run. Your local runs were restored.", true);
  });
}

function handle_connection_close(closed_connection) {
  if (connection !== closed_connection) return;
  connection = null;
  if (role === "host") {
    set_status("The player disconnected. Waiting for one player to reconnect.");
  } else if (role === "guest") {
    void end_session("Disconnected from the host. Your local runs were restored.", true);
  }
}

function handle_peer_error(error) {
  console.error("PeerJS connection error:", error);
  const detail = error?.type || "network error";
  void end_session(`PeerJS connection failed (${detail}). Check the Peer ID and internet connection.`, true);
}

async function end_session(message, restore_guest, notify_peer = false) {
  const ended_role = role;
  const old_connection = connection;
  const old_peer = peer;
  const backup = guest_backup;

  role = "idle";
  state.collaboration_role = "idle";
  host_run_idx = -1;
  connection = null;
  peer = null;
  guest_backup = null;
  received_snapshot = false;
  snapshot_scheduled = false;
  incoming_updates = Promise.resolve();
  set_panel_state(false);
  if (message) set_status(message);

  if (notify_peer && old_connection?.open) {
    send_message(old_connection, { type: "leave" });
  }
  if (old_connection?.open) old_connection.close();
  if (old_peer && !old_peer.destroyed) old_peer.destroy();

  if ((ended_role === "guest" || ended_role === "starting_guest") && restore_guest && backup) {
    try {
      await callbacks.restore_local_runs(backup);
    } catch (error) {
      console.error("Could not restore the guest's local runs:", error);
      set_status("Disconnected, but the local run view could not be restored. Reload the page to recover saved runs.");
    }
  }
}

function copy_peer_id() {
  const peer_id = collaboration_local_peer_id.textContent;
  if (!peer_id) return;
  if (!navigator.clipboard?.writeText) {
    set_status("Could not copy the Peer ID. Select and copy it manually.");
    return;
  }

  navigator.clipboard.writeText(peer_id).then(
    () => set_status("Peer ID copied. Share it with one player."),
    error => {
      console.error("Could not copy the Peer ID:", error);
      set_status("Could not copy the Peer ID. Select and copy it manually.");
    }
  );
}

function publish_host_run(host_connection, run) {
  const snapshot = clone_run(run);
  host_revision += 1;
  host_snapshots.set(host_revision, snapshot);
  while (host_snapshots.size > 32) {
    host_snapshots.delete(host_snapshots.keys().next().value);
  }
  send_message(host_connection, {
    type: "run",
    revision: host_revision,
    run: snapshot
  });
}

function merge_values(base, incoming, current) {
  if (deep_equal(incoming, base)) return clone_value(current);
  if (deep_equal(current, base)) return clone_value(incoming);

  if (Array.isArray(base) && Array.isArray(incoming) && Array.isArray(current)) {
    const merged = [];
    for (let idx = 0; idx < base.length; idx += 1) {
      if (idx < incoming.length && idx < current.length) {
        merged.push(merge_values(base[idx], incoming[idx], current[idx]));
      } else if (idx < current.length) {
        merged.push(clone_value(current[idx]));
      } else if (idx < incoming.length) {
        merged.push(clone_value(incoming[idx]));
      }
    }

    const additions = current.slice(base.length).map(clone_value);
    incoming.slice(base.length).forEach(incoming_item => {
      const matching_idx = additions.findIndex(current_item =>
        deep_equal(incoming_item, current_item) ||
        (
          is_plain_object(incoming_item) &&
          is_plain_object(current_item) &&
          typeof incoming_item.location === "string" &&
          incoming_item.location === current_item.location
        )
      );
      if (matching_idx < 0) additions.push(clone_value(incoming_item));
      else if (!deep_equal(incoming_item, additions[matching_idx])) {
        additions[matching_idx] = merge_new_item(incoming_item, additions[matching_idx]);
      }
    });
    merged.push(...additions);
    if (merged.every(encounter => encounter && typeof encounter === "object")) {
      merged.forEach((encounter, idx) => {
        if ("idx" in encounter) encounter.idx = idx;
      });
    }
    return merged;
  }

  if (is_plain_object(base) && is_plain_object(incoming) && is_plain_object(current)) {
    const merged = {};
    const keys = new Set([
      ...Object.keys(base),
      ...Object.keys(incoming),
      ...Object.keys(current)
    ]);

    keys.forEach(key => {
      const base_has_key = Object.prototype.hasOwnProperty.call(base, key);
      const incoming_has_key = Object.prototype.hasOwnProperty.call(incoming, key);
      const current_has_key = Object.prototype.hasOwnProperty.call(current, key);
      const incoming_unchanged =
        incoming_has_key === base_has_key && deep_equal(incoming[key], base[key]);
      const current_unchanged =
        current_has_key === base_has_key && deep_equal(current[key], base[key]);

      if (incoming_unchanged) {
        if (current_has_key) merged[key] = clone_value(current[key]);
      } else if (current_unchanged) {
        if (incoming_has_key) merged[key] = clone_value(incoming[key]);
      } else if (incoming_has_key && current_has_key) {
        merged[key] = merge_values(base[key], incoming[key], current[key]);
      } else if (incoming_has_key) {
        merged[key] = clone_value(incoming[key]);
      }
    });
    return merged;
  }

  return clone_value(incoming);
}

function is_plain_object(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function deep_equal(left, right) {
  if (left === right) return true;
  if (Array.isArray(left) || Array.isArray(right)) {
    return Array.isArray(left) &&
      Array.isArray(right) &&
      left.length === right.length &&
      left.every((value, idx) => deep_equal(value, right[idx]));
  }
  if (!is_plain_object(left) || !is_plain_object(right)) return false;
  const left_keys = Object.keys(left);
  const right_keys = Object.keys(right);
  return left_keys.length === right_keys.length &&
    left_keys.every(key =>
      Object.prototype.hasOwnProperty.call(right, key) &&
      deep_equal(left[key], right[key])
    );
}

function clone_value(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function merge_new_item(incoming, current) {
  if (!is_plain_object(incoming) || !is_plain_object(current)) return clone_value(incoming);
  return { ...clone_value(current), ...clone_value(incoming) };
}

function send_message(data_connection, message) {
  if (!data_connection?.open) return false;
  try {
    data_connection.send(message);
    return true;
  } catch (error) {
    console.error("Could not send a PeerJS message:", error);
    set_status("Could not send a live update. Check the connection.");
    return false;
  }
}

function clone_run(run) {
  return JSON.parse(JSON.stringify(run));
}

function is_valid_shared_run(run) {
  return Boolean(
    run &&
    typeof run === "object" &&
    typeof run.name === "string" &&
    typeof run.pokedex_key === "string" &&
    GENERATIONS_ARRAY.includes(run.pokedex_key) &&
    (run.rules === undefined || (run.rules && typeof run.rules === "object" && !Array.isArray(run.rules))) &&
    (run.game_key === undefined || typeof run.game_key === "string") &&
    (run.player_1 === undefined || typeof run.player_1 === "string") &&
    (run.player_2 === undefined || typeof run.player_2 === "string") &&
    (run.player_1_version === undefined || typeof run.player_1_version === "string") &&
    (run.player_2_version === undefined || typeof run.player_2_version === "string") &&
    (run.last_played_at === undefined || run.last_played_at === null || typeof run.last_played_at === "string") &&
    (run.status === undefined || ["in_progress", "lost", "won"].includes(run.status)) &&
    has_safe_object_keys(run) &&
    Array.isArray(run.encounters) &&
    run.encounters.every(encounter =>
      encounter &&
      typeof encounter === "object" &&
      Number.isInteger(encounter.pokemon_1) &&
      encounter.pokemon_1 >= 0 &&
      Number.isInteger(encounter.pokemon_2) &&
      encounter.pokemon_2 >= 0 &&
      typeof encounter.location === "string" &&
      (encounter.name === undefined || typeof encounter.name === "string") &&
      typeof encounter.alive === "boolean"
    ) &&
    Array.isArray(run.teams)
  );
}

function has_safe_object_keys(value) {
  if (Array.isArray(value)) return value.every(has_safe_object_keys);
  if (!is_plain_object(value)) return true;
  return Object.entries(value).every(([key, child]) =>
    !["__proto__", "prototype", "constructor"].includes(key) &&
    has_safe_object_keys(child)
  );
}

function has_valid_pokemon_indexes(run) {
  return run.encounters.every(encounter =>
    encounter.pokemon_1 < state.pokedex.length &&
    encounter.pokemon_2 < state.pokedex.length
  );
}
