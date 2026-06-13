const firebaseConfig = {
  apiKey: "AIzaSyBxxDm2MoiqMcKVknuffitT4wBPku0HKn0",
  authDomain: "result-13-ba007.firebaseapp.com",
  projectId: "result-13-ba007",
  storageBucket: "result-13-ba007.firebasestorage.app",
  messagingSenderId: "935685272084",
  appId: "1:935685272084:web:1dff03ce78c7f4b393ad01"
};

const ADMIN_EMAIL = "admin@coaching.local";
const ADMIN_PASSWORD = "752002";
const rollPattern = /^[0-9]{6}$/;
const localKey = "coaching-results-v1";

const elements = {
  switchButtons: document.querySelectorAll(".switch-btn"),
  studentView: document.querySelector("#studentView"),
  adminView: document.querySelector("#adminView"),
  searchForm: document.querySelector("#searchForm"),
  studentRoll: document.querySelector("#studentRoll"),
  resultCard: document.querySelector("#resultCard"),
  loginPanel: document.querySelector("#loginPanel"),
  loginForm: document.querySelector("#loginForm"),
  adminEmail: document.querySelector("#adminEmail"),
  adminPassword: document.querySelector("#adminPassword"),
  dashboard: document.querySelector("#dashboard"),
  logoutBtn: document.querySelector("#logoutBtn"),
  resultForm: document.querySelector("#resultForm"),
  adminFilter: document.querySelector("#adminFilter"),
  resultsBody: document.querySelector("#resultsBody"),
  modeBadge: document.querySelector("#modeBadge"),
  toast: document.querySelector("#toast")
};

let firebaseReady = false;
let auth = null;
let db = null;
let allResults = [];
let firebaseApi = {};

boot();

async function boot() {
  await setupFirebase();
  seedDemoData();
  bindEvents();
  loadResults();
}

async function setupFirebase() {
  if (!firebaseConfig.apiKey || !firebaseConfig.projectId) {
    elements.modeBadge.textContent = "Local demo mode";
    return;
  }

  try {
    const appModule = await import("https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js");
    const authModule = await import("https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js");
    const firestoreModule = await import("https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js");
    firebaseApi = { ...appModule, ...authModule, ...firestoreModule };

    const app = firebaseApi.initializeApp(firebaseConfig);
    auth = firebaseApi.getAuth(app);
    db = firebaseApi.getFirestore(app);
    firebaseReady = true;
    elements.modeBadge.textContent = "Firebase live mode";
    firebaseApi.onAuthStateChanged(auth, (user) => {
      setAdminState(Boolean(user && user.email === ADMIN_EMAIL));
    });
  } catch (error) {
    firebaseReady = false;
    elements.modeBadge.textContent = "Local demo mode";
    showToast(`Firebase config problem: ${error.message}`);
  }
}

function bindEvents() {
  elements.switchButtons.forEach((button) => {
    button.addEventListener("click", () => switchView(button.dataset.view));
  });

  elements.searchForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const roll = elements.studentRoll.value.trim();
    if (!isValidRoll(roll)) {
      showToast("Roll number exactly 6 digit dite hobe.");
      return;
    }
    const result = await getResult(roll);
    renderStudentResult(result, roll);
  });

  elements.loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = elements.adminEmail.value.trim();
    const password = elements.adminPassword.value;

    if (firebaseReady) {
      try {
        await firebaseApi.signInWithEmailAndPassword(auth, email, password);
        showToast("Admin login successful.");
      } catch (error) {
        showToast(`Login failed: ${error.message}`);
      }
      return;
    }

    if (email === ADMIN_EMAIL && password === ADMIN_PASSWORD) {
      setAdminState(true);
      showToast("Local demo admin login successful.");
    } else {
      showToast("Wrong admin email or password.");
    }
  });

  elements.logoutBtn.addEventListener("click", async () => {
    if (firebaseReady) {
      await firebaseApi.signOut(auth);
    }
    setAdminState(false);
    showToast("Logged out.");
  });

  elements.resultForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const result = readResultForm();
    if (!result) return;
    await saveResult(result);
    elements.resultForm.reset();
    document.querySelector("#bangla").value = 0;
    document.querySelector("#english").value = 0;
    document.querySelector("#math").value = 0;
    document.querySelector("#science").value = 0;
    await loadResults();
    showToast("Result saved.");
  });

  elements.adminFilter.addEventListener("input", renderAdminRows);
}

function switchView(view) {
  elements.switchButtons.forEach((button) => button.classList.toggle("active", button.dataset.view === view));
  elements.studentView.classList.toggle("hidden", view !== "student");
  elements.adminView.classList.toggle("hidden", view !== "admin");
}

function setAdminState(isAdmin) {
  elements.loginPanel.classList.toggle("hidden", isAdmin);
  elements.dashboard.classList.toggle("hidden", !isAdmin);
  if (isAdmin) loadResults();
}

function isValidRoll(roll) {
  return rollPattern.test(roll);
}

function readResultForm() {
  const roll = document.querySelector("#roll").value.trim();
  if (!isValidRoll(roll)) {
    showToast("Roll number exactly 6 digit hote hobe.");
    return null;
  }

  const marks = {
    bangla: readMark("#bangla"),
    english: readMark("#english"),
    math: readMark("#math"),
    science: readMark("#science")
  };

  if (Object.values(marks).some((mark) => Number.isNaN(mark) || mark < 0 || mark > 100)) {
    showToast("Marks 0 theke 100 er moddhe hote hobe.");
    return null;
  }

  return {
    roll,
    name: document.querySelector("#name").value.trim(),
    batch: document.querySelector("#batch").value.trim(),
    exam: document.querySelector("#exam").value.trim(),
    marks,
    updatedAt: new Date().toISOString()
  };
}

function readMark(selector) {
  return Number(document.querySelector(selector).value);
}

function addComputed(result) {
  const total = Object.values(result.marks || {}).reduce((sum, mark) => sum + Number(mark || 0), 0);
  const average = total / 4;
  return {
    ...result,
    total,
    average,
    grade: gradeFromAverage(average)
  };
}

function gradeFromAverage(average) {
  if (average >= 80) return "A+";
  if (average >= 70) return "A";
  if (average >= 60) return "A-";
  if (average >= 50) return "B";
  if (average >= 40) return "C";
  if (average >= 33) return "D";
  return "F";
}

async function getResult(roll) {
  if (firebaseReady) {
    const snapshot = await firebaseApi.getDoc(firebaseApi.doc(db, "results", roll));
    return snapshot.exists() ? addComputed(snapshot.data()) : null;
  }

  const local = getLocalResults();
  return local.find((item) => item.roll === roll) || null;
}

async function saveResult(result) {
  if (firebaseReady) {
    await firebaseApi.setDoc(firebaseApi.doc(db, "results", result.roll), result);
    return;
  }

  const local = getLocalResults().filter((item) => item.roll !== result.roll);
  local.push(result);
  localStorage.setItem(localKey, JSON.stringify(local));
}

async function deleteResult(roll) {
  if (firebaseReady) {
    await firebaseApi.deleteDoc(firebaseApi.doc(db, "results", roll));
    return;
  }

  const local = getLocalResults().filter((item) => item.roll !== roll);
  localStorage.setItem(localKey, JSON.stringify(local));
}

async function loadResults() {
  if (firebaseReady) {
    const snapshot = await firebaseApi.getDocs(
      firebaseApi.query(firebaseApi.collection(db, "results"), firebaseApi.orderBy("roll"))
    );
    allResults = snapshot.docs.map((item) => addComputed(item.data()));
  } else {
    allResults = getLocalResults().map(addComputed).sort((a, b) => a.roll.localeCompare(b.roll));
  }
  renderAdminRows();
}

function renderStudentResult(result, roll) {
  elements.resultCard.classList.remove("hidden");

  if (!result) {
    elements.resultCard.innerHTML = `
      <h3>No result found</h3>
      <p>Roll ${escapeHtml(roll)} er kono result ekhono publish kora hoyni.</p>
    `;
    return;
  }

  const data = addComputed(result);
  elements.resultCard.innerHTML = `
    <div class="result-top">
      <div>
        <p class="eyebrow">${escapeHtml(data.exam)}</p>
        <h3>${escapeHtml(data.name)}</h3>
        <p>Roll: ${escapeHtml(data.roll)} | Batch: ${escapeHtml(data.batch)}</p>
      </div>
      <div class="grade">${data.grade}</div>
    </div>
    <div class="marks-grid">
      ${markBox("Bangla", data.marks.bangla)}
      ${markBox("English", data.marks.english)}
      ${markBox("Math", data.marks.math)}
      ${markBox("Science", data.marks.science)}
    </div>
    <p><b>Total:</b> ${data.total}/400 | <b>Average:</b> ${data.average.toFixed(2)}%</p>
  `;
}

function markBox(label, value) {
  return `<div class="mark-box"><span>${label}</span><b>${Number(value || 0)}</b></div>`;
}

function renderAdminRows() {
  const filter = elements.adminFilter.value.trim().toLowerCase();
  const rows = allResults.filter((item) => {
    return [item.roll, item.name, item.batch, item.exam].join(" ").toLowerCase().includes(filter);
  });

  if (!rows.length) {
    elements.resultsBody.innerHTML = `<tr><td colspan="7">No result found.</td></tr>`;
    return;
  }

  elements.resultsBody.innerHTML = rows.map((item) => `
    <tr>
      <td>${escapeHtml(item.roll)}</td>
      <td>${escapeHtml(item.name)}</td>
      <td>${escapeHtml(item.batch)}</td>
      <td>${escapeHtml(item.exam)}</td>
      <td>${item.total}</td>
      <td>${item.grade}</td>
      <td>
        <div class="action-row">
          <button class="mini-btn" type="button" data-edit="${escapeHtml(item.roll)}">Edit</button>
          <button class="mini-btn danger" type="button" data-delete="${escapeHtml(item.roll)}">Delete</button>
        </div>
      </td>
    </tr>
  `).join("");

  elements.resultsBody.querySelectorAll("[data-edit]").forEach((button) => {
    button.addEventListener("click", () => fillForm(button.dataset.edit));
  });

  elements.resultsBody.querySelectorAll("[data-delete]").forEach((button) => {
    button.addEventListener("click", async () => {
      await deleteResult(button.dataset.delete);
      await loadResults();
      showToast("Result deleted.");
    });
  });
}

function fillForm(roll) {
  const item = allResults.find((result) => result.roll === roll);
  if (!item) return;
  document.querySelector("#roll").value = item.roll;
  document.querySelector("#name").value = item.name;
  document.querySelector("#batch").value = item.batch;
  document.querySelector("#exam").value = item.exam;
  document.querySelector("#bangla").value = item.marks.bangla;
  document.querySelector("#english").value = item.marks.english;
  document.querySelector("#math").value = item.marks.math;
  document.querySelector("#science").value = item.marks.science;
  showToast("Form ready for edit.");
}

function getLocalResults() {
  try {
    return JSON.parse(localStorage.getItem(localKey) || "[]");
  } catch {
    return [];
  }
}

function seedDemoData() {
  if (localStorage.getItem(localKey)) return;
  const demo = [
    {
      roll: "123456",
      name: "Rahim Uddin",
      batch: "Batch A",
      exam: "Model Test 01",
      marks: { bangla: 82, english: 76, math: 91, science: 88 },
      updatedAt: new Date().toISOString()
    },
    {
      roll: "654321",
      name: "Nusrat Jahan",
      batch: "Batch B",
      exam: "Model Test 01",
      marks: { bangla: 74, english: 81, math: 69, science: 78 },
      updatedAt: new Date().toISOString()
    }
  ];
  localStorage.setItem(localKey, JSON.stringify(demo));
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("show");
  window.clearTimeout(showToast.timeout);
  showToast.timeout = window.setTimeout(() => {
    elements.toast.classList.remove("show");
  }, 2800);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
