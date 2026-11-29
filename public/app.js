const $ = (selector) => document.querySelector(selector);
const COLORS = ["--b0", "--b1", "--b2", "--b3", "--b4", "--b5"];
const state = { coords: null, loc: null, profile: null, history: [] };

const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
};

const post = async (url, body) => {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong. Try again.");
  return data;
};

const section = (title, cls = "") => {
  const node = el("section", `card ${cls}`.trim());
  node.append(el("h2", "", title));
  return node;
};

const list = (rows) => {
  const ul = el("ul");
  ul.setAttribute("role", "list");
  for (const [head, ...rest] of rows) {
    const li = el("li");
    li.append(el("strong", "", head));
    for (const line of rest) if (line) li.append(el("span", "", line));
    ul.append(li);
  }
  return ul;
};

const stat = (value, label) => {
  const box = el("div");
  box.append(el("strong", "", value), el("span", "", label));
  return box;
};

const modeName = (mode) => mode.replace("_", " ");

function renderChat(parent) {
  const box = section("Ask a follow-up", "chat");
  const log = el("div", "chat-log");
  log.setAttribute("aria-live", "polite");
  const form = el("form");
  const label = el("label", "sr-only", "Your question");
  label.htmlFor = "question";
  const input = el("input");
  input.id = "question";
  input.maxLength = 500;
  input.placeholder = "Can my child play outside at 5 pm?";
  const button = el("button", "", "Ask");
  button.type = "submit";
  form.append(label, input, button);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const message = input.value.trim();
    if (!message) return;
    input.value = "";
    button.disabled = true;
    log.append(el("p", "me", message));
    try {
      const { reply } = await post("/api/chat", { ...state.loc, profile: state.profile, history: state.history, message });
      state.history.push({ role: "user", text: message }, { role: "model", text: reply });
      log.append(el("p", "", reply));
    } catch (err) {
      log.append(el("p", "", err.message));
    } finally {
      button.disabled = false;
      input.focus();
    }
  });
  box.append(log, form);
  parent.append(box);
}

function render(r) {
  const { conditions: c, plan: p, impact: i, location: l } = r;
  const out = $("#results");
  out.replaceChildren();

  const hero = section(`Air quality in ${l.name}${l.admin1 ? ", " + l.admin1 : ""}`, "hero");
  hero.style.setProperty("--c", `var(${COLORS[c.band.level]})`);
  const aqi = el("p", "aqi", String(c.aqi));
  aqi.append(el("small", "", `${c.band.label} (US AQI)`));
  hero.append(aqi);
  hero.append(el("p", "meta", `PM2.5 ${c.pm2_5 ?? "n/a"} µg/m³${c.who_multiple ? `, ${c.who_multiple}× the WHO daily guideline` : ""}. PM10 ${c.pm10 ?? "n/a"}. ${c.temperature}°C, wind ${c.wind} km/h.`));
  hero.append(el("p", "meta", `Cleanest hours: ${c.best_hours.join(", ")}`));
  hero.append(el("p", "meta", `Worst hours: ${c.worst_hours.join(", ")}`));
  hero.append(el("p", "", `${p.risk.summary} ${p.risk.most_at_risk}`));
  out.append(hero);

  const day = section("Your day");
  day.append(list(p.daily_routine.map((x) => [`${x.time}: ${x.action}`, x.why])));
  day.append(el("p", "meta", p.mask_advice));
  out.append(day);

  const home = section("Clean the air at home");
  home.append(list(p.indoor_hacks.map((x) => [x.hack, x.how, x.why])));
  out.append(home);

  const alt = section("Greener choices");
  alt.append(list(p.sustainable_alternatives.map((x) => [x.change, x.how, x.impact])));
  out.append(alt);

  const imp = section("What your choices change");
  const stats = el("div", "stat");
  stats.append(stat(`${i.commute.daily_g_co2} g`, `CO₂ a day from your ${modeName(i.commute.mode)} commute`));
  if (i.exposure) {
    stats.append(stat(`${i.exposure.pm25_inhaled_ug} µg`, `PM2.5 breathed in during ${i.exposure.outdoor_hours} h outdoors`));
    stats.append(stat(`${i.exposure.pm25_avoided_by_n95_ug} µg`, "avoided with a well-fitted N95"));
  }
  imp.append(stats);
  if (i.commute.options.length) {
    imp.append(list(i.commute.options.map((o) => [`Switch to ${modeName(o.mode)}`, `Saves ${o.saved_g_co2_per_day} g CO₂ a day, ${o.saved_kg_co2_per_month} kg a month`])));
  }
  imp.append(el("p", "meta", p.impact_summary));
  out.append(imp);

  renderChat(out);
}

const setStatus = (text) => { $("#status").textContent = text; };
const setError = (text) => { $("#error").textContent = text; };

$("#locate").addEventListener("click", () => {
  if (!navigator.geolocation) return setError("Your browser cannot share location. Enter a city instead.");
  setError("");
  setStatus("Finding your location…");
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      state.coords = { lat: coords.latitude, lon: coords.longitude };
      $("#city").value = "";
      $("#loc-note").textContent = "Using your current location";
      setStatus("");
    },
    () => {
      setStatus("");
      setError("Location permission was denied. Enter a city instead.");
    }
  );
});

$("#city").addEventListener("input", () => {
  state.coords = null;
  $("#loc-note").textContent = "";
});

$("#form").addEventListener("submit", async (e) => {
  e.preventDefault();
  setError("");
  const fd = new FormData(e.target);
  const city = String(fd.get("city") || "").trim();
  if (!state.coords && !city) {
    setError("Enter a city or use your location.");
    return $("#city").focus();
  }
  state.loc = state.coords ? { ...state.coords } : { city };
  state.profile = {
    adults: fd.get("adults"),
    children: fd.get("children"),
    elderly: fd.get("elderly"),
    respiratory: fd.has("respiratory"),
    commute_mode: fd.get("commute_mode"),
    commute_km: fd.get("commute_km"),
    outdoor_hours: fd.get("outdoor_hours"),
    purifier: fd.has("purifier"),
    ac: fd.has("ac"),
    budget: fd.get("budget"),
    language: fd.get("language")
  };
  const results = $("#results");
  $("#submit").disabled = true;
  results.setAttribute("aria-busy", "true");
  setStatus("Reading today's air…");
  try {
    const data = await post("/api/plan", { ...state.loc, profile: state.profile });
    state.history = [];
    render(data);
    setStatus("Your plan is ready.");
    results.focus();
  } catch (err) {
    setStatus("");
    setError(err.message);
  } finally {
    $("#submit").disabled = false;
    results.setAttribute("aria-busy", "false");
  }
});
