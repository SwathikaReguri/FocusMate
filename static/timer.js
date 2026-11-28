
const DAILY_GOAL = 4;
const WEEKLY_GOAL = 20;

let focusMinutes = 25;
let breakMinutes = 5;
let currentMode = "focus";
let timeLeft = 25 * 60;
let timerInterval = null;
let isRunning = false;

const SETTINGS_KEY = "focusmate-timer-settings";
const HISTORY_KEY = "focusmate-session-history";

function getDateKey(offset = 0) {
    const date = new Date();
    date.setDate(date.getDate() + offset);

    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");

    return `${y}-${m}-${d}`;
}

function loadSettings() {
    try {
        return JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {};
    } catch {
        return {};
    }
}

const savedSettings = loadSettings();

focusMinutes = Math.min(120, Math.max(1, Number(savedSettings.focus) || 25));
breakMinutes = Math.min(30, Math.max(1, Number(savedSettings.breakTime) || 5));

function loadHistory() {
    try {
        const history = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
        return Array.isArray(history) ? history : [];
    } catch {
        return [];
    }
}

let sessionHistory = loadHistory();

function saveHistory() {
    sessionHistory = sessionHistory.slice(-500);

    localStorage.setItem(
        HISTORY_KEY,
        JSON.stringify(sessionHistory)
    );
}

function recordFocusSession() {
    sessionHistory.push({
        date: getDateKey(),
        time: new Date().toISOString(),
        duration: focusMinutes
    });

    saveHistory();
    updateAllProgress();
}


// Calculate streaks
function calculateStreaks() {
    const dates = [...new Set(
        sessionHistory.map(s => s.date)
    )].sort();

    if (dates.length === 0) {
        return { current: 0, best: 0 };
    }

    let best = 1;
    let running = 1;

    for (let i = 1; i < dates.length; i++) {
        const previous = new Date(dates[i - 1] + "T00:00:00");
        const current = new Date(dates[i] + "T00:00:00");

        const difference =
            (current - previous) / 86400000;

        if (difference === 1) {
            running++;
        } else {
            running = 1;
        }

        best = Math.max(best, running);
    }

    const latest = dates[dates.length - 1];

    const yesterday = getDateKey(-1);
    const today = getDateKey();

    let current = 0;

    if (latest === today || latest === yesterday) {
        current = 1;

        for (let i = dates.length - 1; i > 0; i--) {
            const previous = new Date(dates[i - 1] + "T00:00:00");
            const next = new Date(dates[i] + "T00:00:00");

            if ((next - previous) / 86400000 === 1) {
                current++;
            } else {
                break;
            }
        }
    }

    return { current, best };
}


// Update progress
function updateProgress() {
    const todayCount = sessionHistory.filter(
        s => s.date === getDateKey()
    ).length;

    const monday = new Date();
    const day = monday.getDay();

    monday.setDate(monday.getDate() - (day === 0 ? 6 : day - 1));
    monday.setHours(0, 0, 0, 0);

    const weeklyCount = sessionHistory.filter(s => {
        const d = new Date(s.date + "T00:00:00");
        return d >= monday && d <= new Date();
    }).length;

    const streaks = calculateStreaks();

    document.getElementById("sessionCount").textContent =
        todayCount;

    document.getElementById("currentStreak").textContent =
        streaks.current;

    document.getElementById("bestStreak").textContent =
        streaks.best;

    const dailyProgress = Math.min(
        100,
        todayCount / DAILY_GOAL * 100
    );

    document.getElementById("goalText").textContent =
        `${todayCount} / ${DAILY_GOAL} sessions`;

    document.getElementById("goalBar").style.width =
        dailyProgress + "%";

    document.getElementById("goalProgress").setAttribute(
        "aria-valuenow",
        Math.round(dailyProgress)
    );

    const weeklyProgress = Math.min(
        100,
        weeklyCount / WEEKLY_GOAL * 100
    );

    document.getElementById("weeklyGoalText").textContent =
        `${weeklyCount} / ${WEEKLY_GOAL} sessions`;

    document.getElementById("weeklyGoalBar").style.width =
        weeklyProgress + "%";
}


// Weekly calendar
function renderCalendar() {
    const calendar = document.getElementById("weeklyCalendar");

    calendar.innerHTML = "";

    const today = new Date();
    const day = today.getDay();

    const mondayOffset = day === 0 ? -6 : 1 - day;

    const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

    days.forEach((name, index) => {
        const date = new Date();
        date.setDate(date.getDate() + mondayOffset + index);

        const key = getDateKey(mondayOffset + index);

        const count = sessionHistory.filter(
            s => s.date === key
        ).length;

        const item = document.createElement("div");

        item.className = "calendar-day";

        if (count > 0) item.classList.add("calendar-active");

        if (key === getDateKey()) {
            item.classList.add("calendar-today");
        }

        item.innerHTML = `
            <span>${name}</span>
            <strong>${count > 0 ? "✓" : "–"}</strong>
        `;

        calendar.appendChild(item);
    });
}


// Recent session history
function renderHistory() {
    const list = document.getElementById("sessionHistory");

    list.innerHTML = "";

    const recent = sessionHistory.slice().reverse().slice(0, 6);

    if (recent.length === 0) {
        const empty = document.createElement("li");
        empty.textContent = "No sessions completed yet.";
        list.appendChild(empty);
        return;
    }

    recent.forEach(session => {
        const item = document.createElement("li");

        const formattedDate = new Date(
            session.time
        ).toLocaleString("en-IN");

        item.textContent =
            `${formattedDate} - ${session.duration} minute focus session`;

        list.appendChild(item);
    });
}


function updateAllProgress() {
    updateProgress();
    renderCalendar();
    renderHistory();
}


// Timer display
function updateDisplay() {
    const minutes = Math.floor(timeLeft / 60);
    const seconds = timeLeft % 60;

    document.getElementById("timer").textContent =
        String(minutes).padStart(2, "0") + ":" +
        String(seconds).padStart(2, "0");

    document.getElementById("modeLabel").textContent =
        currentMode === "focus" ? "Focus Session" : "Break Time";

    document.getElementById("focusModeButton").classList.toggle(
        "active", currentMode === "focus"
    );

    document.getElementById("breakModeButton").classList.toggle(
        "active", currentMode === "break"
    );
}


// Apply custom settings
function applyTimerSettings() {
    const focus = Number(
        document.getElementById("focusDurationInput").value
    );

    const breakTime = Number(
        document.getElementById("breakDurationInput").value
    );

    if (
        !Number.isInteger(focus) || focus < 1 || focus > 120 ||
        !Number.isInteger(breakTime) ||
        breakTime < 1 || breakTime > 30
    ) {
        alert("Focus: 1-120 minutes. Break: 1-30 minutes.");
        return;
    }

    focusMinutes = focus;
    breakMinutes = breakTime;

    localStorage.setItem(
        SETTINGS_KEY,
        JSON.stringify({
            focus: focusMinutes,
            breakTime: breakMinutes,
            autoBreak: document.getElementById("autoBreak").checked
        })
    );

    clearInterval(timerInterval);
    timerInterval = null;
    isRunning = false;

    timeLeft = currentMode === "focus"
        ? focusMinutes * 60
        : breakMinutes * 60;

    document.getElementById("timerStatus").textContent =
        "Settings saved successfully!";

    updateDisplay();
}


// Change timer mode
function setMode(mode) {
    if (mode !== "focus" && mode !== "break") return;

    clearInterval(timerInterval);
    timerInterval = null;
    isRunning = false;

    currentMode = mode;

    timeLeft = mode === "focus"
        ? focusMinutes * 60
        : breakMinutes * 60;

    document.getElementById("timerStatus").textContent =
        "Ready when you are!";

    updateDisplay();
}


// Start timer
function startTimer() {
    if (isRunning || timeLeft <= 0) return;

    isRunning = true;

    document.getElementById("timerStatus").textContent =
        currentMode === "focus" ? "Stay focused!" : "Enjoy your break!";

    timerInterval = setInterval(() => {
        timeLeft--;

        updateDisplay();

        if (timeLeft <= 0) {
            clearInterval(timerInterval);
            timerInterval = null;
            isRunning = false;

            if (currentMode === "focus") {
                recordFocusSession();

                const autoBreak =
                    document.getElementById("autoBreak").checked;

                if (autoBreak) {
                    setMode("break");

                    document.getElementById("timerStatus").textContent =
                        "Focus completed! Your break is ready. Press Start when ready.";
                } else {
                    document.getElementById("timerStatus").textContent =
                        "Focus session completed!";
                }

                alert("Great work! Your focus session is complete.");
            } else {
                document.getElementById("timerStatus").textContent =
                    "Break completed!";

                if (document.getElementById("autoBreak").checked) {
                    setMode("focus");

                    document.getElementById("timerStatus").textContent =
                        "Break completed! Ready for another focus session.";
                }

                alert("Your break is complete!");
            }
        }
    }, 1000);
}


// Pause timer
function pauseTimer() {
    clearInterval(timerInterval);
    timerInterval = null;
    isRunning = false;

    document.getElementById("timerStatus").textContent =
        "Timer paused.";
}


// Reset timer
function resetTimer() {
    clearInterval(timerInterval);
    timerInterval = null;
    isRunning = false;

    timeLeft = currentMode === "focus"
        ? focusMinutes * 60
        : breakMinutes * 60;

    document.getElementById("timerStatus").textContent =
        "Timer reset.";

    updateDisplay();
}


// Date display
function displayToday() {
    document.getElementById("todayLabel").textContent =
        new Date().toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric"
        });
}


// Initialize
document.getElementById("focusDurationInput").value =
    focusMinutes;

document.getElementById("breakDurationInput").value =
    breakMinutes;

document.getElementById("autoBreak").checked =
    savedSettings.autoBreak !== false;

document.getElementById("autoBreak").addEventListener(
    "change",
    function () {
        localStorage.setItem(
            SETTINGS_KEY,
            JSON.stringify({
                focus: focusMinutes,
                breakTime: breakMinutes,
                autoBreak: this.checked
            })
        );
    }
);

updateDisplay();
updateAllProgress();
displayToday();
