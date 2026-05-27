import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlarmClock,
  Bell,
  BellOff,
  CalendarDays,
  Check,
  ChevronRight,
  CloudSun,
  Dumbbell,
  Droplets,
  Flame,
  GlassWater,
  History,
  MapPin,
  Plus,
  Search,
  Settings,
  Sparkles,
  Sun,
  Trash2,
  X,
  Zap,
} from "lucide-react";

const STORAGE_KEY = "reborn-daily-v3";

const todayKey = () => new Date().toISOString().slice(0, 10);
const weekDay = () => new Date().getDay();

function getLastDays(count = 14) {
  return Array.from({ length: count }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - index);
    return date.toISOString().slice(0, 10);
  });
}

function formatDay(dateKey) {
  return new Intl.DateTimeFormat("it-IT", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  }).format(new Date(`${dateKey}T12:00:00`));
}

function getNotificationPermission() {
  if (!("Notification" in window)) return "unsupported";
  return Notification.permission;
}

function minutesUntil(time) {
  if (!time) return null;
  const [hours, minutes] = time.split(":").map(Number);
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return null;

  const now = new Date();
  const target = new Date();
  target.setHours(hours, minutes, 0, 0);

  const diff = target.getTime() - now.getTime();
  return diff > 0 ? diff : null;
}

async function showDeviceNotification(title, body) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;

  const options = {
    body,
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    tag: `reborn-daily-${title}`,
  };

  try {
    if (navigator.serviceWorker) {
      const registration = await navigator.serviceWorker.ready;
      registration.showNotification(title, options);
      return;
    }
  } catch {
    // fallback sotto
  }

  new Notification(title, options);
}

const defaultStack = [
  {
    id: "creatine",
    name: "Creatina",
    dose: "3-5 g",
    frequency: "daily",
    defaultReminder: "10:00",
    defaultNotify: true,
    notes: "Dopo colazione o pranzo.",
    icon: "spark",
  },
  {
    id: "electrolytes",
    name: "Elettroliti",
    dose: "dose smart",
    frequency: "smart",
    defaultReminder: "17:30",
    defaultNotify: true,
    notes: "Dose piena in palestra, mezza dose con caldo o sudorazione alta.",
    icon: "drop",
  },
  {
    id: "whey",
    name: "Whey Protein",
    dose: "1 scoop se serve",
    frequency: "protein",
    defaultReminder: "20:30",
    defaultNotify: false,
    notes: "Utile quando resti sotto col target proteico.",
    icon: "zap",
  },
];

const defaultProteinMeals = [
  { id: "breakfast", name: "Colazione", target: 25, reminder: "08:30", notify: false },
  { id: "snack1", name: "Spuntino", target: 20, reminder: "11:00", notify: false },
  { id: "lunch", name: "Pranzo", target: 45, reminder: "13:00", notify: false },
  { id: "snack2", name: "Spuntino", target: 20, reminder: "17:00", notify: false },
  { id: "dinner", name: "Cena", target: 50, reminder: "20:30", notify: false },
];

const defaultSettings = {
  gymDays: [1, 3, 5],
  lowPressureDefault: true,
  notificationsEnabled: false,
  waterRest: 2500,
  waterGym: 3000,
  hotTempThreshold: 28,
  apparentTempThreshold: 30,
  proteinTargetMin: 160,
  proteinTargetMax: 180,
  proteinMeals: defaultProteinMeals,
  weatherLocation: null,
};

const defaultState = {
  settings: defaultSettings,
  stack: defaultStack,
  logs: {},
};

function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return defaultState;
    const parsed = JSON.parse(saved);

    return {
      settings: { ...defaultSettings, ...(parsed.settings || {}) },
      stack: parsed.stack?.length ? parsed.stack : defaultStack,
      logs: parsed.logs || {},
    };
  } catch {
    return defaultState;
  }
}

function createLog(state, date = todayKey()) {
  const supplements = Object.fromEntries(
    state.stack.map((item) => [
      item.id,
      {
        taken: false,
        takenAt: null,
        reminder: item.defaultReminder || "10:00",
        notify: Boolean(item.defaultNotify),
      },
    ])
  );

  return {
    date,
    isTraining: state.settings.gymDays.includes(weekDay()),
    waterMl: 0,
    flags: {
      highSweat: false,
      longWalk: false,
    },
    supplements,
    proteinMeals: state.settings.proteinMeals.map((meal) => ({
      ...meal,
      done: false,
      grams: meal.target,
    })),
    training: {
      done: false,
      type: "Full body",
      duration: "",
      intensity: 7,
      energy: "media",
      pump: "medio",
      sweat: "media",
      bodyWeight: "",
      notes: "",
    },
  };
}

function ensureTodayLog(state) {
  const date = todayKey();
  const current = state.logs[date] || createLog(state, date);

  const supplements = { ...current.supplements };
  state.stack.forEach((item) => {
    if (!supplements[item.id]) {
      supplements[item.id] = {
        taken: false,
        takenAt: null,
        reminder: item.defaultReminder || "10:00",
        notify: Boolean(item.defaultNotify),
      };
    }
  });

  const proteinMeals = current.proteinMeals?.length
    ? current.proteinMeals.map((meal) => ({
        reminder: "12:00",
        notify: false,
        ...meal,
      }))
    : state.settings.proteinMeals.map((meal) => ({ ...meal, done: false, grams: meal.target }));

  return { ...current, supplements, proteinMeals };
}

function IconBubble({ type }) {
  const icons = {
    spark: Sparkles,
    drop: Droplets,
    zap: Zap,
    water: GlassWater,
    gym: Dumbbell,
    weather: CloudSun,
  };
  const Icon = icons[type] || Sparkles;
  return <span className="iconBubble"><Icon size={20} /></span>;
}

function recommendationFor(item, context) {
  if (item.frequency === "daily") {
    return {
      title: "Sempre oggi",
      dose: item.dose,
      reason: item.notes || "Integratore fisso della giornata.",
      shouldNotify: true,
    };
  }

  if (item.frequency === "smart" || item.id === "electrolytes") {
    if (context.isTraining) {
      return {
        title: "Consigliato oggi",
        dose: "1 dose piena",
        reason: "Allenamento: 800-1000 ml d’acqua, metà prima e metà durante.",
        shouldNotify: true,
      };
    }

    if (context.isHot || context.highSweat || context.longWalk || context.lowPressure) {
      return {
        title: "Consigliato oggi",
        dose: "mezza dose",
        reason: "Caldo, pressione bassa, sudorazione o giornata attiva.",
        shouldNotify: true,
      };
    }

    return {
      title: "Non necessario",
      dose: "niente",
      reason: "Giornata tranquilla: non usarli come bibita casuale.",
      shouldNotify: false,
    };
  }

  if (item.frequency === "protein" || item.id === "whey") {
    if (context.proteinTotal < context.proteinMin) {
      return {
        title: "Valuta a fine giornata",
        dose: item.dose,
        reason: `Proteine registrate: ${context.proteinTotal}g su ${context.proteinMin}-${context.proteinMax}g.`,
        shouldNotify: true,
      };
    }

    return {
      title: "Probabilmente opzionale",
      dose: "solo se serve",
      reason: "Se arrivi già col cibo, puoi saltarla.",
      shouldNotify: false,
    };
  }

  return {
    title: item.frequency === "daily" ? "Sempre oggi" : "Personalizzato",
    dose: item.dose,
    reason: item.notes || "Elemento aggiunto allo stack.",
    shouldNotify: item.frequency === "daily",
  };
}

function completionFor(log, stack, waterTarget) {
  if (!log) return 0;
  const taken = stack.filter((item) => log.supplements?.[item.id]?.taken).length;
  const proteinOk = getProteinTotal(log) >= 120 ? 1 : 0;
  const waterOk = log.waterMl >= waterTarget ? 1 : 0;
  return Math.round(((taken + proteinOk + waterOk) / (stack.length + 2)) * 100);
}

function getProteinTotal(log) {
  return (log.proteinMeals || []).reduce((sum, meal) => sum + (meal.done ? Number(meal.grams || 0) : 0), 0);
}

export default function App() {
  const [state, setState] = useState(loadState);
  const [weather, setWeather] = useState({ loading: false, available: false });
  const [cityQuery, setCityQuery] = useState(state.settings.weatherLocation?.name || "");
  const [showAddSupplement, setShowAddSupplement] = useState(false);
  const [newMealName, setNewMealName] = useState("");
  const [newMealProtein, setNewMealProtein] = useState("25");
  const [selectedHistoryDate, setSelectedHistoryDate] = useState(todayKey());
  const [notificationPermission, setNotificationPermission] = useState(getNotificationPermission);
  const notificationTimers = useRef([]);

  const log = ensureTodayLog(state);
  const isHot = Boolean(
    weather.available &&
      (weather.maxTemp >= state.settings.hotTempThreshold ||
        weather.apparentTemp >= state.settings.apparentTempThreshold)
  );

  const waterTarget = log.isTraining || isHot || log.flags.highSweat || log.flags.longWalk
    ? state.settings.waterGym
    : state.settings.waterRest;

  const proteinTotal = getProteinTotal(log);
  const context = {
    isTraining: log.isTraining,
    isHot,
    highSweat: log.flags.highSweat,
    longWalk: log.flags.longWalk,
    lowPressure: state.settings.lowPressureDefault,
    proteinTotal,
    proteinMin: state.settings.proteinTargetMin,
    proteinMax: state.settings.proteinTargetMax,
  };

  const todaysPlan = state.stack.map((item) => ({ item, rec: recommendationFor(item, context) }));
  const recentDays = useMemo(() => getLastDays(14), [state.logs]);
  const selectedHistoryLog = state.logs[selectedHistoryDate];

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state]);

  useEffect(() => {
    updateToday((current) => current);

    if (state.settings.weatherLocation) {
      fetchWeatherByCoords(state.settings.weatherLocation);
    }
  }, []);

  useEffect(() => {
    notificationTimers.current.forEach(clearTimeout);
    notificationTimers.current = [];

    if (!state.settings.notificationsEnabled || notificationPermission !== "granted") return;

    todaysPlan.forEach(({ item, rec }) => {
      const entry = log.supplements[item.id];
      if (!entry?.notify || !rec.shouldNotify || entry.taken) return;

      const delay = minutesUntil(entry.reminder);
      if (!delay) return;

      const timer = setTimeout(() => {
        showDeviceNotification(item.name, `${rec.title}: ${rec.dose}. ${rec.reason}`);
      }, delay);

      notificationTimers.current.push(timer);
    });

    log.proteinMeals.forEach((meal) => {
      if (!meal.notify || meal.done) return;
      const delay = minutesUntil(meal.reminder);
      if (!delay) return;

      const timer = setTimeout(() => {
        showDeviceNotification("Proteine", `${meal.name}: registra circa ${meal.grams}g se hai mangiato.`);
      }, delay);

      notificationTimers.current.push(timer);
    });

    return () => notificationTimers.current.forEach(clearTimeout);
  }, [state, notificationPermission, todaysPlan.length, proteinTotal]);

  function updateToday(updater) {
    const date = todayKey();
    setState((current) => {
      const currentLog = ensureTodayLog(current);
      const nextLog = typeof updater === "function" ? updater(currentLog) : { ...currentLog, ...updater };
      return {
        ...current,
        logs: {
          ...current.logs,
          [date]: nextLog,
        },
      };
    });
  }

  function updateSettings(patch) {
    setState((current) => ({
      ...current,
      settings: {
        ...current.settings,
        ...patch,
      },
    }));
  }

  async function requestNotifications() {
    if (!("Notification" in window)) {
      setNotificationPermission("unsupported");
      return;
    }

    const permission = await Notification.requestPermission();
    setNotificationPermission(permission);

    if (permission === "granted") {
      updateSettings({ notificationsEnabled: true });
      showDeviceNotification("Reborn Daily", "Notifiche attivate. I promemoria funzionano mentre la PWA è aperta/installata.");
    }
  }

  function toggleNotificationSystem() {
    if (notificationPermission !== "granted") {
      requestNotifications();
      return;
    }

    updateSettings({ notificationsEnabled: !state.settings.notificationsEnabled });
  }

  async function fetchWeatherByCoords(location) {
    setWeather({ loading: true, available: false });

    try {
      const params = new URLSearchParams({
        latitude: String(location.latitude),
        longitude: String(location.longitude),
        daily: "temperature_2m_max,apparent_temperature_max,precipitation_probability_max",
        timezone: "auto",
      });

      const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`);
      const data = await response.json();

      setWeather({
        loading: false,
        available: true,
        locationName: location.name,
        maxTemp: Math.round(data.daily.temperature_2m_max[0]),
        apparentTemp: Math.round(data.daily.apparent_temperature_max[0]),
        rain: data.daily.precipitation_probability_max[0],
      });
    } catch {
      setWeather({ loading: false, available: false, error: "Meteo non caricato" });
    }
  }

  function fetchWeatherFromDevice() {
    setWeather({ loading: true, available: false });

    if (!navigator.geolocation) {
      setWeather({ loading: false, available: false, error: "Geolocalizzazione non supportata" });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const location = {
          name: "Posizione attuale",
          latitude: coords.latitude,
          longitude: coords.longitude,
        };
        updateSettings({ weatherLocation: location });
        fetchWeatherByCoords(location);
      },
      () => setWeather({ loading: false, available: false, error: "Permesso posizione non concesso" }),
      { enableHighAccuracy: false, timeout: 8000 }
    );
  }

  async function fetchWeatherByCity(event) {
    event.preventDefault();
    const query = cityQuery.trim();
    if (!query) return;

    setWeather({ loading: true, available: false });

    try {
      const params = new URLSearchParams({ name: query, count: "1", language: "it", format: "json" });
      const response = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${params.toString()}`);
      const data = await response.json();
      const result = data.results?.[0];

      if (!result) {
        setWeather({ loading: false, available: false, error: "Città non trovata" });
        return;
      }

      const location = {
        name: `${result.name}${result.admin1 ? `, ${result.admin1}` : ""}`,
        latitude: result.latitude,
        longitude: result.longitude,
      };

      updateSettings({ weatherLocation: location });
      fetchWeatherByCoords(location);
    } catch {
      setWeather({ loading: false, available: false, error: "Ricerca meteo fallita" });
    }
  }

  function toggleSupplement(id) {
    updateToday((current) => {
      const entry = current.supplements[id];
      return {
        ...current,
        supplements: {
          ...current.supplements,
          [id]: {
            ...entry,
            taken: !entry?.taken,
            takenAt: !entry?.taken
              ? new Date().toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })
              : null,
          },
        },
      };
    });
  }

  function updateSupplement(id, patch) {
    updateToday((current) => ({
      ...current,
      supplements: {
        ...current.supplements,
        [id]: {
          ...current.supplements[id],
          ...patch,
        },
      },
    }));
  }

  function addWater(amount) {
    updateToday((current) => ({ ...current, waterMl: Math.max(0, current.waterMl + amount) }));
  }

  function updateMeal(id, patch) {
    updateToday((current) => ({
      ...current,
      proteinMeals: current.proteinMeals.map((meal) => meal.id === id ? { ...meal, ...patch } : meal),
    }));
  }

  function removeMeal(id) {
    updateToday((current) => ({
      ...current,
      proteinMeals: current.proteinMeals.filter((meal) => meal.id !== id),
    }));
  }

  function addMeal() {
    if (!newMealName.trim()) return;
    const meal = {
      id: crypto.randomUUID(),
      name: newMealName.trim(),
      target: Number(newMealProtein || 0),
      grams: Number(newMealProtein || 0),
      reminder: "12:00",
      notify: false,
      done: false,
    };

    updateToday((current) => ({ ...current, proteinMeals: [...current.proteinMeals, meal] }));
    setNewMealName("");
    setNewMealProtein("25");
  }

  function addSupplement(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") || "").trim();
    const dose = String(form.get("dose") || "").trim();
    if (!name || !dose) return;

    const newItem = {
      id: crypto.randomUUID(),
      name,
      dose,
      frequency: String(form.get("frequency") || "daily"),
      defaultReminder: String(form.get("reminder") || "10:00"),
      defaultNotify: false,
      notes: String(form.get("notes") || ""),
      icon: "spark",
    };

    setState((current) => ({ ...current, stack: [...current.stack, newItem] }));
    setShowAddSupplement(false);
  }

  return (
    <div className="appShell">
      <div className="bgOrb bgOrbOne" />
      <div className="bgOrb bgOrbTwo" />

      <header className="topbar glass">
        <div>
          <p className="eyebrow">Reborn Daily</p>
          <h1>Stack Tracker</h1>
        </div>
        <button className="roundBtn" type="button" aria-label="settings">
          <Settings size={20} />
        </button>
      </header>

      <main className="mobileLayout">
        <section className="glass todayCard">
          <div className="sectionHeader compact">
            <div>
              <p className="eyebrow">Oggi</p>
              <h2>{log.isTraining ? "Training day" : "Rest day"}</h2>
            </div>
            <button
              className={log.isTraining ? "toggleTraining active" : "toggleTraining"}
              type="button"
              onClick={() => updateToday((current) => ({ ...current, isTraining: !current.isTraining }))}
            >
              <Dumbbell size={18} />
              {log.isTraining ? "Allenamento" : "Riposo"}
            </button>
          </div>

          <div className="todaySummary">
            <p>Dati consigliati</p>
            <ul>
              {todaysPlan.map(({ item, rec }) => (
                <li key={item.id}>
                  <strong>{item.name}</strong>
                  <span>{rec.title} · {rec.dose}</span>
                </li>
              ))}
              <li>
                <strong>Acqua</strong>
                <span>{waterTarget} ml {log.flags.highSweat || log.flags.longWalk ? "· target aumentato" : ""}</span>
              </li>
              <li>
                <strong>Pressione bassa</strong>
                <span>Considerata sempre nel piano elettroliti.</span>
              </li>
            </ul>
          </div>

          <div className="smartFlags">
            <button
              className={log.flags.highSweat ? "chip selected" : "chip"}
              type="button"
              onClick={() => updateToday((current) => ({ ...current, flags: { ...current.flags, highSweat: !current.flags.highSweat } }))}
            >
              <Flame size={16} />
              Ho sudato molto
            </button>
            <button
              className={log.flags.longWalk ? "chip selected" : "chip"}
              type="button"
              onClick={() => updateToday((current) => ({ ...current, flags: { ...current.flags, longWalk: !current.flags.longWalk } }))}
            >
              <Activity size={16} />
              Camminata / mare
            </button>
          </div>
        </section>

        <section className="glass notificationCard">
          <div className="sectionHeader compact">
            <div className="sectionTitle flat">
              <IconBubble type="spark" />
              <div>
                <h3>Notifiche</h3>
                <p>{notificationPermission === "granted" ? "Permesso concesso" : "Permesso non attivo"}</p>
              </div>
            </div>
            <button
              className={state.settings.notificationsEnabled ? "miniBtn active" : "miniBtn"}
              type="button"
              onClick={toggleNotificationSystem}
            >
              {state.settings.notificationsEnabled ? <Bell size={16} /> : <BellOff size={16} />}
            </button>
          </div>
          <p className="mutedText">
            {notificationPermission === "unsupported"
              ? "Questo browser non supporta le notifiche web."
              : state.settings.notificationsEnabled
                ? "Promemoria attivi per gli orari abilitati."
                : "Attiva le notifiche per ricevere i promemoria dispositivo."}
          </p>
        </section>

        <section className="glass weatherCard">
          <div className="sectionHeader compact">
            <div className="sectionTitle flat">
              <IconBubble type="weather" />
              <div>
                <h3>Meteo smart</h3>
                <p>{weather.available ? weather.locationName : "Scegli città o posizione"}</p>
              </div>
            </div>
            <button className="miniBtn" type="button" onClick={fetchWeatherFromDevice}>
              <MapPin size={16} />
            </button>
          </div>

          <form className="citySearch" onSubmit={fetchWeatherByCity}>
            <input
              value={cityQuery}
              onChange={(event) => setCityQuery(event.target.value)}
              placeholder="es. Cesena"
            />
            <button type="submit"><Search size={17} /></button>
          </form>

          {weather.available ? (
            <div className="weatherGrid">
              <div>
                <span>Max</span>
                <strong>{weather.maxTemp}°</strong>
              </div>
              <div>
                <span>Percepita</span>
                <strong>{weather.apparentTemp}°</strong>
              </div>
              <div>
                <span>Pioggia</span>
                <strong>{weather.rain}%</strong>
              </div>
            </div>
          ) : (
            <p className="mutedText">{weather.loading ? "Caricamento meteo..." : weather.error || "Meteo non disponibile."}</p>
          )}
        </section>

        <section className="glass waterCard">
          <div className="sectionHeader compact">
            <div className="sectionTitle flat">
              <IconBubble type="water" />
              <div>
                <h3>Acqua</h3>
                <p>{log.waterMl} / {waterTarget} ml</p>
              </div>
            </div>
          </div>

          <div className="waterVisual" style={{ "--progress": `${Math.min(100, (log.waterMl / waterTarget) * 100)}%` }}>
            <div>
              <strong>{Math.min(100, Math.round((log.waterMl / waterTarget) * 100))}%</strong>
              <span>{log.waterMl >= waterTarget ? "target completato" : "idratazione"}</span>
            </div>
          </div>

          <div className="waterActions">
            {[250, 500, 750].map((amount) => (
              <button key={amount} type="button" onClick={() => addWater(amount)}>+{amount}</button>
            ))}
            <button type="button" onClick={() => addWater(-250)}>-250</button>
          </div>
        </section>

        <section className="glass stackCard">
          <div className="sectionHeader compact">
            <div>
              <p className="eyebrow">Stack</p>
              <h2>Integratori</h2>
            </div>
            <button className="addBtn" type="button" onClick={() => setShowAddSupplement(true)}>
              <Plus size={17} />
              Aggiungi
            </button>
          </div>

          <div className="supplementList">
            {state.stack.map((item) => {
              const rec = recommendationFor(item, context);
              const entry = log.supplements[item.id] || {};

              return (
                <article className={entry.taken ? "supplement done" : "supplement"} key={item.id}>
                  <div className="supplementMain">
                    <IconBubble type={item.icon} />
                    <div>
                      <h3>{item.name}</h3>
                      <p>{rec.title} · {rec.dose}</p>
                      <span>{rec.reason}</span>
                    </div>
                  </div>

                  <div className="supplementActions">
                    <label className="timeField">
                      <AlarmClock size={15} />
                      <input
                        type="time"
                        value={entry.reminder || item.defaultReminder || "10:00"}
                        onChange={(event) => updateSupplement(item.id, { reminder: event.target.value })}
                      />
                    </label>
                    <button
                      className={entry.notify ? "notifyBtn active" : "notifyBtn"}
                      type="button"
                      onClick={() => updateSupplement(item.id, { notify: !entry.notify })}
                    >
                      {entry.notify ? <Bell size={16} /> : <BellOff size={16} />}
                    </button>
                    <button
                      className={entry.taken ? "takenBtn active" : "takenBtn"}
                      type="button"
                      onClick={() => toggleSupplement(item.id)}
                    >
                      {entry.taken ? <Check size={18} /> : <ChevronRight size={18} />}
                      {entry.taken ? "Preso" : "Da prendere"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <section className="glass proteinCard">
          <div className="sectionHeader compact">
            <div>
              <p className="eyebrow">Proteine</p>
              <h2>{proteinTotal}g</h2>
            </div>
            <span className={proteinTotal >= state.settings.proteinTargetMin ? "statusPill ok" : "statusPill"}>
              target {state.settings.proteinTargetMin}-{state.settings.proteinTargetMax}g
            </span>
          </div>

          <div className="proteinProgress">
            <div style={{ width: `${Math.min(100, (proteinTotal / state.settings.proteinTargetMin) * 100)}%` }} />
          </div>

          <div className="mealList">
            {log.proteinMeals.map((meal) => (
              <article className={meal.done ? "meal done" : "meal"} key={meal.id}>
                <button type="button" onClick={() => updateMeal(meal.id, { done: !meal.done })}>
                  {meal.done && <Check size={15} />}
                </button>
                <input
                  value={meal.name}
                  onChange={(event) => updateMeal(meal.id, { name: event.target.value })}
                />
                <input
                  inputMode="numeric"
                  value={meal.grams}
                  onChange={(event) => updateMeal(meal.id, { grams: event.target.value })}
                />
                <span>g</span>
                <input
                  className="mealTime"
                  type="time"
                  value={meal.reminder || "12:00"}
                  onChange={(event) => updateMeal(meal.id, { reminder: event.target.value })}
                />
                <button
                  className={meal.notify ? "notifyBtn active" : "notifyBtn"}
                  type="button"
                  onClick={() => updateMeal(meal.id, { notify: !meal.notify })}
                >
                  {meal.notify ? <Bell size={14} /> : <BellOff size={14} />}
                </button>
                <button className="deleteBtn" type="button" onClick={() => removeMeal(meal.id)}>
                  <Trash2 size={15} />
                </button>
              </article>
            ))}
          </div>

          <div className="addMealRow">
            <input
              placeholder="Nuovo pasto"
              value={newMealName}
              onChange={(event) => setNewMealName(event.target.value)}
            />
            <input
              inputMode="numeric"
              value={newMealProtein}
              onChange={(event) => setNewMealProtein(event.target.value)}
            />
            <button type="button" onClick={addMeal}>+</button>
          </div>
        </section>

        {log.isTraining && (
          <section className="glass trainingCard">
            <div className="sectionHeader compact">
              <div>
                <p className="eyebrow">Training</p>
                <h2>Allenamento</h2>
              </div>
              <button
                className={log.training.done ? "statusPill ok" : "statusPill"}
                type="button"
                onClick={() => updateToday((current) => ({ ...current, training: { ...current.training, done: !current.training.done } }))}
              >
                {log.training.done ? "fatto" : "da fare"}
              </button>
            </div>

            <div className="trainingGrid">
              <label>
                Tipo
                <select value={log.training.type} onChange={(event) => updateToday((current) => ({ ...current, training: { ...current.training, type: event.target.value } }))}>
                  <option>Full body</option>
                  <option>Upper</option>
                  <option>Lower</option>
                  <option>Push</option>
                  <option>Pull</option>
                  <option>Gambe</option>
                  <option>Cardio</option>
                  <option>Altro</option>
                </select>
              </label>
              <label>
                Durata
                <input inputMode="numeric" placeholder="75" value={log.training.duration} onChange={(event) => updateToday((current) => ({ ...current, training: { ...current.training, duration: event.target.value } }))} />
              </label>
              <label>
                Intensità {log.training.intensity}/10
                <input type="range" min="1" max="10" value={log.training.intensity} onChange={(event) => updateToday((current) => ({ ...current, training: { ...current.training, intensity: Number(event.target.value) } }))} />
              </label>
              <label>
                Energia
                <select value={log.training.energy} onChange={(event) => updateToday((current) => ({ ...current, training: { ...current.training, energy: event.target.value } }))}>
                  <option>bassa</option>
                  <option>media</option>
                  <option>alta</option>
                </select>
              </label>
              <label>
                Pump
                <select value={log.training.pump} onChange={(event) => updateToday((current) => ({ ...current, training: { ...current.training, pump: event.target.value } }))}>
                  <option>scarso</option>
                  <option>medio</option>
                  <option>alto</option>
                </select>
              </label>
              <label>
                Peso kg
                <input inputMode="decimal" placeholder="98" value={log.training.bodyWeight} onChange={(event) => updateToday((current) => ({ ...current, training: { ...current.training, bodyWeight: event.target.value } }))} />
              </label>
            </div>

            <label className="notesField">
              Note
              <textarea value={log.training.notes} onChange={(event) => updateToday((current) => ({ ...current, training: { ...current.training, notes: event.target.value } }))} placeholder="pump, energia, esercizi, sensazioni..." />
            </label>
          </section>
        )}

        <section className="glass historyCard">
          <div className="sectionHeader compact">
            <div>
              <p className="eyebrow">Storico</p>
              <h2>Giornate</h2>
            </div>
            <History className="mutedIcon" size={24} />
          </div>

          <div className="historyStrip">
            {recentDays.map((date) => {
              const dayLog = state.logs[date];
              const target = dayLog?.isTraining ? state.settings.waterGym : state.settings.waterRest;
              const completion = completionFor(dayLog, state.stack, target);
              return (
                <button key={date} className={selectedHistoryDate === date ? "historyDay selected" : "historyDay"} type="button" onClick={() => setSelectedHistoryDate(date)}>
                  <span>{formatDay(date)}</span>
                  <strong>{completion}%</strong>
                </button>
              );
            })}
          </div>

          <div className="historyDetails">
            {selectedHistoryLog ? (
              <>
                <div><span>Stack</span><strong>{state.stack.filter((item) => selectedHistoryLog.supplements?.[item.id]?.taken).length}/{state.stack.length}</strong></div>
                <div><span>Acqua</span><strong>{selectedHistoryLog.waterMl || 0}ml</strong></div>
                <div><span>Proteine</span><strong>{getProteinTotal(selectedHistoryLog)}g</strong></div>
                <div><span>Training</span><strong>{selectedHistoryLog.isTraining ? selectedHistoryLog.training?.type || "palestra" : "riposo"}</strong></div>
              </>
            ) : (
              <p className="emptyHistory">Nessun dato registrato per questa giornata.</p>
            )}
          </div>
        </section>
      </main>

      {showAddSupplement && (
        <div className="modalBackdrop">
          <form className="modal glass" onSubmit={addSupplement}>
            <button className="closeBtn" type="button" onClick={() => setShowAddSupplement(false)}><X size={18} /></button>
            <p className="eyebrow">Nuovo</p>
            <h2>Aggiungi allo stack</h2>
            <label>Nome<input name="name" placeholder="Magnesio" /></label>
            <label>Dose<input name="dose" placeholder="1 compressa" /></label>
            <label>Promemoria<input name="reminder" type="time" defaultValue="10:00" /></label>
            <label>Frequenza
              <select name="frequency">
                <option value="daily">Tutti i giorni</option>
                <option value="smart">Smart / al bisogno</option>
                <option value="protein">In base alle proteine</option>
              </select>
            </label>
            <label>Note<textarea name="notes" placeholder="es. meglio con un pasto" /></label>
            <button className="primaryAction" type="submit">Salva</button>
          </form>
        </div>
      )}
    </div>
  );
}
