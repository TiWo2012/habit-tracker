const API_URL = "/api/habits";

const habitForm = document.getElementById("habitForm");
const habitList = document.getElementById("habitList");
const categoryChips = document.getElementById("categoryChips");
const searchInput = document.getElementById("searchInput");
const todayLabel = document.getElementById("todayLabel");
const statActive = document.getElementById("statActive");
const statToday = document.getElementById("statToday");
const statStreak = document.getElementById("statStreak");
const tabs = document.querySelectorAll(".tab");
const trackerPanel = document.getElementById("trackerPanel");
const insightsPanel = document.getElementById("insightsPanel");
const dailyTotals = document.getElementById("dailyTotals");
const habitTotals = document.getElementById("habitTotals");

let habits = [];
let activeCategory = "All";
let searchQuery = "";
let activeTab = "tracker";

const weekdayLabels = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

const now = new Date();
const todayKey = toDateKey(now);

todayLabel.textContent = now.toLocaleDateString(undefined, {
  weekday: "long",
  month: "long",
  day: "numeric",
});

init();

habitForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const formData = new FormData(habitForm);
  const name = String(formData.get("name") || "").trim();
  const category = String(formData.get("category") || "General").trim() || "General";
  const unit = String(formData.get("unit") || "times").trim() || "times";
  const color = String(formData.get("color") || "coral");

  if (!name) {
    return;
  }

  const newHabit = {
    id: crypto.randomUUID(),
    name,
    category,
    unit,
    color,
    createdAt: Date.now(),
    logs: {},
  };

  habits.unshift(newHabit);
  habitForm.reset();
  await saveHabits();
  render();
});

searchInput.addEventListener("input", (event) => {
  searchQuery = event.target.value.trim().toLowerCase();
  renderHabits();
});

categoryChips.addEventListener("click", (event) => {
  const chip = event.target.closest("button[data-category]");
  if (!chip) return;
  activeCategory = chip.dataset.category;
  renderCategories();
  renderHabits();
});

habitList.addEventListener("click", async (event) => {
  const dayButton = event.target.closest("button[data-habit-id][data-date]");
  if (dayButton) {
    const habitId = dayButton.dataset.habitId;
    const date = dayButton.dataset.date;
    await toggleLog(habitId, date);
    return;
  }

  const deleteButton = event.target.closest("button[data-delete-id]");
  if (deleteButton) {
    const habitId = deleteButton.dataset.deleteId;
    habits = habits.filter((habit) => habit.id !== habitId);
    await saveHabits();
    render();
  }
});

tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    activeTab = tab.dataset.tab;
    renderTabs();
  });
});

async function init() {
  await loadHabits();
  render();
}

async function loadHabits() {
  try {
    const response = await fetch(API_URL);
    if (!response.ok) throw new Error("Failed to load habits");
    const data = await response.json();
    habits = data.map((habit) => normalizeHabit(habit));
    if (habits.length === 0) {
      habits = [
        sampleHabit("Morning stretch", "Wellness", "minutes", "mint"),
        sampleHabit("Read 10 pages", "Learning", "pages", "plum"),
        sampleHabit("Walk outside", "Movement", "minutes", "sun"),
      ];
      await saveHabits();
    }
  } catch (error) {
    console.error(error);
    habits = [
      sampleHabit("Morning stretch", "Wellness", "minutes", "mint"),
      sampleHabit("Read 10 pages", "Learning", "pages", "plum"),
      sampleHabit("Walk outside", "Movement", "minutes", "sun"),
    ];
  }
}

function normalizeHabit(habit) {
  const normalized = {
    ...habit,
    unit: habit.unit || "times",
    logs: habit.logs || {},
  };
  Object.keys(normalized.logs).forEach((key) => {
    const value = normalized.logs[key];
    if (value === true) {
      normalized.logs[key] = 1;
    }
  });
  return normalized;
}

async function saveHabits() {
  try {
    await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(habits),
    });
  } catch (error) {
    console.error("Failed to save habits", error);
  }
}

function sampleHabit(name, category, unit, color) {
  return {
    id: crypto.randomUUID(),
    name,
    category,
    unit,
    color,
    createdAt: Date.now(),
    logs: {},
  };
}

function render() {
  renderTabs();
  renderCategories();
  renderHabits();
  renderStats();
  renderInsights();
}

function renderTabs() {
  tabs.forEach((tab) => {
    tab.classList.toggle("active", tab.dataset.tab === activeTab);
  });
  trackerPanel.classList.toggle("active", activeTab === "tracker");
  insightsPanel.classList.toggle("active", activeTab === "insights");
}

function renderCategories() {
  const categories = ["All", ...new Set(habits.map((habit) => habit.category))];
  categoryChips.innerHTML = categories
    .map((category) => {
      const isActive = category === activeCategory ? "active" : "";
      return `<button class="chip ${isActive}" data-category="${category}">${category}</button>`;
    })
    .join("");
}

function renderHabits() {
  const days = getLastSevenDays();

  const filtered = habits.filter((habit) => {
    const matchesCategory = activeCategory === "All" || habit.category === activeCategory;
    const matchesSearch = habit.name.toLowerCase().includes(searchQuery);
    return matchesCategory && matchesSearch;
  });

  if (filtered.length === 0) {
    habitList.innerHTML = `<p class="empty">No habits match this filter yet.</p>`;
    return;
  }

  habitList.innerHTML = filtered
    .map((habit) => {
      const streak = calculateStreak(habit);
      const weekCount = days.filter((day) => habit.logs[day.key]).length;
      const weekTotal = days.reduce((sum, day) => sum + (habit.logs[day.key] || 0), 0);
      const progress = Math.round((weekCount / 7) * 100);
      const unitLabel = habit.unit || "times";

      const dayButtons = days
        .map((day) => {
          const value = habit.logs[day.key];
          const isActive = value ? "active" : "";
          const display = value === 1 ? "✓" : value ? formatNumber(value) : day.label;
          return `<button class="day ${isActive}" data-habit-id="${habit.id}" data-date="${day.key}">${display}</button>`;
        })
        .join("");

      return `
        <article class="habit-card" data-color="${habit.color}">
          <div class="habit-header">
            <div>
              <p class="habit-title">${habit.name}</p>
              <div class="habit-meta">
                <span class="tag">${habit.category}</span>
                <span class="tag">${unitLabel}</span>
                <span class="streak">${streak} day streak</span>
              </div>
            </div>
            <div class="card-actions">
              <button class="delete" data-delete-id="${habit.id}">Remove</button>
            </div>
          </div>
          <div class="day-grid">${dayButtons}</div>
          <div class="progress">
            <div class="progress-bar">
              <div class="progress-fill" style="width:${progress}%"></div>
            </div>
            <span>${weekCount}/7 days · ${formatNumber(weekTotal)} ${unitLabel}</span>
          </div>
        </article>
      `;
    })
    .join("");
}

function renderStats() {
  statActive.textContent = habits.length;
  const completedToday = habits.filter((habit) => habit.logs[todayKey]).length;
  statToday.textContent = completedToday;
  const bestStreak = habits.reduce((max, habit) => Math.max(max, calculateStreak(habit)), 0);
  statStreak.textContent = bestStreak;
}

function renderInsights() {
  const days = getLastSevenDays();
  const totals = days.map((day) => {
    return habits.reduce((sum, habit) => sum + (habit.logs[day.key] || 0), 0);
  });
  const maxTotal = Math.max(1, ...totals);

  dailyTotals.innerHTML = days
    .map((day, index) => {
      const height = Math.round((totals[index] / maxTotal) * 100);
      return `
        <div class="spark">
          <div class="spark-fill" style="height:${height}%">${formatNumber(totals[index])}</div>
          <span class="spark-label">${day.label}</span>
        </div>
      `;
    })
    .join("");

  const maxHabitTotal = Math.max(1, ...habits.map((habit) => getWeekTotal(habit)));
  habitTotals.innerHTML = habits
    .map((habit) => {
      const total = getWeekTotal(habit);
      const width = Math.round((total / maxHabitTotal) * 100);
      return `
        <div class="bar-row">
          <div class="bar-meta">
            <span>${habit.name}</span>
            <span>${formatNumber(total)} ${habit.unit || "times"}</span>
          </div>
          <div class="bar-track">
            <div class="bar-fill" style="width:${width}%"></div>
          </div>
        </div>
      `;
    })
    .join("");
}

function getWeekTotal(habit) {
  return getLastSevenDays().reduce((sum, day) => sum + (habit.logs[day.key] || 0), 0);
}

async function toggleLog(habitId, date) {
  const habit = habits.find((item) => item.id === habitId);
  if (!habit) return;
  const existing = habit.logs[date];
  const promptLabel = existing
    ? `Update amount for ${habit.name} (${habit.unit || "times"})`
    : `Log amount for ${habit.name} (${habit.unit || "times"})`;
  const input = window.prompt(promptLabel, existing ? String(existing) : "1");
  if (input === null) {
    return;
  }
  const value = Number.parseFloat(input);
  if (!Number.isFinite(value) || value <= 0) {
    delete habit.logs[date];
  } else {
    habit.logs[date] = value;
  }
  await saveHabits();
  render();
}

function calculateStreak(habit) {
  let streak = 0;
  const date = new Date();
  while (true) {
    const key = toDateKey(date);
    if (habit.logs[key]) {
      streak += 1;
      date.setDate(date.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

function getLastSevenDays() {
  const days = [];
  const date = new Date();
  date.setDate(date.getDate() - 6);
  for (let i = 0; i < 7; i += 1) {
    days.push({
      key: toDateKey(date),
      label: weekdayLabels[date.getDay()],
    });
    date.setDate(date.getDate() + 1);
  }
  return days;
}

function toDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatNumber(value) {
  if (!Number.isFinite(value)) return "0";
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}
