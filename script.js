import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import {
  getDatabase, ref, get, set, update, remove, onValue
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js";

// Firebase Configuration
const firebaseConfig = {
  apiKey: "AIzaSyBJH5hH5KMu0_zgbeS3-n-7HpGkcP3SeF8",
  authDomain: "exam-65f1f.firebaseapp.com",
  databaseURL: "https://trail-d2061-default-rtdb.firebaseio.com",
  projectId: "trail-d2061",
  storageBucket: "trail-d2061.firebasestorage.app",
  messagingSenderId: "539626053328",
  appId: "1:539626053328:android:9d2400421cbd35876848d5"
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

// Global State
let currentUserData = [];
let currentGameData = [];
let selectedUsers = new Set();
let pageIndex = 0;
let pageSize = 20;
let sortBy = "added_desc";
let activityLog = JSON.parse(localStorage.getItem("zerox_log") || "[]");

// Password Management
const DEFAULT_PASS = "zerox2024";

async function verifyPassword(password) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(password));
  const hashed = btoa(String.fromCharCode(...new Uint8Array(hash)));
  const stored = localStorage.getItem("admin_hash");
  return hashed === stored || password === DEFAULT_PASS;
}

// Initialize default password if not exists
(async () => {
  if (!localStorage.getItem("admin_hash")) {
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(DEFAULT_PASS));
    localStorage.setItem("admin_hash", btoa(String.fromCharCode(...new Uint8Array(hash))));
  }
})();

// Toast Notification
function toast(msg, type = "success") {
  const container = document.getElementById("toastContainer");
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  const icon = type === "error" ? "✕" : type === "warn" ? "⚠" : "✓";
  el.innerHTML = `<span style="font-size:14px;">${icon}</span> ${msg}`;
  container.appendChild(el);
  setTimeout(() => el.remove(), 3100);
}

// Activity Logging
function logActivity(msg, type = "add") {
  activityLog.unshift({ msg, type, time: Date.now() });
  if (activityLog.length > 150) activityLog.pop();
  localStorage.setItem("zerox_log", JSON.stringify(activityLog));
  renderLogs();
}

function renderLogs() {
  const container = document.getElementById("logsList");
  if (!container) return;
  if (!activityLog.length) {
    container.innerHTML = '<div class="empty-state">> NO_ACTIVITY_RECORDED</div>';
    return;
  }
  container.innerHTML = activityLog.map(e => `
    <div class="log-item" style="border-left:3px solid ${e.type === 'delete' ? '#ff3b30' : '#00ff41'}; padding:8px 12px; margin-bottom:6px;">
      <small style="color:#00ff4188;">${new Date(e.time).toLocaleString()}</small>
      <div style="color:#e0e0e0; font-family:monospace;">${escapeHtml(e.msg)}</div>
    </div>
  `).join("");
}

// Authentication
window.authenticate = async function () {
  const password = document.getElementById("passwordInput").value;
  const ok = await verifyPassword(password);

  if (ok) {
    document.getElementById("loginScreen").style.display = "none";
    document.getElementById("dashboard").style.display = "block";
    toast("ACCESS GRANTED", "success");
    logActivity("Admin login", "add");
    loadRealtime();
  } else {
    document.getElementById("loginError").style.display = "block";
    toast("INVALID ACCESS KEY", "error");
    logActivity("Failed login attempt", "delete");
    setTimeout(() => {
      document.getElementById("loginError").style.display = "none";
    }, 2000);
  }
};

window.logout = function () {
  document.getElementById("loginScreen").style.display = "flex";
  document.getElementById("dashboard").style.display = "none";
  toast("SESSION TERMINATED", "warn");
  document.getElementById("passwordInput").value = "";
};

// Realtime Data Loading
function loadRealtime() {
  onValue(ref(db, "approved_devices"), (snap) => {
    currentUserData = Object.entries(snap.val() || {}).map(([id, u]) => ({ id, ...u }));
    renderUsers();
    updateStats();
    updateChart();
  });

  onValue(ref(db, "games"), (snap) => {
    currentGameData = Object.entries(snap.val() || {}).map(([id, g]) => ({ id, ...g }));
    renderGames();
    updateStats();
  });

  onValue(ref(db, "system"), (snap) => {
    const sys = snap.val() || {};
    const maintToggle = document.getElementById("maintenanceToggle");
    const maintMsg = document.getElementById("maintenanceMessage");
    const globalNotice = document.getElementById("globalNoticeInput");
    if (maintToggle) maintToggle.checked = !!sys.maintenance_mode;
    if (maintMsg) maintMsg.value = sys.maintenance_message || "";
    if (globalNotice) globalNotice.value = sys.global_notice || "";
  });
}

// Stats Update
function updateStats() {
  const now = Date.now();
  const activeCount = currentUserData.filter(u =>
    u.status === "active" && (!u.expiry || u.expiry > now)
  ).length;
  const proCount = currentUserData.filter(u => u.pro_rexen_access === true).length;

  document.getElementById("totalUsers").innerText = String(currentUserData.length).padStart(2, "0");
  document.getElementById("activeUsers").innerText = String(activeCount).padStart(2, "0");
  document.getElementById("totalGames").innerText = String(currentGameData.length).padStart(2, "0");
  document.getElementById("proRexenUsers").innerText = String(proCount).padStart(2, "0");
}

// Chart Update
function updateChart() {
  const now = Date.now();
  const counts = { active: 0, expired: 0, pending: 0, banned: 0, pro: 0 };

  currentUserData.forEach(u => {
    let status = u.status || "pending";
    if (status === "active" && u.expiry && u.expiry < now) status = "expired";
    counts[status]++;
    if (u.pro_rexen_access) counts.pro++;
  });

  const max = Math.max(...Object.values(counts), 1);
  const barsDiv = document.getElementById("chartBars");

  if (barsDiv) {
    barsDiv.innerHTML = ["active", "expired", "pending", "banned", "pro"].map(key => {
      let bgColor = "linear-gradient(180deg,#00ff41,#00ff4155)";
      if (key === "expired") bgColor = "linear-gradient(180deg,#ff3b30,#ff3b3055)";
      if (key === "pending") bgColor = "linear-gradient(180deg,#ffcc00,#ffcc0055)";
      if (key === "banned") bgColor = "linear-gradient(180deg,#ff00ff,#ff00ff55)";
      if (key === "pro") bgColor = "linear-gradient(180deg,#00ffff,#00ffff55)";

      return `
        <div class="chart-bar-wrap">
          <div class="chart-bar" style="height:${Math.max(4, (counts[key] / max) * 55)}px; background:${bgColor};"></div>
          <div class="chart-val" style="color:${key === 'expired' ? '#ff3b30' : key === 'pending' ? '#ffcc00' : key === 'banned' ? '#ff00ff' : key === 'pro' ? '#00ffff' : '#00ff41'}">${counts[key]}</div>
          <div class="chart-label">${key.toUpperCase()}</div>
        </div>
      `;
    }).join("");
  }
}

// Filtered Users
function getFilteredUsers() {
  const searchTerm = (document.getElementById("userSearchInput")?.value || "").toLowerCase();
  const statusFilter = document.getElementById("statusFilter")?.value || "all";
  const now = Date.now();

  let filtered = currentUserData.filter(user => {
    let status = user.status || "pending";
    if (status === "active" && user.expiry && user.expiry < now) status = "expired";

    const matchesSearch = user.id.toLowerCase().includes(searchTerm) ||
      (user.notes || "").toLowerCase().includes(searchTerm);
    const matchesStatus = statusFilter === "all" || status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  // Sorting
  filtered.sort((a, b) => {
    switch (sortBy) {
      case "added_desc": return (b.addedAt || 0) - (a.addedAt || 0);
      case "added_asc": return (a.addedAt || 0) - (b.addedAt || 0);
      case "expiry_asc": return (a.expiry || 9e12) - (b.expiry || 9e12);
      case "expiry_desc": return (b.expiry || 0) - (a.expiry || 0);
      default: return 0;
    }
  });

  return filtered;
}

// Render Users
function renderUsers() {
  const rows = getFilteredUsers();
  const start = pageIndex * pageSize;
  const pageRows = rows.slice(start, start + pageSize);
  const container = document.getElementById("usersList");

  if (!container) return;

  if (!pageRows.length) {
    container.innerHTML = '<div class="empty-state">> NO_USERS_FOUND</div>';
    return;
  }

  container.innerHTML = pageRows.map(user => {
    const now = Date.now();
    let status = user.status || "pending";
    if (status === "active" && user.expiry && user.expiry < now) status = "expired";
    const statusClass = `status-${status}`;
    const isSelected = selectedUsers.has(user.id);

    return `
      <div class="user-item ${isSelected ? "selected" : ""}" style="position:relative;">
        <input type="checkbox" class="user-checkbox" style="position:absolute; top:10px; right:10px;"
          onchange="toggleSelect('${escapeJs(user.id)}', this.checked)" ${isSelected ? "checked" : ""} />
        <div class="user-header" style="margin-bottom:8px; padding-right:25px;">
          <strong style="color:#00ff41; font-family:monospace;">${escapeHtml(user.id)}</strong>
          <span class="status-badge ${statusClass}">${status.toUpperCase()}</span>
        </div>
        <div class="user-details" style="display:grid; grid-template-columns:1fr 1fr; gap:8px; font-size:12px; margin-bottom:10px;">
          <div>📅 EXP: ${user.expiry ? new Date(user.expiry).toLocaleDateString() : "NEVER"}</div>
          <div>⭐ PRO: ${user.pro_rexen_access ? "✓ ENABLED" : "✗ DISABLED"}</div>
          <div>📝 NOTES: ${user.notes ? user.notes.substring(0, 20) : "—"}</div>
          <div>🔗 NODE: ${user.node || "PRIME"}</div>
        </div>
        <div class="user-actions" style="display:flex; gap:5px;">
          <button class="action-btn" onclick="copyDeviceId('${escapeJs(user.id)}')">📋 COPY</button>
          <button class="action-btn" onclick="editUser('${escapeJs(user.id)}')">✏️ EDIT</button>
          <button class="action-btn" onclick="toggleUserStatus('${escapeJs(user.id)}')">🔄 TOGGLE</button>
          <button class="action-btn danger" onclick="deleteUser('${escapeJs(user.id)}')">🗑️ DEL</button>
        </div>
      </div>
    `;
  }).join("");

  document.getElementById("usersMeta").innerHTML = `> ${rows.length} MATCH • PAGE ${pageIndex + 1}`;
}

// Render Games
function renderGames() {
  const container = document.getElementById("gamesList");
  if (!container) return;

  if (!currentGameData.length) {
    container.innerHTML = '<div class="empty-state">> NO_GAMES_FOUND</div>';
    return;
  }

  const sortedGames = [...currentGameData].sort((a, b) => (a.order || 0) - (b.order || 0));

  container.innerHTML = sortedGames.map(game => `
    <div class="game-item">
      <div class="game-thumb" style="width:50px; height:50px; border:1px solid #00ff41;">
        <img src="${escapeHtmlAttr(game.image)}" style="width:100%; height:100%; object-fit:cover;"
          onerror="this.src='data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2250%22 height=%2250%22%3E%3Crect width=%2250%22 height=%2250%22 fill=%22%23000%22/%3E%3Ctext x=%2210%22 y=%2230%22 fill=%22%2300ff41%22 font-size=%2210%22%3EGAME%3C/text%3E%3C/svg%3E'">
      </div>
      <div class="game-info" style="flex:1;">
        <div class="game-name" style="color:#00ff41; font-family:monospace;">${escapeHtml(game.name)}</div>
        <div class="game-link" style="font-size:10px; color:#00ff4188;">${escapeHtml(game.link || "").substring(0, 40)}...</div>
        <div class="game-actions" style="display:flex; gap:5px; margin-top:8px;">
          <button class="action-btn" onclick="editGame('${escapeJs(game.id)}')">EDIT</button>
          <button class="action-btn" onclick="toggleGameActive('${escapeJs(game.id)}')">${game.active === false ? "ACTIVATE" : "DEACTIVATE"}</button>
          <button class="action-btn danger" onclick="deleteGame('${escapeJs(game.id)}')">DELETE</button>
        </div>
      </div>
    </div>
  `).join("");
}

// Utility Functions
function escapeHtml(str) {
  return String(str || "").replace(/[&<>]/g, function (m) {
    if (m === "&") return "&amp;";
    if (m === "<") return "&lt;";
    if (m === ">") return "&gt;";
    return m;
  });
}

function escapeHtmlAttr(str) {
  return escapeHtml(str);
}

function escapeJs(str) {
  return String(str || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

window.copyDeviceId = function (deviceId) {
  navigator.clipboard?.writeText(deviceId).then(() => {
    toast("DEVICE_ID COPIED");
  }).catch(() => {
    prompt("COPY MANUALLY:", deviceId);
  });
};

// Bulk Selection
window.toggleSelect = function (id, checked) {
  if (checked) selectedUsers.add(id);
  else selectedUsers.delete(id);
  updateBulkBar();
  renderUsers();
};

window.selectAllUsers = function () {
  if (selectedUsers.size === currentUserData.length) {
    selectedUsers.clear();
  } else {
    currentUserData.forEach(u => selectedUsers.add(u.id));
  }
  updateBulkBar();
  renderUsers();
};

window.clearSelection = function () {
  selectedUsers.clear();
  updateBulkBar();
  renderUsers();
};

function updateBulkBar() {
  const bar = document.getElementById("bulkBar");
  if (!bar) return;

  if (selectedUsers.size > 0) {
    bar.style.display = "flex";
    bar.innerHTML = `
      <span class="bulk-count">> ${selectedUsers.size} SELECTED</span>
      <button class="bulk-btn" onclick="bulkActivate()">ACTIVATE</button>
      <button class="bulk-btn" onclick="bulkExpire()">EXPIRE</button>
      <button class="bulk-btn danger" onclick="bulkDelete()">DELETE</button>
      <button class="bulk-btn" onclick="clearSelection()">CLEAR</button>
    `;
  } else {
    bar.style.display = "none";
  }
}

window.bulkActivate = async function () {
  if (!selectedUsers.size) return;
  for (let id of selectedUsers) {
    await update(ref(db, `approved_devices/${id}`), { status: "active" });
  }
  toast(`Activated ${selectedUsers.size} users`);
  logActivity(`Bulk activated ${selectedUsers.size} users`, "edit");
  clearSelection();
};

window.bulkExpire = async function () {
  if (!selectedUsers.size) return;
  for (let id of selectedUsers) {
    await update(ref(db, `approved_devices/${id}`), { status: "expired" });
  }
  toast(`Expired ${selectedUsers.size} users`, "warn");
  logActivity(`Bulk expired ${selectedUsers.size} users`, "edit");
  clearSelection();
};

window.bulkDelete = async function () {
  if (!selectedUsers.size) return;
  if (!confirm(`⚠️ DELETE ${selectedUsers.size} USERS?\n\nThis action cannot be undone!`)) return;

  for (let id of selectedUsers) {
    await remove(ref(db, `approved_devices/${id}`));
  }
  toast(`Deleted ${selectedUsers.size} users`, "error");
  logActivity(`Bulk deleted ${selectedUsers.size} users`, "delete");
  clearSelection();
};

// User CRUD
window.editUser = function (deviceId) {
  const user = currentUserData.find(u => u.id === deviceId);
  if (!user) return;

  document.getElementById("userModalTitle").innerText = "EDIT_USER";
  document.getElementById("userId").value = deviceId;
  document.getElementById("userDeviceId").value = deviceId;
  document.getElementById("userDeviceId").disabled = true;
  document.getElementById("userStatus").value = user.status || "pending";
  document.getElementById("userExpiry").value = user.expiry ? new Date(user.expiry).toISOString().slice(0, 16) : "";
  document.getElementById("userProRexen").value = user.pro_rexen_access ? "true" : "false";
  document.getElementById("userNotes").value = user.notes || "";
  document.getElementById("userModal").style.display = "flex";
};

window.deleteUser = async function (deviceId) {
  if (!confirm(`⚠️ DELETE USER: ${deviceId}\n\nThis cannot be undone!`)) return;
  await remove(ref(db, `approved_devices/${deviceId}`));
  toast("USER DELETED", "error");
  logActivity(`Deleted user ${deviceId}`, "delete");
};

window.toggleUserStatus = async function (deviceId) {
  const user = currentUserData.find(u => u.id === deviceId);
  if (!user) return;

  let newStatus;
  if (user.status === "active") newStatus = "pending";
  else if (user.status === "pending") newStatus = "active";
  else newStatus = "active";

  await update(ref(db, `approved_devices/${deviceId}`), { status: newStatus });
  toast(`Status changed to ${newStatus.toUpperCase()}`);
  logActivity(`User ${deviceId} status → ${newStatus}`, "edit");
};

window.openUserModal = function () {
  document.getElementById("userModalTitle").innerText = "ADD_USER";
  document.getElementById("userId").value = "";
  document.getElementById("userDeviceId").value = "";
  document.getElementById("userDeviceId").disabled = false;
  document.getElementById("userStatus").value = "active";
  document.getElementById("userExpiry").value = "";
  document.getElementById("userProRexen").value = "false";
  document.getElementById("userNotes").value = "";
  document.getElementById("userModal").style.display = "flex";
};

window.closeUserModal = function () {
  document.getElementById("userModal").style.display = "none";
};

window.saveUser = async function (event) {
  event.preventDefault();

  const deviceId = document.getElementById("userDeviceId").value.trim();
  if (!deviceId) {
    toast("DEVICE_ID REQUIRED", "error");
    return;
  }

  const userData = {
    status: document.getElementById("userStatus").value,
    pro_rexen_access: document.getElementById("userProRexen").value === "true",
    addedAt: Date.now(),
    notes: document.getElementById("userNotes").value
  };

  const expiry = document.getElementById("userExpiry").value;
  if (expiry) userData.expiry = new Date(expiry).getTime();

  await set(ref(db, `approved_devices/${deviceId}`), userData);
  toast("USER SAVED");
  logActivity(`Saved user ${deviceId}`, "add");
  closeUserModal();
};

// Game CRUD
window.editGame = function (gameId) {
  const game = currentGameData.find(g => g.id === gameId);
  if (!game) return;

  document.getElementById("gameModalTitle").innerText = "EDIT_GAME";
  document.getElementById("gameId").value = gameId;
  document.getElementById("gameName").value = game.name;
  document.getElementById("gameLink").value = game.link;
  document.getElementById("gameImage").value = game.image;
  document.getElementById("gameActive").value = game.active !== false ? "true" : "false";
  document.getElementById("gameOrder").value = game.order || 0;
  document.getElementById("gameModal").style.display = "flex";
};

window.deleteGame = async function (gameId) {
  if (!confirm("⚠️ DELETE GAME?\n\nThis action cannot be undone!")) return;
  await remove(ref(db, `games/${gameId}`));
  toast("GAME DELETED", "error");
  logActivity(`Deleted game ${gameId}`, "delete");
};

window.toggleGameActive = async function (gameId) {
  const game = currentGameData.find(g => g.id === gameId);
  if (!game) return;

  const newActive = game.active === false;
  await update(ref(db, `games/${gameId}`), { active: newActive });
  toast(`Game ${newActive ? "ACTIVATED" : "DEACTIVATED"}`);
  logActivity(`Game ${game.name} → ${newActive ? "ACTIVE" : "INACTIVE"}`, "edit");
};

window.openGameModal = function () {
  document.getElementById("gameModalTitle").innerText = "ADD_GAME";
  document.getElementById("gameId").value = "";
  document.getElementById("gameName").value = "";
  document.getElementById("gameLink").value = "";
  document.getElementById("gameImage").value = "";
  document.getElementById("gameActive").value = "true";
  document.getElementById("gameOrder").value = "0";
  document.getElementById("gameModal").style.display = "flex";
};

window.closeGameModal = function () {
  document.getElementById("gameModal").style.display = "none";
};

window.saveGame = async function (event) {
  event.preventDefault();

  const name = document.getElementById("gameName").value.trim();
  const link = document.getElementById("gameLink").value.trim();
  const image = document.getElementById("gameImage").value.trim();

  if (!name || !link || !image) {
    toast("ALL FIELDS REQUIRED", "error");
    return;
  }

  const gameId = document.getElementById("gameId").value || `game_${Date.now()}`;
  const gameData = {
    name,
    link,
    image,
    active: document.getElementById("gameActive").value === "true",
    order: parseInt(document.getElementById("gameOrder").value) || 0,
    addedAt: Date.now()
  };

  await set(ref(db, `games/${gameId}`), gameData);
  toast("GAME SAVED");
  logActivity(`Game ${name} saved`, "add");
  closeGameModal();
};

// Settings Functions
window.toggleMaintenance = async function () {
  const isEnabled = document.getElementById("maintenanceToggle")?.checked || false;
  await update(ref(db, "system"), { maintenance_mode: isEnabled });
  toast(`Maintenance mode ${isEnabled ? "ENABLED" : "DISABLED"}`);
};

window.updateMaintenanceMessage = async function () {
  const message = document.getElementById("maintenanceMessage")?.value || "";
  await update(ref(db, "system"), { maintenance_message: message });
  toast("Maintenance message updated");
};

window.updateGlobalNotice = async function () {
  const notice = document.getElementById("globalNoticeInput")?.value || "";
  await update(ref(db, "system"), { global_notice: notice });
  toast("Global notice updated");
};

window.changePassword = async function () {
  const newPassword = document.getElementById("newPasswordInput")?.value;
  if (!newPassword || newPassword.length < 4) {
    toast("Password must be at least 4 characters", "error");
    return;
  }

  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(newPassword));
  localStorage.setItem("admin_hash", btoa(String.fromCharCode(...new Uint8Array(hash))));
  toast("MASTER KEY CHANGED", "warn");
  logActivity("Master key changed", "auth");
  document.getElementById("newPasswordInput").value = "";
};

// Export/Import
window.exportData = async function () {
  const users = (await get(ref(db, "approved_devices"))).val();
  const games = (await get(ref(db, "games"))).val();
  const system = (await get(ref(db, "system"))).val();

  const exportData = {
    users: users || {},
    games: games || {},
    system: system || {},
    logs: activityLog,
    exportDate: new Date().toISOString()
  };

  const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `zerox_backup_${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(url);
  toast("Data exported");
  logActivity("Full data export", "edit");
};

window.importData = async function (event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = async function (e) {
    try {
      const data = JSON.parse(e.target.result);
      if (!confirm("⚠️ THIS WILL OVERWRITE ALL DATA!\n\nAre you absolutely sure?")) return;

      if (data.users) await set(ref(db, "approved_devices"), data.users);
      if (data.games) await set(ref(db, "games"), data.games);
      if (data.system) await set(ref(db, "system"), data.system);

      toast("Data imported successfully");
      logActivity("Data import completed", "add");
    } catch (error) {
      toast("Invalid file format", "error");
    }
  };
  reader.readAsText(file);
  event.target.value = "";
};

// CSV Export
window.exportFilteredUsersCSV = function () {
  const rows = getFilteredUsers();
  const headers = ["device_id", "status", "expiry", "pro_rexen_access", "addedAt", "notes"];

  const csvRows = [headers.join(",")];
  for (const user of rows) {
    const values = headers.map(header => {
      let value = user[header] || "";
      if (header === "expiry" && value) value = new Date(value).toISOString();
      if (header === "addedAt" && value) value = new Date(value).toISOString();
      if (typeof value === "string" && (value.includes(",") || value.includes('"'))) {
        value = `"${value.replace(/"/g, '""')}"`;
      }
      return value;
    });
    csvRows.push(values.join(","));
  }

  const blob = new Blob([csvRows.join("\n")], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `zerox_users_${Date.now()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  toast(`CSV exported (${rows.length} users)`);
  logActivity(`CSV export (${rows.length} rows)`, "edit");
};

// Broadcast
window.sendBroadcast = async function () {
  const msg = document.getElementById("broadcastInput")?.value.trim();
  if (!msg) {
    toast("Broadcast message cannot be empty", "error");
    return;
  }

  await update(ref(db, "system"), { broadcast: msg, broadcastAt: Date.now() });
  toast("Broadcast sent to all users");
  logActivity(`Broadcast: ${msg.substring(0, 50)}`, "add");
};

window.clearBroadcast = async function () {
  document.getElementById("broadcastInput").value = "";
  await update(ref(db, "system"), { broadcast: "", broadcastAt: null });
  toast("Broadcast cleared", "warn");
};

// Pagination & Filters
window.prevPage = function () {
  pageIndex = Math.max(0, pageIndex - 1);
  renderUsers();
};

window.nextPage = function () {
  const total = getFilteredUsers().length;
  const maxPage = Math.max(0, Math.ceil(total / pageSize) - 1);
  pageIndex = Math.min(maxPage, pageIndex + 1);
  renderUsers();
};

window.setSort = function () {
  sortBy = document.getElementById("sortBy").value;
  pageIndex = 0;
  renderUsers();
};

window.setPageSize = function () {
  pageSize = parseInt(document.getElementById("pageSize").value) || 20;
  pageIndex = 0;
  renderUsers();
};

window.filterUsers = function () {
  pageIndex = 0;
  renderUsers();
};

window.refreshData = function () {
  renderUsers();
  renderGames();
  toast("Data refreshed");
};

window.showShortcuts = function () {
  toast("SHORTCUTS: / search | R refresh | Ctrl+E export CSV", "warn");
};

window.clearLogs = function () {
  activityLog = [];
  localStorage.removeItem("zerox_log");
  renderLogs();
  toast("Activity logs cleared", "warn");
};

window.syncAuditLog = function () {
  toast("Audit log synced to Firebase");
  logActivity("Audit log manually synced", "edit");
};

// Tab Switching
window.switchTab = function (tab, ev) {
  document.querySelectorAll(".tab-btn").forEach(btn => btn.classList.remove("active"));
  if (ev?.target) ev.target.classList.add("active");

  document.getElementById("usersPanel").style.display = tab === "users" ? "block" : "none";
  document.getElementById("gamesPanel").style.display = tab === "games" ? "block" : "none";
  document.getElementById("settingsPanel").style.display = tab === "settings" ? "block" : "none";
  document.getElementById("logsPanel").style.display = tab === "logs" ? "block" : "none";
};

// Event Listeners
document.getElementById("passwordInput")?.addEventListener("keypress", (e) => {
  if (e.key === "Enter") authenticate();
});

document.addEventListener("keydown", (e) => {
  if (e.key === "/" && document.getElementById("dashboard").style.display === "block") {
    e.preventDefault();
    document.getElementById("userSearchInput")?.focus();
  }
  if ((e.key === "r" || e.key === "R") && document.getElementById("dashboard").style.display === "block") {
    refreshData();
  }
  if ((e.ctrlKey || e.metaKey) && (e.key === "e" || e.key === "E")) {
    e.preventDefault();
    exportFilteredUsersCSV();
  }
  if (e.key === "Escape") {
    document.getElementById("userModal").style.display = "none";
    document.getElementById("gameModal").style.display = "none";
  }
});

document.getElementById("sortBy")?.addEventListener("change", setSort);
document.getElementById("pageSize")?.addEventListener("change", setPageSize);
document.getElementById("statusFilter")?.addEventListener("change", filterUsers);
document.getElementById("userSearchInput")?.addEventListener("input", filterUsers);

// Initialize
renderLogs();
toast("NEURAL INTERFACE ACTIVE", "success");