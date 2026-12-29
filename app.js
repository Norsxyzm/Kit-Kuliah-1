const STORAGE_KEY = "kit-kuliah-v1";
const THEME_KEY = "kit-kuliah-theme";
const NOTIF_KEY = "kit-kuliah-notif-enabled";

let state = { tasks: [], snippets: [], schedule: [], calendarEvents: {} };
let taskFilter = "all";
let taskSearch = "";
let snippetSearch = "";

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      state.tasks = Array.isArray(parsed.tasks) ? parsed.tasks : [];
      state.snippets = Array.isArray(parsed.snippets) ? parsed.snippets : [];
      state.schedule = Array.isArray(parsed.schedule) ? parsed.schedule : [];
      state.calendarEvents = (parsed.calendarEvents && typeof parsed.calendarEvents === "object") ? parsed.calendarEvents
  : {};
    }
  } catch (e) {
    console.warn("Gagal load data, mulai fresh.", e);
    state = { tasks: [], snippets: [] };
  }
}

function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function showToast(msg) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.remove("show"), 1800);
}

// ============================================================
// DEADLINE + JAM
// - task.deadline     : "YYYY-MM-DD" (opsional)
// - task.deadlineTime : "HH:MM" (opsional, default "23:59")
// ============================================================
function getDeadlineDate(task) {
  if (!task.deadline) return null;
  const time = task.deadlineTime || "23:59";
  return new Date(task.deadline + "T" + time + ":00");
}

function isOverdue(task) {
  if (task.status === "selesai") return false;
  const d = getDeadlineDate(task);
  if (!d) return false;
  return d.getTime() < Date.now();
}

function daysUntil(task) {
  const d = getDeadlineDate(task);
  if (!d) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(d);
  target.setHours(0, 0, 0, 0);
  return Math.round((target - today) / (1000 * 60 * 60 * 24));
}

function formatDeadline(task) {
  const d = getDeadlineDate(task);
  if (!d) return "";
  const dateStr = d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
  const timeStr = d.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit"
  });
  return dateStr + " • " + timeStr;
}

// ============================================================
// THEME
// ============================================================
function initTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  const theme = saved || "light";
  document.documentElement.setAttribute("data-theme", theme);
  updateThemeBtn(theme);

  const btn = document.getElementById("theme-btn");
  if (btn) {
    btn.addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme") || "light";
      const next = current === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      localStorage.setItem(THEME_KEY, next);
      updateThemeBtn(next);
    });
  }
}

function updateThemeBtn(theme) {
  const btn = document.getElementById("theme-btn");
  if (btn) btn.textContent = theme === "dark" ? "☀️" : "🌙";
}

// ============================================================
// EXPORT / IMPORT
// ============================================================
function initExportImport() {
  const exportBtn = document.getElementById("export-btn");
  if (exportBtn) {
    exportBtn.addEventListener("click", () => {
      const data = JSON.stringify(state, null, 2);
      const blob = new Blob([data], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const date = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `kit-kuliah-backup-${date}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("Data diexport");
    });
  }

  const fileInput = document.getElementById("import-file");
  const importBtn = document.getElementById("import-btn");
  if (importBtn && fileInput) {
    importBtn.addEventListener("click", () => fileInput.click());

    fileInput.addEventListener("change", () => {
      const file = fileInput.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          if (!parsed || !Array.isArray(parsed.tasks) || !Array.isArray(parsed.snippets)) {
            throw new Error("Format tidak valid");
          }
          state.tasks = parsed.tasks;
          state.snippets = parsed.snippets;
          saveData();
          renderTasks();
          renderSnippets();
          renderDashboard();
          showToast("Data diimport");
        } catch (e) {
          alert("Gagal import: file JSON tidak valid.");
        }
        fileInput.value = "";
      };
      reader.readAsText(file);
    });
  }
}

// ============================================================
// TABS
// ============================================================
function initTabs() {
  const tabs = document.querySelectorAll(".tab");
  const panels = document.querySelectorAll(".tab-panel");
  tabs.forEach(tab => {
    tab.addEventListener("click", () => {
      const target = tab.dataset.tab;
      tabs.forEach(t => t.classList.toggle("active", t === tab));
      panels.forEach(p => p.classList.toggle("active", p.id === `tab-${target}`));
      if (target === "dashboard") renderDashboard();
    });
  });
}

// ============================================================
// TUGAS
// ============================================================
function renderTasks() {
  const list = document.getElementById("task-list");
  if (!list) return;
  const q = taskSearch.trim().toLowerCase();

  let items = state.tasks.slice();

  if (q) {
    items = items.filter(t =>
      (t.judul || "").toLowerCase().includes(q) ||
      (t.matkul || "").toLowerCase().includes(q)
    );
  }

  if (taskFilter === "belum") items = items.filter(t => t.status !== "selesai");
  if (taskFilter === "selesai") items = items.filter(t => t.status === "selesai");
  if (taskFilter === "terlambat") items = items.filter(isOverdue);

  list.innerHTML = "";

  if (items.length === 0) {
    const li = document.createElement("li");
    li.className = "empty";
    li.innerHTML = `
      <svg viewBox="0 0 64 64" width="48" height="48" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <rect x="10" y="14" width="44" height="36" rx="6"/>
        <path d="M22 26h20M22 34h14"/>
        <path d="M46 10v8M42 14h8"/>
      </svg>
      <p>${q ? "Gak ada tugas yang cocok." : "Belum ada tugas di filter ini."}</p>
    `;
    list.appendChild(li);
    return;
  }

  items
    .slice()
    .sort((a, b) => {
      const da = getDeadlineDate(a);
      const db = getDeadlineDate(b);
      if (da && db) return da - db;
      if (da) return -1;
      if (db) return 1;
      return 0;
    })
    .forEach(task => {
      const li = document.createElement("li");
      li.className = "task-item";
      if (task.status === "selesai") li.classList.add("done");
      if (isOverdue(task)) li.classList.add("overdue");

      const main = document.createElement("div");
      main.className = "task-main";

      const title = document.createElement("div");
      title.className = "task-title";
      title.textContent = task.judul;

      const meta = document.createElement("div");
      meta.className = "task-meta";
      const parts = [];
      if (task.matkul) parts.push(task.matkul);
      if (task.deadline) {
        let s = formatDeadline(task);
        if (isOverdue(task)) s += " • terlambat";
        parts.push(s);
      }
      parts.push(task.status === "selesai" ? "selesai" : "belum");
      meta.textContent = parts.join(" • ");

      if (isOverdue(task)) {
        const tag = document.createElement("span");
        tag.className = "overdue-tag";
        tag.textContent = " ⚠";
        meta.appendChild(tag);
      }

      // Badge pengingat: Hari ini / Besok / H-x / Lewat xh
      const d = daysUntil(task);
      if (task.status !== "selesai" && d !== null) {
        if (d === 0) {
          const b = document.createElement("span");
          b.className = "due-badge";
          b.textContent = "Hari ini!";
          meta.appendChild(b);
          li.classList.add("due-today");
        } else if (d === 1) {
          const b = document.createElement("span");
          b.className = "due-badge";
          b.textContent = "Besok";
          meta.appendChild(b);
          li.classList.add("due-soon");
        } else if (d > 1 && d <= 3) {
          const b = document.createElement("span");
          b.className = "due-badge";
          b.textContent = `H-${d}`;
          meta.appendChild(b);
          li.classList.add("due-soon");
        } else if (d < 0) {
          const b = document.createElement("span");
          b.className = "due-badge overdue";
          b.textContent = `Lewat ${Math.abs(d)}h`;
          meta.appendChild(b);
        }
      }

      main.appendChild(title);
      main.appendChild(meta);

      const actions = document.createElement("div");
      actions.className = "task-actions";

      const toggleBtn = document.createElement("button");
      toggleBtn.textContent = task.status === "selesai" ? "↺" : "✓";
      toggleBtn.title = task.status === "selesai" ? "Tandai belum" : "Tandai selesai";
      toggleBtn.addEventListener("click", () => {
        task.status = task.status === "selesai" ? "belum" : "selesai";
        saveData();
        renderTasks();
        renderDashboard();
      });

      const editBtn = document.createElement("button");
      editBtn.textContent = "✎";
      editBtn.title = "Edit";
      editBtn.addEventListener("click", () => editTask(task.id));

      const delBtn = document.createElement("button");
      delBtn.textContent = "🗑";
      delBtn.title = "Hapus";
      delBtn.addEventListener("click", () => {
        if (confirm(`Hapus tugas "${task.judul}"?`)) {
          state.tasks = state.tasks.filter(t => t.id !== task.id);
          saveData();
          renderTasks();
          renderDashboard();
          showToast("Tugas dihapus");
        }
      });

      actions.appendChild(toggleBtn);
      actions.appendChild(editBtn);
      actions.appendChild(delBtn);

      li.appendChild(main);
      li.appendChild(actions);
      list.appendChild(li);
    });
}

function editTask(id) {
  const task = state.tasks.find(t => t.id === id);
  if (!task) return;

  const judul = prompt("Judul:", task.judul);
  if (judul === null) return;

  const matkul = prompt("Matkul:", task.matkul || "");
  if (matkul === null) return;

  const deadline = prompt(
    "Deadline tanggal (YYYY-MM-DD, kosongkan jika tidak ada):",
    task.deadline || ""
  );
  if (deadline === null) return;

  const deadlineTime = prompt(
    "Jam deadline (HH:MM, kosongkan untuk 23:59):",
    task.deadlineTime || ""
  );
  if (deadlineTime === null) return;

  task.judul = judul.trim() || task.judul;
  task.matkul = matkul.trim();
  task.deadline = deadline.trim();
  task.deadlineTime = deadlineTime.trim();
  saveData();
  renderTasks();
  renderDashboard();
}

function initTaskForm() {
  const form = document.getElementById("task-form");
  if (!form) return;

  form.addEventListener("submit", e => {
    e.preventDefault();
    const judul = document.getElementById("task-title").value.trim();
    if (!judul) return;
    const matkul = document.getElementById("task-course").value.trim();
    const deadline = document.getElementById("task-deadline").value;
    const deadlineTime = document.getElementById("task-time")
      ? document.getElementById("task-time").value
      : "";

    state.tasks.push({
      id: generateId(),
      judul,
      matkul,
      deadline,
      deadlineTime,
      status: "belum"
    });
    saveData();
    form.reset();
    renderTasks();
    renderDashboard();
    showToast("Tugas ditambah");
  });

  document.querySelectorAll(".filter-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      taskFilter = btn.dataset.filter;
      document.querySelectorAll(".filter-btn").forEach(b =>
        b.classList.toggle("active", b === btn)
      );
      renderTasks();
    });
  });

  const search = document.getElementById("task-search");
  if (search) {
    search.addEventListener("input", () => {
      taskSearch = search.value;
      renderTasks();
    });
  }
}

// ============================================================
// SNIPPETS
// ============================================================
function renderSnippets() {
  const list = document.getElementById("snippet-list");
  if (!list) return;
  const q = snippetSearch.trim().toLowerCase();

  let items = state.snippets.slice();
  if (q) {
    items = items.filter(s =>
      (s.judul || "").toLowerCase().includes(q) ||
      (s.tag || "").toLowerCase().includes(q) ||
      (s.isi || "").toLowerCase().includes(q)
    );
  }

  list.innerHTML = "";

  if (items.length === 0) {
    const li = document.createElement("li");
    li.className = "empty";
    li.innerHTML = `
      <svg viewBox="0 0 64 64" width="48" height="48" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <path d="m22 20-10 12 10 12"/>
        <path d="m42 20 10 12-10 12"/>
        <path d="m36 16-8 32"/>
      </svg>
      <p>${q ? "Gak ada snippet yang cocok." : "Belum ada snippet. Tambahin di atas."}</p>
    `;
    list.appendChild(li);
    return;
  }

  items
    .slice()
    .reverse()
    .forEach(snippet => {
      const li = document.createElement("li");
      li.className = "snippet-item";

      const head = document.createElement("div");
      head.className = "snippet-head";

      const title = document.createElement("div");
      title.className = "snippet-title";
      title.textContent = snippet.judul;
      head.appendChild(title);

      if (snippet.tag) {
        const tag = document.createElement("span");
        tag.className = "snippet-tag";
        tag.textContent = snippet.tag;
        head.appendChild(tag);
      }

      const actions = document.createElement("div");
      actions.className = "snippet-actions";

      const copyBtn = document.createElement("button");
      copyBtn.className = "copy-btn";
      copyBtn.textContent = "📋 Copy";
      copyBtn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(snippet.isi);
          flashCopied(copyBtn);
        } catch (err) {
          const ta = document.createElement("textarea");
          ta.value = snippet.isi;
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          try {
            document.execCommand("copy");
            flashCopied(copyBtn);
          } catch (e2) {
            alert("Gagal copy. Salin manual dari kotak kode.");
          }
          document.body.removeChild(ta);
        }
      });

      const editBtn = document.createElement("button");
      editBtn.textContent = "✎";
      editBtn.title = "Edit";
      editBtn.addEventListener("click", () => editSnippet(snippet.id));

      const delBtn = document.createElement("button");
      delBtn.textContent = "🗑";
      delBtn.title = "Hapus";
      delBtn.addEventListener("click", () => {
        if (confirm(`Hapus snippet "${snippet.judul}"?`)) {
          state.snippets = state.snippets.filter(s => s.id !== snippet.id);
          saveData();
          renderSnippets();
          renderDashboard();
          showToast("Snippet dihapus");
        }
      });

      actions.appendChild(copyBtn);
      actions.appendChild(editBtn);
      actions.appendChild(delBtn);

      head.appendChild(actions);
      li.appendChild(head);

      const body = document.createElement("pre");
      body.className = "snippet-body";
      body.textContent = snippet.isi;
      li.appendChild(body);

      list.appendChild(li);
    });
}

function flashCopied(btn) {
  btn.textContent = "✓ Copied";
  btn.classList.add("copied");
  setTimeout(() => {
    btn.textContent = "📋 Copy";
    btn.classList.remove("copied");
  }, 1200);
}

function editSnippet(id) {
  const snippet = state.snippets.find(s => s.id === id);
  if (!snippet) return;

  const judul = prompt("Judul:", snippet.judul);
  if (judul === null) return;

  const tag = prompt("Tag / bahasa:", snippet.tag || "");
  if (tag === null) return;

  const isi = prompt("Isi kode:", snippet.isi);
  if (isi === null) return;

  snippet.judul = judul.trim() || snippet.judul;
  snippet.tag = tag.trim();
  snippet.isi = isi;
  saveData();
  renderSnippets();
  renderDashboard();
}

function initSnippetForm() {
  const form = document.getElementById("snippet-form");
  if (!form) return;

  form.addEventListener("submit", e => {
    e.preventDefault();
    const judul = document.getElementById("snippet-title").value.trim();
    const tag = document.getElementById("snippet-tag").value.trim();
    const isi = document.getElementById("snippet-body").value;
    if (!judul || !isi.trim()) return;

    state.snippets.push({
      id: generateId(),
      judul,
      tag,
      isi
    });
    saveData();
    form.reset();
    renderSnippets();
    renderDashboard();
    showToast("Snippet ditambah");
  });

  const search = document.getElementById("snippet-search");
  if (search) {
    search.addEventListener("input", () => {
      snippetSearch = search.value;
      renderSnippets();
    });
  }
}

// ============================================================
// DASHBOARD
// ============================================================
function formatDate(iso) {
  if (!iso) return "";
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}

function renderDashboard() {
  const grid = document.getElementById("dash-grid");
  if (!grid) return;
  grid.innerHTML = "";

  const belum = state.tasks.filter(t => t.status !== "selesai");
  const terlambat = state.tasks.filter(isOverdue);

  const summary = document.createElement("div");
  summary.className = "dash-card";
  summary.innerHTML = `
    <h3>Ringkasan</h3>
    <div class="dash-big">${belum.length}</div>
    <div style="font-size:0.8rem;color:var(--muted);margin-bottom:8px;">tugas belum selesai</div>
    <div style="font-size:0.85rem;">${state.tasks.length} total tugas • ${state.snippets.length} snippet</div>
    ${terlambat.length > 0 ? `<div style="font-size:0.85rem;color:var(--danger);font-weight:600;margin-top:4px;">${terlambat.length} terlambat</div>` : ""}
  `;
  grid.appendChild(summary);

  const upcoming = document.createElement("div");
  upcoming.className = "dash-card";
  upcoming.innerHTML = `<h3>Deadline terdekat</h3>`;

  const upcomingTasks = belum
    .filter(t => t.deadline)
    .slice()
    .sort((a, b) => {
      const da = getDeadlineDate(a);
      const db = getDeadlineDate(b);
      return da - db;
    })
    .slice(0, 5);

  if (upcomingTasks.length === 0) {
    const p = document.createElement("div");
    p.className = "dash-empty";
    p.textContent = "Gak ada deadline.";
    upcoming.appendChild(p);
  } else {
    const ul = document.createElement("ul");
    ul.className = "dash-list";
    upcomingTasks.forEach(t => {
      const li = document.createElement("li");
      const name = document.createElement("span");
      name.textContent = t.judul;
      const date = document.createElement("span");
      date.className = "dash-date" + (isOverdue(t) ? " overdue" : "");
      date.textContent = formatDeadline(t);
      li.appendChild(name);
      li.appendChild(date);
      ul.appendChild(li);
    });
    upcoming.appendChild(ul);
  }
  grid.appendChild(upcoming);

  const overdueCard = document.createElement("div");
  overdueCard.className = "dash-card";
  overdueCard.innerHTML = `<h3>Terlambat</h3>`;
  if (terlambat.length === 0) {
    const p = document.createElement("div");
    p.className = "dash-empty";
    p.textContent = "Aman, gak ada yang terlambat.";
    overdueCard.appendChild(p);
  } else {
    const ul = document.createElement("ul");
    ul.className = "dash-list";
    terlambat
      .slice()
      .sort((a, b) => getDeadlineDate(a) - getDeadlineDate(b))
      .forEach(t => {
        const li = document.createElement("li");
        const name = document.createElement("span");
        name.textContent = t.judul;
        const date = document.createElement("span");
        date.className = "dash-date overdue";
        date.textContent = formatDeadline(t);
        li.appendChild(name);
        li.appendChild(date);
        ul.appendChild(li);
      });
    overdueCard.appendChild(ul);
  }
  grid.appendChild(overdueCard);

  const snipCard = document.createElement("div");
  snipCard.className = "dash-card";
  snipCard.innerHTML = `<h3>Snippet terakhir</h3>`;
  const last = state.snippets[state.snippets.length - 1];
  if (!last) {
    const p = document.createElement("div");
    p.className = "dash-empty";
    p.textContent = "Belum ada snippet.";
    snipCard.appendChild(p);
  } else {
    const title = document.createElement("div");
    title.className = "dash-snippet-title";
    title.textContent = last.judul + (last.tag ? ` (${last.tag})` : "");
    const body = document.createElement("pre");
    body.className = "dash-snippet-body";
    body.textContent = last.isi;
    snipCard.appendChild(title);
    snipCard.appendChild(body);
  }
  grid.appendChild(snipCard);
}

// ============================================================
// PENGINGAT / NOTIFIKASI DEADLINE
// ============================================================
function initReminderPermission() {
  const btn = document.getElementById("notif-btn");
  if (!btn) return;

  if (!("Notification" in window)) {
    btn.style.display = "none";
    return;
  }

  function updateBtn() {
    if (Notification.permission === "granted") {
      btn.textContent = "🔔 Pengingat Aktif";
      btn.disabled = true;
      btn.style.opacity = "0.7";
    } else if (Notification.permission === "denied") {
      btn.textContent = "🔕 Pengingat Diblokir";
      btn.disabled = true;
      btn.style.opacity = "0.7";
    } else {
      btn.textContent = "🔔 Pengingat";
    }
  }
  updateBtn();

  btn.addEventListener("click", async () => {
    if (!("Notification" in window)) return;
    const perm = await Notification.requestPermission();
    localStorage.setItem(NOTIF_KEY, perm);
    updateBtn();
    if (perm === "granted") {
      showToast("Pengingat diaktifkan");
      checkDeadlines(true);
    } else if (perm === "denied") {
      showToast("Izin notifikasi ditolak");
    }
  });
}

function checkDeadlines(forceNotify = false) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;

  const notifiedKey = "kit-kuliah-notified-" + new Date().toISOString().slice(0, 10);
  const already = JSON.parse(localStorage.getItem(notifiedKey) || "[]");

  state.tasks.forEach(task => {
    if (task.status === "selesai" || !task.deadline) return;
    const d = daysUntil(task);
    let type = null;
    if (d === 0) type = "today";
    else if (d === 1) type = "tomorrow";
    else if (d < 0) type = "overdue";

    if (!type) return;

    const id = task.id + ":" + type;
    if (!forceNotify && already.includes(id)) return;

    let title, body;
    const info = `${task.judul}${task.matkul ? " (" + task.matkul + ")" : ""}`;
    const jam = formatDeadline(task);

    if (type === "today") {
      title = "⏰ Deadline HARI INI";
      body = `${info} — ${jam}`;
    } else if (type === "tomorrow") {
      title = "📅 Deadline BESOK";
      body = `${info} — ${jam}`;
    } else {
      title = "🚨 Tugas TERLAMBAT";
      body = `${info} — ${jam}`;
    }

    try {
      new Notification(title, { body });
      already.push(id);
    } catch (e) {
      console.warn("Gagal kirim notifikasi", e);
    }
  });

  localStorage.setItem(notifiedKey, JSON.stringify(already));
}

function initReminder() {
  initReminderPermission();
  setTimeout(() => checkDeadlines(false), 1500);
  setInterval(() => checkDeadlines(false), 5 * 60 * 1000);
}

// ============================================================
// JADWAL KULIAH
// ============================================================
const DAYS_ORDER = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];
let scheduleFilter = "all";

function todayName() {
  const idx = new Date().getDay(); // 0 = Minggu
  return ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"][idx];
}

function renderSchedule() {
  const list = document.getElementById("schedule-list");
  if (!list) return;

  let items = state.schedule.slice();
  if (scheduleFilter !== "all") {
    items = items.filter(s => s.day === scheduleFilter);
  }

  // Urut berdasarkan hari lalu jam mulai
  items.sort((a, b) => {
    const da = DAYS_ORDER.indexOf(a.day);
    const db = DAYS_ORDER.indexOf(b.day);
    if (da !== db) return da - db;
    return (a.start || "").localeCompare(b.start || "");
  });

  list.innerHTML = "";

  if (items.length === 0) {
    const li = document.createElement("li");
    li.className = "empty";
    li.innerHTML = `
      <svg viewBox="0 0 64 64" width="48" height="48" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <rect x="10" y="14" width="44" height="36" rx="6"/>
        <path d="M10 24h44M22 8v8M42 8v8"/>
      </svg>
      <p>Belum ada jadwal kuliah. Tambahin di atas.</p>
    `;
    list.appendChild(li);
    return;
  }

  const today = todayName();

  items.forEach(item => {
    const li = document.createElement("li");
    li.className = "schedule-item";
    if (item.day === today) li.classList.add("today");

    // Kotak jam mulai–selesai
    const timeBox = document.createElement("div");
    timeBox.className = "schedule-time";
    timeBox.innerHTML = `<strong>${item.start || "--:--"}</strong><span>${item.end || "--:--"}</span>`;

    // Info matkul
    const main = document.createElement("div");
    main.className = "task-main";

    const title = document.createElement("div");
    title.className = "task-title";
    title.textContent = item.course;

    const meta = document.createElement("div");
    meta.className = "task-meta";
    meta.textContent = item.day + (item.room ? ` • ${item.room}` : "");
    if (item.day === today) {
      const badge = document.createElement("span");
      badge.className = "schedule-day-badge";
      badge.textContent = "Hari ini";
      meta.appendChild(badge);
    }

    main.appendChild(title);
    main.appendChild(meta);

    // Aksi edit & hapus
    const actions = document.createElement("div");
    actions.className = "task-actions";

    const editBtn = document.createElement("button");
    editBtn.textContent = "✎";
    editBtn.title = "Edit";
    editBtn.addEventListener("click", () => editSchedule(item.id));

    const delBtn = document.createElement("button");
    delBtn.textContent = "🗑";
    delBtn.title = "Hapus";
    delBtn.addEventListener("click", () => {
      if (confirm(`Hapus jadwal "${item.course}"?`)) {
        state.schedule = state.schedule.filter(s => s.id !== item.id);
        saveData();
        renderSchedule();
        showToast("Jadwal dihapus");
      }
    });

    actions.appendChild(editBtn);
    actions.appendChild(delBtn);

    li.appendChild(timeBox);
    li.appendChild(main);
    li.appendChild(actions);
    list.appendChild(li);
  });
}

function editSchedule(id) {
  const item = state.schedule.find(s => s.id === id);
  if (!item) return;

  const course = prompt("Nama matkul:", item.course);
  if (course === null) return;

  const room = prompt("Ruang / dosen:", item.room || "");
  if (room === null) return;

  const day = prompt("Hari (Senin–Minggu):", item.day);
  if (day === null) return;

  const start = prompt("Jam mulai (HH:MM):", item.start || "");
  if (start === null) return;

  const end = prompt("Jam selesai (HH:MM):", item.end || "");
  if (end === null) return;

  item.course = course.trim() || item.course;
  item.room = room.trim();
  item.day = day.trim() || item.day;
  item.start = start.trim();
  item.end = end.trim();
  saveData();
  renderSchedule();
}

function initScheduleForm() {
  const form = document.getElementById("schedule-form");
  if (!form) return;

  form.addEventListener("submit", e => {
    e.preventDefault();
    const course = document.getElementById("schedule-course").value.trim();
    const room = document.getElementById("schedule-room").value.trim();
    const day = document.getElementById("schedule-day").value;
    const start = document.getElementById("schedule-start").value;
    const end = document.getElementById("schedule-end").value;

    if (!course || !day || !start || !end) return;

    state.schedule.push({
      id: generateId(),
      course,
      room,
      day,
      start,
      end
    });
    saveData();
    form.reset();
    renderSchedule();
    showToast("Jadwal ditambah");
  });

  document.querySelectorAll("#schedule-filter .filter-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      scheduleFilter = btn.dataset.day;
      document.querySelectorAll("#schedule-filter .filter-btn").forEach(b =>
        b.classList.toggle("active", b === btn)
      );
      renderSchedule();
    });
  });
}

// ============================================================
// KALENDER TAHUNAN
// state.calendarEvents = { "2026-05-12": { title: "UTS", note: "..." } }
// ============================================================
let calYear = new Date().getFullYear();
let selectedDateKey = null;

const MONTH_NAMES = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember"
];
const WEEKDAY_SHORT = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

function pad2(n) { return String(n).padStart(2, "0"); }

function dateKey(y, m, d) {
  return `${y}-${pad2(m + 1)}-${pad2(d)}`;
}

function renderCalendar() {
  const container = document.getElementById("calendar-year");
  const yearInput = document.getElementById("cal-year");
  if (!container) return;

  yearInput.value = calYear;
  container.innerHTML = "";

  const today = new Date();
  const todayKey = dateKey(today.getFullYear(), today.getMonth(), today.getDate());

  for (let m = 0; m < 12; m++) {
    const monthEl = document.createElement("div");
    monthEl.className = "cal-month";

    const title = document.createElement("div");
    title.className = "cal-month-title";
    title.textContent = `${MONTH_NAMES[m]} ${calYear}`;
    monthEl.appendChild(title);

    const weekdays = document.createElement("div");
    weekdays.className = "cal-weekdays";
    WEEKDAY_SHORT.forEach(d => {
      const s = document.createElement("span");
      s.textContent = d;
      weekdays.appendChild(s);
    });
    monthEl.appendChild(weekdays);

    const grid = document.createElement("div");
    grid.className = "cal-grid";

    const firstDay = new Date(calYear, m, 1).getDay(); // 0=Min
    const offset = (firstDay + 6) % 7; // Senin=0
    const daysInMonth = new Date(calYear, m + 1, 0).getDate();

    for (let i = 0; i < offset; i++) {
      const empty = document.createElement("div");
      empty.className = "cal-day is-empty";
      grid.appendChild(empty);
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const key = dateKey(calYear, m, d);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cal-day";
      btn.textContent = d;

      if (key === todayKey) btn.classList.add("today");
      if (state.calendarEvents[key]) btn.classList.add("has-event");

      btn.addEventListener("click", () => openCalendarModal(key));
      grid.appendChild(btn);
    }

    monthEl.appendChild(grid);
    container.appendChild(monthEl);
  }
}

function openCalendarModal(key) {
  selectedDateKey = key;
  const modal = document.getElementById("cal-modal");
  const dateLabel = document.getElementById("cal-modal-date");
  const titleInput = document.getElementById("cal-event-title");
  const noteInput = document.getElementById("cal-event-note");
  const deleteBtn = document.getElementById("cal-event-delete");

  const [y, m, d] = key.split("-").map(Number);
  const dateObj = new Date(y, m - 1, d);
  const dayName = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"][dateObj.getDay()];
  dateLabel.textContent = `${dayName}, ${d} ${MONTH_NAMES[m - 1]} ${y}`;

  const ev = state.calendarEvents[key];
  titleInput.value = ev ? ev.title : "";
  noteInput.value = ev ? ev.note || "" : "";
  deleteBtn.style.display = ev ? "inline-block" : "none";

  modal.hidden = false;
  titleInput.focus();
}

function closeCalendarModal() {
  document.getElementById("cal-modal").hidden = true;
  selectedDateKey = null;
}

function initCalendar() {
  const yearInput = document.getElementById("cal-year");
  const prevBtn = document.getElementById("cal-prev");
  const nextBtn = document.getElementById("cal-next");
  const todayBtn = document.getElementById("cal-today");
  const modal = document.getElementById("cal-modal");
  const closeBtn = document.getElementById("cal-modal-close");
  const form = document.getElementById("cal-event-form");
  const deleteBtn = document.getElementById("cal-event-delete");

  if (!yearInput) return;

  yearInput.addEventListener("change", () => {
    const y = parseInt(yearInput.value, 10);
    if (!isNaN(y) && y >= 2000 && y <= 2100) {
      calYear = y;
      renderCalendar();
    }
  });

  prevBtn.addEventListener("click", () => {
    calYear--;
    renderCalendar();
  });

  nextBtn.addEventListener("click", () => {
    calYear++;
    renderCalendar();
  });

  todayBtn.addEventListener("click", () => {
    calYear = new Date().getFullYear();
    renderCalendar();
  });

  closeBtn.addEventListener("click", closeCalendarModal);

  modal.addEventListener("click", e => {
    if (e.target === modal) closeCalendarModal();
  });

  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && !modal.hidden) closeCalendarModal();
  });

  form.addEventListener("submit", e => {
    e.preventDefault();
    if (!selectedDateKey) return;

    const title = document.getElementById("cal-event-title").value.trim();
    const note = document.getElementById("cal-event-note").value.trim();
    if (!title) return;

    state.calendarEvents[selectedDateKey] = { title, note };
    saveData();
    renderCalendar();
    closeCalendarModal();
    showToast("Event kalender disimpan");
  });

  deleteBtn.addEventListener("click", () => {
    if (!selectedDateKey) return;
    delete state.calendarEvents[selectedDateKey];
    saveData();
    renderCalendar();
    closeCalendarModal();
    showToast("Event kalender dihapus");
  });
}

// ============================================================
// INIT
// ============================================================
function init() {
  loadData();
  initTheme();
  initExportImport();
  initTabs();
  initTaskForm();
  initSnippetForm();
  initScheduleForm(); // <-- tambahkan
  initCalendar();
  renderTasks();
  renderSnippets();
  renderDashboard();
  renderSchedule();   // <-- tambahkan
  renderCalendar();
  initReminder();
}

document.addEventListener("DOMContentLoaded", init);

// ============================================================
// PWA: daftarkan service worker
// ============================================================
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(console.warn);
  });
}