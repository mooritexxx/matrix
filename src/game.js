// Only an explicitly started game receives the visitor's local pose and
// the actions it offered. Keep the DOM, raw input and exit control in Matrix.
export function gameControls(canvas, start) {
  const toggle = document.getElementById("gameToggle");
  const status = document.getElementById("gameStatus");
  const bar = document.getElementById("gameActions");
  const down = new Map();
  const pressed = new Set();
  let session = null;
  let labels = [];
  function clear() {
    down.clear();
    pressed.clear();
  }
  function press(id, label) {
    if (!session || !label || down.has(id)) return;
    down.set(id, label);
    pressed.add(label);
  }
  function button(label, index) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "accent";
    const number = document.createElement("kbd");
    number.textContent = index + 1;
    const text = document.createElement("span");
    text.textContent = label;
    b.append(number, text);
    b.onpointerdown = (e) => {
      if (e.button !== 0) return;
      b.setPointerCapture(e.pointerId);
      press(e.pointerId, label);
    };
    b.onlostpointercapture = (e) => down.delete(e.pointerId);
    b.onclick = (e) => {
      if (e.detail === 0) pressed.add(label);
      canvas.focus({ preventScroll: true });
    };
    return b;
  }
  function show({ actions, status: message, walk }) {
    if (!session) return;
    session.walk = walk;
    if (status.textContent !== message) status.textContent = message;
    status.hidden = !message;
    if (
      actions.length === labels.length &&
      actions.every((s, i) => s === labels[i])
    )
      return;
    // Keep a held button down when another action appears or disappears.
    const changed = (label) => actions[labels.indexOf(label)] !== label;
    for (const [id, label] of down) if (changed(label)) down.delete(id);
    for (const label of pressed) if (changed(label)) pressed.delete(label);
    actions.forEach((label, i) => {
      if (label === labels[i]) return;
      const old = bar.children[i];
      if (old) old.replaceWith(button(label, i));
      else bar.append(button(label, i));
    });
    while (bar.children.length > actions.length) bar.lastElementChild.remove();
    labels = actions;
    bar.hidden = !labels.length;
  }
  function end() {
    if (!session) return;
    show({ actions: [], status: "" });
    clear();
    session = null;
    toggle.textContent = "Play game";
    document.body.classList.remove("playing");
  }
  toggle.onclick = () => {
    if (session) {
      end();
      canvas.focus({ preventScroll: true });
    } else start();
  };
  window.addEventListener("keyup", (e) => down.delete(e.code));
  return {
    get session() {
      return session;
    },
    clear,
    end,
    offer(available) {
      toggle.hidden = !available;
      if (!available) end();
    },
    key(e) {
      if (!session || !/^[123]$/.test(e.key)) return false;
      e.preventDefault();
      if (!e.repeat) press(e.code, labels[Number(e.key) - 1]);
      return true;
    },
    begin(key) {
      if (toggle.hidden) return;
      end();
      toggle.textContent = "Exit game";
      document.body.classList.add("playing");
      let time = 0;
      session = {
        key,
        walk: false,
        pose: null,
        end() {
          if (this === session) end();
        },
        show(output) {
          if (this === session) show(output);
        },
        read(dt) {
          const player = {
            ...this.pose,
            time,
            pressed: [...pressed],
            held: [...new Set(down.values())],
          };
          time += dt;
          pressed.clear();
          return player;
        },
      };
      show({ actions: [], status: "Starting game…", walk: false });
    },
  };
}
