/* ============================================================
   안전본부 — 공용 스크립트
   조직 정보는 아래 SITE 한 곳에서만 관리합니다.
   ============================================================ */

const SITE = {
  org: "안전본부",
  portal: "안전본부",
  contact: "안전관리자",
};

/* 구글로 보낼 주소(SHEET_API)는 assets/config.js에 있습니다.
   모든 화면이 config.js를 먼저 읽으므로 여기서는 그대로 씁니다. */

const STORE = {
  session: "hs-safety-session",
  reports: "hs-safety-reports",
};

/* ---------- storage (private-mode safe) ---------- */

function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/* ---------- 구글 스프레드시트로 보내기 ---------- */

/* 숨은 양식을 만들어 구글로 보냅니다. fetch를 쓰지 않는 이유가 있습니다.
   이 사이트는 파일을 두 번 눌러 바로 여는(file://) 방식도 지원해야 하는데,
   그 상태에서 브라우저가 fetch를 막습니다. 양식 제출은 막지 않습니다.

   대신 구글이 뭐라고 답했는지는 읽을 수 없습니다. 보안상 브라우저가
   다른 사이트의 답을 못 읽게 막기 때문입니다. 그래서 "답이 오긴 왔는지"
   까지만 확인하고 done(true/false)로 알려줍니다. */
function sendToSheet(payload, done) {
  if (!SHEET_API) {
    if (done) done(null);
    return;
  }

  const id = "sheet-sink-" + Date.now();
  const frame = document.createElement("iframe");
  frame.name = id;
  frame.id = id;
  frame.hidden = true;

  const form = document.createElement("form");
  form.action = SHEET_API;
  form.method = "POST";
  form.target = id;
  form.hidden = true;

  const field = document.createElement("input");
  field.type = "hidden";
  field.name = "payload";
  field.value = JSON.stringify(payload);
  form.appendChild(field);

  let settled = false;
  const finish = (ok) => {
    if (settled) return;
    settled = true;
    if (done) done(ok);
    setTimeout(() => {
      form.remove();
      frame.remove();
    }, 1000);
  };

  frame.addEventListener("load", () => finish(true));
  // 15초가 지나도 아무 답이 없으면 못 갔다고 봅니다.
  setTimeout(() => finish(false), 15000);

  document.body.appendChild(frame);
  document.body.appendChild(form);
  form.submit();
}

/* ---------- session ---------- */

/* 로그인 상태는 assets/auth.js가 관리합니다.
   여기서는 읽기만 합니다. 예전에는 이 파일이 사번·이름을 받아
   브라우저에만 저장하는 흉내내기 로그인을 했는데, 실제 계정 체계가
   생기면서 걷어냈습니다. */
function currentUser() {
  return typeof AUTH === "undefined" ? null : AUTH.me();
}

/* ---------- brand text injection ---------- */

function fillBrandText() {
  const map = {
    org: SITE.org,
    portal: SITE.portal,
    contact: SITE.contact,
  };
  document.querySelectorAll("[data-site]").forEach((el) => {
    const value = map[el.dataset.site];
    if (value) el.textContent = value;
  });
}

/* ---------- header ---------- */

/* 시트에 적히는 글자(메인·서브·근로자)를 화면에 보일 말로 바꿉니다. */
const ROLE_LABEL = { 메인: "메인", 서브: "관리자", 근로자: "근로자" };

function roleLabel(role) {
  return ROLE_LABEL[role] || "근로자";
}

/* 오른쪽 위 이름표입니다. 근로자 화면과 관리자 화면이 같은 것을 씁니다.
   누르면 마이페이지가 열립니다 (mypage.js가 data-mypage를 받습니다). */
function userChipHtml(user) {
  const where = user.companyName || (user.role === "메인" ? "전체 관리" : "");
  return `
      <button class="userchip" type="button" data-mypage aria-label="마이페이지 열기">
        <span class="userchip-role">${escapeHtml(roleLabel(user.role))}</span>
        <span class="userchip-text">
          <span class="userchip-name">${escapeHtml(user.name)}</span>
          <span class="userchip-team">${escapeHtml(where)}</span>
        </span>
        <span class="userchip-avatar" aria-hidden="true">${escapeHtml(
          user.name.slice(-2)
        )}</span>
      </button>`;
}

/* 이 사람의 관리 화면 주소. 근로자는 관리 화면이 없어 빈 글자입니다. */
function adminHome(user) {
  if (!user || typeof AUTH === "undefined") return "";
  if (user.role === AUTH.ROLE.OWNER) return "admin.html";
  if (user.role === AUTH.ROLE.ADMIN) return "manager.html";
  return "";
}

function renderHeaderEnd() {
  const slot = document.querySelector("[data-header-end]");
  if (!slot) return;
  const user = currentUser();

  if (!user) {
    slot.innerHTML = `
      <a class="btn btn-secondary btn-sm" href="${GATE_PAGE}">로그인</a>
      <a class="btn btn-primary btn-sm" href="report.html">신고하기</a>`;
  } else {
    // 관리자에게는 로그아웃 왼쪽에 관리 화면으로 가는 단추를 붙입니다.
    // 로그아웃과 같은 모양이라 한 덩어리로 보입니다.
    const back = adminHome(user);
    slot.innerHTML =
      userChipHtml(user) +
      (back
        ? '<a class="btn btn-ghost btn-sm" href="' + back + '">관리자 페이지</a>'
        : "") +
      '<button class="btn btn-ghost btn-sm" data-signout>로그아웃</button>';
  }
}

function renderMobileFoot() {
  const slot = document.querySelector("[data-mobile-foot]");
  if (!slot) return;
  const user = currentUser();

  slot.innerHTML = user
    ? `<p class="small muted">${escapeHtml(roleLabel(user.role))} · ${escapeHtml(
        user.name
      )} — ${escapeHtml(user.companyName || "")}</p>
       <button class="btn btn-secondary btn-block" data-mypage>마이페이지</button>
       <button class="btn btn-ghost btn-block" data-signout>로그아웃</button>`
    : `<a class="btn btn-secondary btn-block" href="${GATE_PAGE}">로그인</a>
       <a class="btn btn-primary btn-block" href="report.html">신고하기</a>`;
}

// 로그아웃 단추는 어느 화면에 있든 여기서 한 번에 받습니다.
function initSignOut() {
  document.addEventListener("click", (e) => {
    if (!e.target.closest("[data-signout]")) return;
    if (typeof AUTH !== "undefined") AUTH.signOut(true);
  });
}

function initMobileMenu() {
  const toggle = document.querySelector("[data-menu-toggle]");
  const sheet = document.querySelector("[data-menu-sheet]");
  if (!toggle || !sheet) return;

  toggle.addEventListener("click", () => {
    const open = sheet.classList.toggle("open");
    toggle.setAttribute("aria-expanded", String(open));
    document.body.style.overflow = open ? "hidden" : "";
  });

  sheet.querySelectorAll("a").forEach((a) =>
    a.addEventListener("click", () => {
      sheet.classList.remove("open");
      toggle.setAttribute("aria-expanded", "false");
      document.body.style.overflow = "";
    })
  );
}

/* ---------- field errors ---------- */

function setError(input, message) {
  input.setAttribute("aria-invalid", "true");
  const box = input.closest(".field")?.querySelector(".field-error");
  if (box) {
    box.textContent = message;
    box.classList.add("show");
  }
  input.focus();
}

function clearError(input) {
  input.removeAttribute("aria-invalid");
  const box = input.closest(".field")?.querySelector(".field-error");
  if (box) box.classList.remove("show");
}

/* ---------- toast ---------- */

function toast(message) {
  let area = document.querySelector(".toast-area");
  if (!area) {
    area = document.createElement("div");
    area.className = "toast-area";
    area.setAttribute("role", "status");
    area.setAttribute("aria-live", "polite");
    document.body.appendChild(area);
  }
  const el = document.createElement("div");
  el.className = "toast";
  el.innerHTML = `<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M4 10.5l4 4 8-9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg><span></span>`;
  el.querySelector("span").textContent = message;
  area.appendChild(el);
  setTimeout(() => el.remove(), 3600);
}

/* ---------- utils ---------- */

function escapeHtml(str) {
  return String(str).replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      }[c])
  );
}

function pad(n) {
  return String(n).padStart(2, "0");
}

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function nowTime() {
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatKoreanDate(iso) {
  const [y, m, d] = iso.split("-");
  return `${y}년 ${Number(m)}월 ${Number(d)}일`;
}

/* ---------- usage chart (최근 3개월) ---------- */

function initUsageChart() {
  const chart = document.querySelector("[data-chart]");
  if (!chart) return;

  const canvas = chart.querySelector("[data-chart-canvas]");
  const axis = chart.querySelector("[data-chart-axis]");
  const items = [...chart.querySelectorAll("[data-values]")];
  const points = (chart.dataset.points || "").split(",").map((p) => p.trim());
  if (!canvas || !items.length || points.length < 2) return;

  const series = items.map((el) => ({
    el,
    tone: el.dataset.tone,
    label: el.querySelector("[data-series-label]").textContent.trim(),
    values: el.dataset.values.split(",").map(Number),
  }));

  const n = points.length;
  const last = n - 1;

  // 네 항목을 통틀어 하나의 눈금으로 재야 선끼리 비교가 됩니다.
  const peak = Math.max(...series.flatMap((s) => s.values));
  const top = Math.max(20, Math.ceil(peak / 20) * 20);
  const step = top / 4;

  // 선은 가로로 늘어나야 읽히므로 viewBox 비율을 고정하고 폭에 맞춰 줄입니다.
  const W = 620;
  const H = 240;
  const padX = 6;
  const padY = 12;
  const x = (i) => padX + (i / last) * (W - padX * 2);
  const y = (v) => padY + (1 - v / top) * (H - padY * 2);

  const grid = [0, 1, 2, 3, 4]
    .map(
      (g) =>
        `<line class="chart-grid" x1="0" x2="${W}" y1="${y(step * g).toFixed(
          1
        )}" y2="${y(step * g).toFixed(1)}" vector-effect="non-scaling-stroke" />`
    )
    .join("");

  const lines = series
    .map((s) => {
      const d = s.values
        .map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`)
        .join(" ");
      return `<path class="chart-line" data-tone="${s.tone}" d="${d}" vector-effect="non-scaling-stroke" />`;
    })
    .join("");

  const heads = series
    .map(
      (s) =>
        `<circle class="chart-dot" data-tone="${s.tone}" cx="${x(last).toFixed(
          1
        )}" cy="${y(s.values[last]).toFixed(1)}" r="5" />`
    )
    .join("");

  // 값이 궁금한 지점에 마우스를 올리면 날짜와 건수를 읽을 수 있게 합니다.
  const hits = series
    .flatMap((s) =>
      s.values.map(
        (v, i) =>
          `<circle class="chart-hit" cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(
            1
          )}" r="10"><title>${escapeHtml(points[i])} ${escapeHtml(
            s.label
          )} ${v}건</title></circle>`
      )
    )
    .join("");

  canvas.innerHTML = `<svg class="chart-svg" viewBox="0 0 ${W} ${H}" focusable="false">${grid}${lines}${heads}${hits}</svg>`;

  // 눈으로 읽는 그래프라 읽어주는 화면에는 값을 문장으로 남깁니다.
  canvas.setAttribute(
    "aria-label",
    `${points[0]}부터 ${points[last]}까지 주별 이용 건수. ` +
      series
        .map(
          (s) =>
            `${s.label} ${points[0]} ${s.values[0]}건에서 ${points[last]} ${s.values[last]}건`
        )
        .join(". ")
  );

  // 눈금이 촘촘해 날짜를 다 적으면 겹칩니다. 몇 곳만 남깁니다.
  const every = Math.ceil(n / 5);
  axis.innerHTML = points
    .map((p, i) =>
      i % every === 0 || i === last
        ? `<span class="chart-tick" style="left:${((x(i) / W) * 100).toFixed(
            2
          )}%">${escapeHtml(p)}</span>`
        : ""
    )
    .join("");

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // 선이 왼쪽부터 그려지는 단 한 번의 도입 연출입니다.
  const paths = [...canvas.querySelectorAll(".chart-line")];
  const dots = [...canvas.querySelectorAll(".chart-dot")];

  if (reduced) {
    chart.classList.add("no-motion");
    dots.forEach((dot) => (dot.style.opacity = "1"));
  } else {
    paths.forEach((path, i) => {
      const len = path.getTotalLength();
      path.style.strokeDasharray = len;
      path.style.strokeDashoffset = len;
      path.style.transitionDelay = i * 180 + "ms";
    });
    dots.forEach((dot, i) => (dot.style.transitionDelay = 1400 + i * 180 + "ms"));

    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        paths.forEach((path) => (path.style.strokeDashoffset = "0"));
        dots.forEach((dot) => (dot.style.opacity = "1"));
      })
    );
  }

  series.forEach((s) => {
    const diff = s.values[last] - s.values[last - 1];
    countUp(s.el.querySelector("[data-now]"), s.values[last], reduced);
    s.el.querySelector("[data-delta]").textContent =
      diff === 0
        ? "전주와 같음"
        : `전주 대비 ${diff > 0 ? "+" : "−"}${Math.abs(diff)}`;
  });

  const total = series.reduce(
    (sum, s) => sum + s.values.reduce((a, b) => a + b, 0),
    0
  );
  countUp(chart.querySelector("[data-chart-total]"), total, reduced);
  chart.querySelector("[data-chart-step]").textContent =
    step.toLocaleString("ko-KR");
}

function countUp(el, value, reduced) {
  if (!el) return;
  if (reduced) {
    el.textContent = value.toLocaleString("ko-KR");
    return;
  }
  const duration = 900;
  const start = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = Math.round(value * eased).toLocaleString("ko-KR");
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/* ---------- Heinrich ratio field ---------- */

function initRatioField() {
  const field = document.querySelector("[data-ratio]");
  if (!field) return;

  // 300 : 29 : 1 — 하인리히 비율을 실제 개수만큼 그립니다.
  const marks = [
    ...Array(300).fill(""),
    ...Array(29).fill("minor"),
    "major",
  ];
  field.innerHTML = marks.map((c) => `<i class="${c}"></i>`).join("");
}

/* ---------- pages not built yet ---------- */

function initPending() {
  document.addEventListener("click", (e) => {
    const link = e.target.closest("[data-soon]");
    if (!link) return;
    e.preventDefault();
    toast("이 페이지는 아직 준비 중입니다.");
  });
}

/* ---------- boot ---------- */

document.addEventListener("DOMContentLoaded", () => {
  fillBrandText();
  renderHeaderEnd();
  renderMobileFoot();
  initMobileMenu();
  initSignOut();
  initUsageChart();
  initRatioField();
  initPending();
});