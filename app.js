// Данные хранятся локально в браузере. История выполнения ведётся по датам.
const STORAGE_KEY = "simple-habit-tracker-v1";

const starterHabits = [
  { id: 1, name: "Выпить стакан воды", completions: [] },
  { id: 2, name: "Сделать зарядку", completions: [] },
  { id: 3, name: "Прочитать 10 страниц", completions: [] }
];

const $ = (selector) => document.querySelector(selector);

const dateElement = $("#current-date");
const habitList = $("#habit-list");
const emptyState = $("#empty-state");
const addButton = $("#add-habit-button");
const addForm = $("#add-habit-form");
const habitInput = $("#habit-input");
const cancelButton = $("#cancel-add-button");

const completedCount = $("#completed-count");
const totalCount = $("#total-count");
const progressPercent = $("#progress-percent");
const progressFill = $("#progress-fill");
const progressTrack = $("#progress-track");
const progressCaption = $("#progress-caption");

const weekCompleted = $("#week-completed");
const weekRate = $("#week-rate");
const weeklyChart = $("#weekly-chart");
const habitStatsList = $("#habit-stats-list");

// Формируем локальную дату как YYYY-MM-DD, не используя UTC.
function dateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// Миграция поддерживает и формат предыдущей версии (completed: true/false).
function normalizeHabits(items) {
  return items
    .filter((item) => item && typeof item.name === "string")
    .map((item, index) => {
      let completions = Array.isArray(item.completions) ? item.completions : [];

      // Переносим старую отметку выполнения на текущую дату.
      if (typeof item.completed === "boolean" && item.completed && completions.length === 0) {
        completions = [dateKey()];
      }

      return {
        id: item.id ?? Date.now() + index,
        name: item.name,
        completions: [...new Set(completions.filter((day) => typeof day === "string"))]
      };
    });
}

function loadHabits() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === null) return starterHabits;
    const parsed = JSON.parse(saved);
    return Array.isArray(parsed) ? normalizeHabits(parsed) : starterHabits;
  } catch (error) {
    console.warn("Не удалось прочитать привычки:", error);
    return starterHabits;
  }
}

let habits = loadHabits();

function saveHabits() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(habits));
  } catch (error) {
    console.warn("Не удалось сохранить привычки:", error);
  }
}

function renderDate() {
  dateElement.textContent = new Intl.DateTimeFormat("ru-RU", {
    weekday: "long", day: "numeric", month: "long", year: "numeric"
  }).format(new Date());
}

function isCompletedToday(habit) {
  return habit.completions.includes(dateKey());
}

function renderProgress() {
  const total = habits.length;
  const completed = habits.filter(isCompletedToday).length;
  const percent = total === 0 ? 0 : Math.round((completed / total) * 100);

  completedCount.textContent = completed;
  totalCount.textContent = total;
  progressPercent.textContent = `${percent}%`;
  progressFill.style.width = `${percent}%`;
  progressTrack.setAttribute("aria-valuenow", String(percent));

  if (total === 0) {
    progressCaption.textContent = "Добавьте привычку, чтобы начать отслеживать прогресс.";
  } else if (percent === 100) {
    progressCaption.textContent = "Отличная работа! Все привычки выполнены.";
  } else if (completed === 0) {
    progressCaption.textContent = "Маленькие шаги складываются в большие результаты.";
  } else {
    progressCaption.textContent = "Хорошее начало — продолжайте в том же духе!";
  }
}

function createHabitElement(habit) {
  const completed = isCompletedToday(habit);
  const item = document.createElement("li");
  item.className = `habit-item${completed ? " is-completed" : ""}`;

  const checkButton = document.createElement("button");
  checkButton.className = "habit-check";
  checkButton.type = "button";
  checkButton.textContent = completed ? "✓" : "";
  checkButton.setAttribute("aria-label", completed
    ? `Отметить «${habit.name}» невыполненной`
    : `Отметить «${habit.name}» выполненной`);
  checkButton.setAttribute("aria-pressed", String(completed));
  checkButton.addEventListener("click", () => toggleHabit(habit.id));

  const name = document.createElement("span");
  name.className = "habit-name";
  name.textContent = habit.name;

  const deleteButton = document.createElement("button");
  deleteButton.className = "delete-button";
  deleteButton.type = "button";
  deleteButton.textContent = "×";
  deleteButton.setAttribute("aria-label", `Удалить привычку «${habit.name}»`);
  deleteButton.addEventListener("click", () => deleteHabit(habit.id));

  item.append(checkButton, name, deleteButton);
  return item;
}

function renderHabits() {
  habitList.replaceChildren();
  habits.forEach((habit) => habitList.appendChild(createHabitElement(habit)));
  emptyState.hidden = habits.length > 0;
}

// Возвращает последние семь календарных дней, включая сегодня.
function getLastSevenDays() {
  const days = [];

  for (let offset = 6; offset >= 0; offset--) {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - offset);

    days.push({
      key: dateKey(date),
      label: new Intl.DateTimeFormat("ru-RU", { weekday: "short" })
        .format(date)
        .replace(".", ""),
      isToday: offset === 0
    });
  }

  return days;
}

function getDailyCounts(days) {
  return days.map((day) => ({
    ...day,
    count: habits.reduce(
      (sum, habit) => sum + (habit.completions.includes(day.key) ? 1 : 0),
      0
    )
  }));
}

function renderWeeklyChart(dailyCounts) {
  weeklyChart.replaceChildren();

  const maxCount = Math.max(1, ...dailyCounts.map((day) => day.count));

  dailyCounts.forEach((day) => {
    const column = document.createElement("div");
    column.className = "chart-day";

    const barArea = document.createElement("div");
    barArea.className = "chart-bar-area";

    const bar = document.createElement("div");
    bar.className = `chart-bar${day.isToday ? " today" : ""}`;
    const height = day.count === 0 ? 2 : Math.max(5, (day.count / maxCount) * 100);
    bar.style.height = `${height}%`;
    bar.title = `${day.label}: ${day.count} выполнено`;

    const value = document.createElement("span");
    value.className = "chart-bar-value";
    value.textContent = day.count;
    bar.appendChild(value);

    const label = document.createElement("span");
    label.className = `chart-day-label${day.isToday ? " today" : ""}`;
    label.textContent = day.label;

    barArea.appendChild(bar);
    column.append(barArea, label);
    weeklyChart.appendChild(column);
  });
}

function renderHabitStats(days) {
  habitStatsList.replaceChildren();

  if (habits.length === 0) {
    const empty = document.createElement("p");
    empty.className = "stats-empty";
    empty.textContent = "Добавьте привычки — здесь появится статистика.";
    habitStatsList.appendChild(empty);
    return;
  }

  habits.forEach((habit) => {
    const count = days.reduce(
      (sum, day) => sum + (habit.completions.includes(day.key) ? 1 : 0),
      0
    );

    const row = document.createElement("div");
    row.className = "habit-stat-row";

    const name = document.createElement("span");
    name.className = "habit-stat-name";
    name.textContent = habit.name;

    const value = document.createElement("span");
    value.className = "habit-stat-count";
    value.textContent = `${count} из 7`;

    const track = document.createElement("div");
    track.className = "habit-stat-track";
    track.setAttribute("role", "progressbar");
    track.setAttribute("aria-label", `${habit.name}: ${count} выполнений за неделю`);
    track.setAttribute("aria-valuemin", "0");
    track.setAttribute("aria-valuemax", "7");
    track.setAttribute("aria-valuenow", String(count));

    const fill = document.createElement("div");
    fill.className = "habit-stat-fill";
    fill.style.width = `${(count / 7) * 100}%`;

    track.appendChild(fill);
    row.append(name, value, track);
    habitStatsList.appendChild(row);
  });
}

function renderStats() {
  const days = getLastSevenDays();
  const dailyCounts = getDailyCounts(days);
  const completedThisWeek = dailyCounts.reduce((sum, day) => sum + day.count, 0);

  // Считаем средний процент выполнения за неделю с учётом числа привычек.
  const possibleCompletions = habits.length * 7;
  const averageRate = possibleCompletions === 0
    ? 0
    : Math.round((completedThisWeek / possibleCompletions) * 100);

  weekCompleted.textContent = completedThisWeek;
  weekRate.textContent = `${averageRate}%`;

  renderWeeklyChart(dailyCounts);
  renderHabitStats(days);
}

function render() {
  renderHabits();
  renderProgress();
  renderStats();
}

function toggleHabit(id) {
  const today = dateKey();

  habits = habits.map((habit) => {
    if (habit.id !== id) return habit;

    const alreadyCompleted = habit.completions.includes(today);
    const completions = alreadyCompleted
      ? habit.completions.filter((day) => day !== today)
      : [...habit.completions, today];

    return { ...habit, completions };
  });

  saveHabits();
  render();
}

function deleteHabit(id) {
  habits = habits.filter((habit) => habit.id !== id);
  saveHabits();
  render();
}

function openAddForm() {
  addForm.hidden = false;
  addButton.hidden = true;
  habitInput.focus();
}

function closeAddForm() {
  addForm.reset();
  addForm.hidden = true;
  addButton.hidden = false;
}

function handleAddHabit(event) {
  event.preventDefault();
  const name = habitInput.value.trim();
  if (!name) return;

  habits.push({
    id: Date.now(),
    name,
    completions: []
  });

  saveHabits();
  render();
  closeAddForm();
}

addButton.addEventListener("click", openAddForm);
cancelButton.addEventListener("click", closeAddForm);
addForm.addEventListener("submit", handleAddHabit);

// Первый запуск.
renderDate();
render();


// Регистрация Service Worker: после первого посещения приложение
// сможет открываться без подключения к интернету.
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((error) => {
      console.warn("Не удалось зарегистрировать Service Worker:", error);
    });
  });
}

// Показываем состояние сети. Само приложение и данные доступны офлайн
// после того, как файлы приложения были загружены хотя бы один раз.
function updateConnectionStatus() {
  const status = document.querySelector("#connection-status");
  if (!status) return;

  const online = navigator.onLine;
  status.textContent = online ? "● Онлайн" : "● Офлайн";
  status.classList.toggle("offline", !online);
}

window.addEventListener("online", updateConnectionStatus);
window.addEventListener("offline", updateConnectionStatus);
updateConnectionStatus();
