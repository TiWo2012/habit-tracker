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
const calendarModal = document.getElementById("calendarModal");
const closeCalendarModalBtn = document.getElementById("closeCalendarModal");
const calendarTitle = document.getElementById("calendarTitle");
const calendarPie = document.getElementById("calendarPie");
const calendarLegend = document.getElementById("calendarLegend");
const prevWeekBtn = document.getElementById("prevWeek");
const nextWeekBtn = document.getElementById("nextWeek");
const weekLabel = document.getElementById("weekLabel");
const toggleTodayOnlyBtn = document.getElementById("toggleTodayOnly");
const openHabitModal = document.getElementById("openHabitModal");
const closeHabitModal = document.getElementById("closeHabitModal");
const habitModal = document.getElementById("habitModal");
const calendarGrid = document.getElementById("calendarGrid");
const calendarLabel = document.getElementById("calendarLabel");
const prevMonthBtn = document.getElementById("prevMonth");
const nextMonthBtn = document.getElementById("nextMonth");
const logModal = document.getElementById("logModal");
const logForm = document.getElementById("logForm");
const logAmount = document.getElementById("logAmount");
const logTitle = document.getElementById("logTitle");
const closeLogModalBtn = document.getElementById("closeLogModal");
const clearLogBtn = document.getElementById("clearLog");

let habits = [];
let activeCategory = "All";
let searchQuery = "";
let activeTab = "tracker";
let weekOffset = 0;
let logTodayOnly = true;
let calendarOffset = 0;
let pendingLog = null;
let calendarSelection = null;
let habitIdSeed = Date.now();

const weekdayLabels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const colorPalette = {
  coral: "#ff6b4a",
  mint: "#49bfa6",
  sky: "#4f8df7",
  sun: "#f6b93b",
  plum: "#9a6cff",
  sand: "#c8a368",
};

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
  const colorChoice = String(formData.get("color") || "").trim();
  const color = colorChoice || pickUniqueColor();

  if (!name) {
    return;
  }

  const newHabit = {
    id: createHabitId(),
    name,
    category,
    unit,
    color,
    createdAt: Date.now(),
    logs: {},
  };

  habits.unshift(newHabit);
  activeCategory = "All";
  searchQuery = "";
  searchInput.value = "";
  habitForm.reset();
  closeModal();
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
    if (logTodayOnly && date !== todayKey) {
      return;
    }
    openLogModal(habitId, date);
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

prevWeekBtn.addEventListener("click", () => {
  weekOffset -= 1;
  render();
});

nextWeekBtn.addEventListener("click", () => {
  if (weekOffset < 0) {
    weekOffset += 1;
    render();
  }
});

toggleTodayOnlyBtn.addEventListener("click", () => {
  logTodayOnly = !logTodayOnly;
  toggleTodayOnlyBtn.textContent = logTodayOnly ? "Log today only: On" : "Log today only: Off";
  if (logTodayOnly) {
    weekOffset = 0;
  }
  render();
});

openHabitModal.addEventListener("click", () => {
  habitModal.classList.add("open");
  habitModal.setAttribute("aria-hidden", "false");
});

closeHabitModal.addEventListener("click", closeModal);

habitModal.addEventListener("click", (event) => {
  if (event.target === habitModal) {
    closeModal();
  }
});

closeLogModalBtn.addEventListener("click", closeLogModal);

logModal.addEventListener("click", (event) => {
  if (event.target === logModal) {
    closeLogModal();
  }
});

closeCalendarModalBtn.addEventListener("click", closeCalendarModal);

calendarModal.addEventListener("click", (event) => {
  if (event.target === calendarModal) {
    closeCalendarModal();
  }
});

logForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!pendingLog) return;
  const value = Number.parseFloat(logAmount.value);
  if (!Number.isFinite(value) || value <= 0) {
    await clearLog();
    return;
  }
  await applyLogValue(pendingLog.habitId, pendingLog.date, value);
  closeLogModal();
});

clearLogBtn.addEventListener("click", async () => {
  await clearLog();
});

prevMonthBtn.addEventListener("click", () => {
  calendarOffset -= 1;
  renderCalendar();
});

nextMonthBtn.addEventListener("click", () => {
  calendarOffset += 1;
  renderCalendar();
});

calendarGrid.addEventListener("click", (event) => {
  const cell = event.target.closest(".calendar-cell[data-date]");
  if (!cell) return;
  openCalendarModal(cell.dataset.date);
});

async function init() {
  await loadHabits();
  toggleTodayOnlyBtn.textContent = logTodayOnly ? "Log today only: On" : "Log today only: Off";
  if (logTodayOnly) {
    weekOffset = 0;
  }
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
    id: createHabitId(),
    name,
    category,
    unit,
    color,
    createdAt: Date.now(),
    logs: {},
  };
}

function createHabitId() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  habitIdSeed += 1;
  return `habit-${habitIdSeed}`;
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
  const days = getWeekDays(weekOffset);
  weekLabel.textContent = formatWeekLabel(days);
  nextWeekBtn.disabled = weekOffset === 0;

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
      const progress = Math.round((weekCount / 7) * 100);
      const unitLabel = habit.unit || "times";

      const dayButtons = days
        .map((day) => {
          const value = habit.logs[day.key];
          const isActive = value ? "active" : "";
          const isLocked = logTodayOnly && day.key !== todayKey;
          const isToday = day.key === todayKey ? "today" : "";
          const display = value === 1 ? "✓" : value ? formatNumber(value) : "";
          return `
            <button class="day ${isActive} ${isToday} ${isLocked ? "disabled" : ""}" data-habit-id="${habit.id}" data-date="${day.key}" ${isLocked ? "disabled" : ""}>
              <span>${day.short}</span>
              <span class="day-label">${day.dateLabel}</span>
              <span>${display}</span>
            </button>
          `;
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
  renderCalendar();
}

function getWeekTotal(habit, days) {
  return days.reduce((sum, day) => sum + (habit.logs[day.key] || 0), 0);
}

async function toggleLog(habitId, date) {
  // no-op: replaced by modal logging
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

function getWeekDays(offset) {
  const days = [];
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + offset * 7);
  const dayOfWeek = date.getDay();
  date.setDate(date.getDate() - dayOfWeek);

  for (let i = 0; i < 7; i += 1) {
    const key = toDateKey(date);
    days.push({
      key,
      short: weekdayLabels[date.getDay()],
      dateLabel: String(date.getDate()).padStart(2, "0"),
    });
    date.setDate(date.getDate() + 1);
  }
  return days;
}

function formatWeekLabel(days) {
  if (days.length === 0) return "Week";
  const start = days[0].key;
  const end = days[6].key;
  return `${start} → ${end}`;
}

function renderCalendar() {
  const date = new Date();
  date.setDate(1);
  date.setMonth(date.getMonth() + calendarOffset);
  const year = date.getFullYear();
  const month = date.getMonth();
  const startDay = date.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, month, 0).getDate();

  calendarLabel.textContent = date.toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });

  const cells = [];
  for (let i = 0; i < startDay; i += 1) {
    const day = daysInPrevMonth - startDay + i + 1;
    const current = new Date(year, month - 1, day);
    const key = toDateKey(current);
    const total = habits.reduce((sum, habit) => sum + (habit.logs[key] || 0), 0);
    const isActive = total > 0 ? "active" : "";
    cells.push(`
      <div class="calendar-cell muted ${isActive}" data-date="${key}">
        <span class="date">${day}</span>
        <span class="total">${formatNumber(total)}</span>
      </div>
    `);
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    const current = new Date(year, month, day);
    const key = toDateKey(current);
    const total = habits.reduce((sum, habit) => sum + (habit.logs[key] || 0), 0);
    const isActive = total > 0 ? "active" : "";
    cells.push(`
      <div class="calendar-cell ${isActive}" data-date="${key}">
        <span class="date">${day}</span>
        <span class="total">${formatNumber(total)}</span>
      </div>
    `);
  }

  const totalCells = 35;
  const remaining = totalCells - cells.length;
  for (let i = 1; i <= remaining; i += 1) {
    const current = new Date(year, month + 1, i);
    const key = toDateKey(current);
    const total = habits.reduce((sum, habit) => sum + (habit.logs[key] || 0), 0);
    const isActive = total > 0 ? "active" : "";
    cells.push(`
      <div class="calendar-cell muted ${isActive}" data-date="${key}">
        <span class="date">${i}</span>
        <span class="total">${formatNumber(total)}</span>
      </div>
    `);
  }

  calendarGrid.innerHTML = cells.join("");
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

function pickUniqueColor() {
  const keys = Object.keys(colorPalette);
  const counts = keys.reduce((acc, key) => {
    acc[key] = 0;
    return acc;
  }, {});
  habits.forEach((habit) => {
    if (counts[habit.color] !== undefined) {
      counts[habit.color] += 1;
    }
  });
  return keys.reduce((best, key) => {
    if (counts[key] < counts[best]) return key;
    return best;
  }, keys[0]);
}

function closeModal() {
  habitModal.classList.remove("open");
  habitModal.setAttribute("aria-hidden", "true");
}

function openCalendarModal(dateKey) {
  calendarSelection = dateKey;
  const date = new Date(dateKey);
  calendarTitle.textContent = date.toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
  renderCalendarModalCharts(date);
  calendarModal.classList.add("open");
  calendarModal.setAttribute("aria-hidden", "false");
}

function closeCalendarModal() {
  calendarSelection = null;
  calendarModal.classList.remove("open");
  calendarModal.setAttribute("aria-hidden", "true");
}

function renderCalendarModalCharts(date) {
  const dayKey = toDateKey(date);
  renderPieChart(calendarPie, calendarLegend, (habit) => habit.logs[dayKey] || 0);
}

function renderPieChart(chartEl, legendEl, valueFn) {
  const slices = habits
    .map((habit) => ({
      name: habit.name,
      value: valueFn(habit),
      color: colorPalette[habit.color] || "#ccc",
    }))
    .filter((item) => item.value > 0);

  const total = slices.reduce((sum, item) => sum + item.value, 0);
  if (total === 0) {
    chartEl.style.background = "rgba(29, 28, 26, 0.08)";
    legendEl.innerHTML = "<li>No data yet</li>";
    return;
  }

  let current = 0;
  const stops = slices.map((item) => {
    const start = (current / total) * 100;
    current += item.value;
    const end = (current / total) * 100;
    return `${item.color} ${start}% ${end}%`;
  });

  chartEl.style.background = `conic-gradient(${stops.join(", ")})`;
  legendEl.innerHTML = slices
    .map((item) => {
      const percent = Math.round((item.value / total) * 100);
      return `<li><span class="legend-dot" style="background:${item.color}"></span>${item.name} · ${formatNumber(
        item.value
      )} (${percent}%)</li>`;
    })
    .join("");
}

function openLogModal(habitId, date) {
  const habit = habits.find((item) => item.id === habitId);
  if (!habit) return;
  pendingLog = { habitId, date };
  const existing = habit.logs[date];
  logTitle.textContent = `Log ${habit.name} (${habit.unit || "times"})`;
  logAmount.value = existing ? String(existing) : "1";
  logModal.classList.add("open");
  logModal.setAttribute("aria-hidden", "false");
  logAmount.focus();
  logAmount.select();
}

async function clearLog() {
  if (!pendingLog) return;
  const habit = habits.find((item) => item.id === pendingLog.habitId);
  if (!habit) return;
  delete habit.logs[pendingLog.date];
  await saveHabits();
  render();
  closeLogModal();
}

async function applyLogValue(habitId, date, value) {
  const habit = habits.find((item) => item.id === habitId);
  if (!habit) return;
  habit.logs[date] = value;
  await saveHabits();
  render();
}

function closeLogModal() {
  pendingLog = null;
  logModal.classList.remove("open");
  logModal.setAttribute("aria-hidden", "true");
}
