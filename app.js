// Мой ритм: привычки, сон, дневные приоритеты, фокус и статистика.
// Все записи хранятся локально в браузере пользователя.

const STORAGE_KEY = "my-rhythm-productivity-v4";
const LEGACY_KEY = "simple-habit-tracker-v1";
const FOCUS_DURATION = 25 * 60;
const $ = (selector) => document.querySelector(selector);

function dateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
const todayKey = () => dateKey(new Date());

const defaultHabits = [
  { id: 1, name: "Выпить стакан воды", completions: [] },
  { id: 2, name: "Сделать зарядку", completions: [] },
  { id: 3, name: "Прочитать 10 страниц", completions: [] }
];

function emptyState() {
  return {
    habits: defaultHabits.map((habit) => ({ ...habit, completions: [] })),
    days: {},
    sleepLogs: {}
  };
}

// Приводим привычки к единому формату и переносим отметки из старой версии.
function normalizeHabits(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((item) => item && typeof item.name === "string")
    .map((item, index) => {
      let completions = Array.isArray(item.completions) ? item.completions : [];
      if (item.completed === true && completions.length === 0) completions = [todayKey()];
      return {
        id: item.id ?? Date.now() + index,
        name: item.name,
        completions: [...new Set(completions.filter((day) => typeof day === "string"))]
      };
    });
}

function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      return {
        habits: normalizeHabits(parsed.habits),
        days: parsed.days && typeof parsed.days === "object" ? parsed.days : {},
        sleepLogs: parsed.sleepLogs && typeof parsed.sleepLogs === "object" ? parsed.sleepLogs : {}
      };
    }

    // Переносим привычки из предыдущей опубликованной версии.
    const legacy = localStorage.getItem(LEGACY_KEY);
    if (legacy) {
      const oldHabits = JSON.parse(legacy);
      return { habits: normalizeHabits(oldHabits), days: {}, sleepLogs: {} };
    }
  } catch (error) {
    console.warn("Не удалось загрузить сохранённые данные:", error);
  }
  return emptyState();
}

let state = loadState();

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.warn("Не удалось сохранить данные:", error);
    const status = $("#journal-save-status");
    if (status) status.textContent = "Не удалось сохранить";
  }
}

function ensureDay(key = todayKey()) {
  if (!state.days[key]) state.days[key] = { priorities: [], note: "", focusSessions: [] };
  const day = state.days[key];
  if (!Array.isArray(day.priorities)) day.priorities = [];
  if (!Array.isArray(day.focusSessions)) day.focusSessions = [];
  if (typeof day.note !== "string") day.note = "";
  return day;
}

function formatDate() {
  $("#current-date").textContent = new Intl.DateTimeFormat("ru-RU", {
    weekday: "long", day: "numeric", month: "long", year: "numeric"
  }).format(new Date());
}

function isHabitDone(habit, key = todayKey()) {
  return habit.completions.includes(key);
}

function renderOverview() {
  const total = state.habits.length;
  const completed = state.habits.filter((habit) => isHabitDone(habit)).length;
  const percent = total ? Math.round((completed / total) * 100) : 0;
  $("#completed-count").textContent = completed;
  $("#total-count").textContent = total;
  $("#progress-percent").textContent = `${percent}%`;
  $("#progress-fill").style.width = `${percent}%`;
  $("#progress-track").setAttribute("aria-valuenow", String(percent));

  let caption = "Начните с одного небольшого действия.";
  if (total && percent === 100) caption = "Все привычки выполнены. Отличная работа.";
  else if (completed) caption = "Хороший темп. Продолжайте в своём ритме.";
  $("#progress-caption").textContent = caption;
}

function createListItem({ name, done, onToggle, onDelete, deleteLabel }) {
  const row = document.createElement("li");
  row.className = `item-row${done ? " is-done" : ""}`;

  const check = document.createElement("button");
  check.type = "button";
  check.className = "item-check";
  check.textContent = done ? "✓" : "";
  check.setAttribute("aria-pressed", String(done));
  check.setAttribute("aria-label", done
    ? `Отметить «${name}» невыполненным`
    : `Отметить «${name}» выполненным`);
  check.addEventListener("click", onToggle);

  const text = document.createElement("span");
  text.className = "item-name";
  text.textContent = name;

  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "delete-item";
  remove.textContent = "×";
  remove.setAttribute("aria-label", deleteLabel);
  remove.addEventListener("click", onDelete);

  row.append(check, text, remove);
  return row;
}

function renderHabits() {
  const list = $("#habit-list");
  list.replaceChildren();

  state.habits.forEach((habit) => {
    list.appendChild(createListItem({
      name: habit.name,
      done: isHabitDone(habit),
      deleteLabel: `Удалить привычку «${habit.name}»`,
      onToggle: () => toggleHabit(habit.id),
      onDelete: () => deleteHabit(habit.id)
    }));
  });
  $("#habits-empty").hidden = state.habits.length > 0;
}

function toggleHabit(id) {
  const key = todayKey();
  state.habits = state.habits.map((habit) => {
    if (habit.id !== id) return habit;
    const wasDone = habit.completions.includes(key);
    return {
      ...habit,
      completions: wasDone
        ? habit.completions.filter((day) => day !== key)
        : [...habit.completions, key]
    };
  });
  saveState();
  renderAll();
}

function deleteHabit(id) {
  state.habits = state.habits.filter((habit) => habit.id !== id);
  saveState();
  renderAll();
}

function renderPriorities() {
  const priorities = ensureDay().priorities;
  const list = $("#priority-list");
  list.replaceChildren();

  priorities.forEach((priority) => {
    list.appendChild(createListItem({
      name: priority.text,
      done: priority.done,
      deleteLabel: `Удалить приоритет «${priority.text}»`,
      onToggle: () => {
        priority.done = !priority.done;
        saveState();
        renderAll();
      },
      onDelete: () => {
        const day = ensureDay();
        day.priorities = day.priorities.filter((item) => item.id !== priority.id);
        saveState();
        renderAll();
      }
    }));
  });

  $("#priority-counter").textContent = `${priorities.length} / 3`;
  $("#priorities-empty").hidden = priorities.length > 0;
  $("#add-priority-button").hidden = priorities.length >= 3;
  $("#priority-form").hidden = priorities.length >= 3 || $("#priority-form").dataset.open !== "true";
}

function addHabit(event) {
  event.preventDefault();
  const input = $("#habit-input");
  const name = input.value.trim();
  if (!name) return;

  state.habits.push({ id: Date.now(), name, completions: [] });
  saveState();
  input.value = "";
  $("#add-habit-form").hidden = true;
  $("#add-habit-button").hidden = false;
  renderAll();
}

function addPriority(event) {
  event.preventDefault();
  const input = $("#priority-input");
  const text = input.value.trim();
  const priorities = ensureDay().priorities;
  if (!text || priorities.length >= 3) return;

  priorities.push({ id: Date.now(), text, done: false });
  saveState();
  input.value = "";
  $("#priority-form").dataset.open = "false";
  renderAll();
}

function parseTime(value) {
  const parts = value.split(":").map(Number);
  if (parts.length !== 2 || parts.some(Number.isNaN)) return null;
  return parts[0] * 60 + parts[1];
}

function calculateSleepMinutes(bedtime, waketime) {
  const bed = parseTime(bedtime);
  const wake = parseTime(waketime);
  if (bed === null || wake === null) return null;
  let duration = wake - bed;
  if (duration <= 0) duration += 24 * 60;
  // Защита от случайного ввода почти целых суток.
  if (duration < 60 || duration > 18 * 60) return null;
  return duration;
}

function formatDuration(minutes) {
  if (minutes == null) return "—";
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins ? `${hours} ч ${mins} мин` : `${hours} ч`;
}

function saveSleep(event) {
  event.preventDefault();
  const bedtime = $("#sleep-bedtime").value;
  const waketime = $("#sleep-waketime").value;
  const duration = calculateSleepMinutes(bedtime, waketime);

  if (duration === null) {
    $("#sleep-status").textContent = "Проверь время";
    $("#sleep-status").title = "Укажи реальный интервал сна от 1 до 18 часов.";
    return;
  }

  state.sleepLogs[todayKey()] = {
    bedtime,
    waketime,
    durationMinutes: duration,
    quality: Number($("#sleep-quality").value),
    note: $("#sleep-note").value.trim()
  };
  saveState();
  renderSleep();
  renderStats();
}

function renderSleep() {
  const log = state.sleepLogs[todayKey()];
  const result = $("#sleep-result");

  if (!log) {
    $("#sleep-status").textContent = "Нет записи";
    result.hidden = true;
    return;
  }

  $("#sleep-bedtime").value = log.bedtime;
  $("#sleep-waketime").value = log.waketime;
  $("#sleep-quality").value = String(log.quality || 4);
  $("#sleep-note").value = log.note || "";
  $("#sleep-status").textContent = "Записано";
  $("#sleep-duration").textContent = formatDuration(log.durationMinutes);
  $("#sleep-result-note").textContent = `Качество: ${log.quality || 4} из 5`;
  result.hidden = false;
}

function renderJournal() {
  const note = ensureDay().note;
  $("#daily-note").value = note;
  $("#note-character-count").textContent = `${note.length} / 1200`;
}

function getLastSevenDays() {
  const days = [];
  for (let offset = 6; offset >= 0; offset--) {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - offset);
    days.push({
      key: dateKey(date),
      label: new Intl.DateTimeFormat("ru-RU", { weekday: "short" }).format(date).replace(".", ""),
      today: offset === 0
    });
  }
  return days;
}

function renderBarChart(container, values, formatValue) {
  container.replaceChildren();
  const max = Math.max(1, ...values.map((entry) => entry.value));

  values.forEach((entry) => {
    const column = document.createElement("div");
    column.className = "chart-column";

    const space = document.createElement("div");
    space.className = "chart-bar-space";

    const bar = document.createElement("div");
    bar.className = `chart-bar${entry.today ? " today" : ""}`;
    bar.style.height = `${entry.value > 0 ? Math.max(5, (entry.value / max) * 100) : 2}%`;
    bar.title = `${entry.label}: ${formatValue(entry.value)}`;

    const value = document.createElement("span");
    value.className = "chart-value";
    value.textContent = entry.value > 0 ? formatValue(entry.value) : "·";
    bar.appendChild(value);

    const label = document.createElement("span");
    label.className = `chart-day${entry.today ? " today" : ""}`;
    label.textContent = entry.label;

    space.appendChild(bar);
    column.append(space, label);
    container.appendChild(column);
  });
}

function plural(number, one, few, many) {
  const n = Math.abs(number) % 100;
  const last = n % 10;
  if (n > 10 && n < 20) return many;
  if (last > 1 && last < 5) return few;
  if (last === 1) return one;
  return many;
}

function renderStats() {
  const days = getLastSevenDays();

  const sleepValues = days.map((day) => ({
    ...day,
    value: state.sleepLogs[day.key] ? state.sleepLogs[day.key].durationMinutes / 60 : 0
  }));
  const sleepDays = sleepValues.filter((day) => day.value > 0).length;
  const averageSleepMinutes = sleepDays
    ? Math.round(sleepValues.reduce((sum, day) => sum + day.value * 60, 0) / sleepDays)
    : null;

  const habitValues = days.map((day) => ({
    ...day,
    value: state.habits.reduce((sum, habit) => sum + (habit.completions.includes(day.key) ? 1 : 0), 0)
  }));
  const possibleHabitChecks = state.habits.length * 7;
  const completedHabitChecks = habitValues.reduce((sum, day) => sum + day.value, 0);
  const habitRate = possibleHabitChecks
    ? Math.round((completedHabitChecks / possibleHabitChecks) * 100)
    : 0;

  let focusMinutes = 0;
  let focusCount = 0;
  let priorityCount = 0;
  let prioritiesDone = 0;

  days.forEach((day) => {
    const data = state.days[day.key];
    if (!data) return;
    const sessions = Array.isArray(data.focusSessions) ? data.focusSessions : [];
    focusCount += sessions.length;
    focusMinutes += sessions.reduce((sum, session) => sum + (Number(session.minutes) || 25), 0);
    const priorities = Array.isArray(data.priorities) ? data.priorities : [];
    priorityCount += priorities.length;
    prioritiesDone += priorities.filter((item) => item.done).length;
  });

  $("#average-sleep").textContent = averageSleepMinutes === null
    ? "—"
    : `${(averageSleepMinutes / 60).toFixed(1).replace(".", ",")} ч`;
  $("#sleep-days-count").textContent = sleepDays
    ? `${sleepDays} ${plural(sleepDays, "ночь", "ночи", "ночей")} с записью`
    : "Нет записей";
  $("#weekly-habit-rate").textContent = `${habitRate}%`;
  $("#weekly-focus-time").textContent = focusMinutes >= 60
    ? `${Math.floor(focusMinutes / 60)} ч ${focusMinutes % 60} м`
    : `${focusMinutes} м`;
  $("#weekly-focus-count").textContent = `${focusCount} ${plural(focusCount, "сессия", "сессии", "сессий")}`;
  $("#weekly-priority-rate").textContent = priorityCount
    ? `${Math.round((prioritiesDone / priorityCount) * 100)}%`
    : "—";

  renderBarChart($("#sleep-chart"), sleepValues, (value) => `${value.toFixed(1)}ч`);
  renderBarChart($("#habits-chart"), habitValues, (value) => String(value));
}

// Pomodoro: в статистику попадают только полностью завершённые 25-минутные сессии.
let remainingSeconds = FOCUS_DURATION;
let focusInterval = null;
let focusRunning = false;

function updateTimerDisplay() {
  const minutes = Math.floor(remainingSeconds / 60);
  const seconds = remainingSeconds % 60;
  $("#focus-timer").textContent = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  const elapsed = FOCUS_DURATION - remainingSeconds;
  $("#timer-track-fill").style.width = `${(elapsed / FOCUS_DURATION) * 100}%`;
  $("#timer-start-button").textContent = focusRunning ? "Пауза" : "Начать фокус";
}

function renderFocusToday() {
  const sessions = ensureDay().focusSessions;
  const minutes = sessions.reduce((sum, session) => sum + (Number(session.minutes) || 25), 0);
  $("#focus-today-count").textContent = sessions.length;
  $("#focus-today-minutes").textContent = minutes;
}

function completeFocusSession() {
  clearInterval(focusInterval);
  focusInterval = null;
  focusRunning = false;
  ensureDay().focusSessions.push({ minutes: 25, completedAt: new Date().toISOString() });
  saveState();
  remainingSeconds = FOCUS_DURATION;
  updateTimerDisplay();
  $("#timer-status").textContent = "Сессия завершена. Отличная концентрация!";
  renderFocusToday();
  renderStats();
}

function toggleFocusTimer() {
  if (focusRunning) {
    clearInterval(focusInterval);
    focusInterval = null;
    focusRunning = false;
    $("#timer-status").textContent = "Пауза. Можно продолжить, когда будете готовы.";
    updateTimerDisplay();
    return;
  }

  focusRunning = true;
  $("#timer-status").textContent = "Фокус на одной задаче. Не отвлекайтесь.";
  updateTimerDisplay();
  focusInterval = setInterval(() => {
    remainingSeconds -= 1;
    updateTimerDisplay();
    if (remainingSeconds <= 0) completeFocusSession();
  }, 1000);
}

function resetFocusTimer() {
  clearInterval(focusInterval);
  focusInterval = null;
  focusRunning = false;
  remainingSeconds = FOCUS_DURATION;
  $("#timer-status").textContent = "Таймер сброшен. Готовы начать заново?";
  updateTimerDisplay();
}

function renderAll() {
  renderOverview();
  renderHabits();
  renderPriorities();
  renderSleep();
  renderJournal();
  renderFocusToday();
  renderStats();
}

function setupEvents() {
  $("#add-habit-button").addEventListener("click", () => {
    $("#add-habit-form").hidden = false;
    $("#add-habit-button").hidden = true;
    $("#habit-input").focus();
  });
  $("#cancel-habit-button").addEventListener("click", () => {
    $("#add-habit-form").reset();
    $("#add-habit-form").hidden = true;
    $("#add-habit-button").hidden = false;
  });
  $("#add-habit-form").addEventListener("submit", addHabit);

  $("#add-priority-button").addEventListener("click", () => {
    $("#priority-form").dataset.open = "true";
    $("#priority-form").hidden = false;
    $("#priority-input").focus();
  });
  $("#cancel-priority-button").addEventListener("click", () => {
    $("#priority-form").reset();
    $("#priority-form").dataset.open = "false";
    renderPriorities();
  });
  $("#priority-form").addEventListener("submit", addPriority);
  $("#sleep-form").addEventListener("submit", saveSleep);

  $("#daily-note").addEventListener("input", (event) => {
    const note = event.target.value;
    ensureDay().note = note;
    $("#note-character-count").textContent = `${note.length} / 1200`;
    $("#journal-save-status").textContent = "Сохранено";
    saveState();
  });

  $("#timer-start-button").addEventListener("click", toggleFocusTimer);
  $("#timer-reset-button").addEventListener("click", resetFocusTimer);
}

function updateConnectionStatus() {
  const status = $("#connection-status");
  const online = navigator.onLine;
  status.textContent = online ? "● Онлайн" : "● Офлайн";
  status.classList.toggle("offline", !online);
}

formatDate();
setupEvents();
renderAll();
updateTimerDisplay();
updateConnectionStatus();

window.addEventListener("online", updateConnectionStatus);
window.addEventListener("offline", updateConnectionStatus);

// Service Worker включает офлайн-доступ при публикации по HTTPS.
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((error) => {
      console.warn("Не удалось зарегистрировать Service Worker:", error);
    });
  });
}
