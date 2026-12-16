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

  frame.addEventListener("load", () => {
    // 빈 iframe은 붙이는 순간에도 load가 한 번 뜹니다. 그걸 구글 답으로 착각하면
    // 아직 안 써진 시트를 읽게 됩니다. 구글 답은 다른 사이트라 주소를 읽으면 막힙니다.
    try {
      if (frame.contentWindow.location.href === "about:blank") return;
    } catch (e) {}
    finish(true);
  });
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
const ROLE_LABEL = { 메인: "ADMIN", 서브: "서버관리자", 관리자: "관리자", 근로자: "근로자" };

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

/* ---------- 팀장 권한 (manager.html · admin.html 계정 목록이 같이 씁니다) ---------- */

/* 팀장은 따로 된 구분이 아니라 "관리자 + 권한"입니다.
   서버관리자가 계정 목록에서 지정하고, 지정된 사람은 작업허가서를 최종 승인합니다. */
function permBadge(u) {
  return u.perm === "팀장" ? ' <span class="badge badge-coral">팀장</span>' : "";
}

function permButton(u) {
  if (u.role !== "관리자") return "";
  return (
    '<button class="btn btn-ghost btn-sm" type="button" data-perm>' +
    (u.perm === "팀장" ? "팀장 해제" : "팀장 지정") +
    "</button> "
  );
}

function togglePerm(u, done) {
  const next = u.perm === "팀장" ? "" : "팀장";
  const msg = next
    ? u.name + " 님에게 팀장 권한을 주시겠습니까?\n작업허가서를 최종 승인할 수 있게 됩니다."
    : u.name + " 님의 팀장 권한을 거두시겠습니까?";
  if (!confirm(msg)) return;

  AUTH.callAuth(
    { action: "setperm", uid: u.uid, perm: next },
    function (res) {
      if (!res.ok) return toast("처리하지 못했습니다. " + (res.error || ""));
      u.perm = res.perm;
      done();
      toast(u.name + " 님을 " + (res.perm ? "팀장으로 지정했습니다." : "팀장에서 해제했습니다."));
    },
    (m) => toast("처리하지 못했습니다. " + m)
  );
}

/* ---------- 구분 바꾸기: 근로자 ↔ 관리자 (두 관리 화면이 같이 씁니다) ----------
   구분 칸에 [근로자|관리자] 두 칸 단추를 두고, 지금 구분이 진하게 칠해집니다.
   다른 칸을 누르면 묻지 않고 바로 바뀝니다. 아이디·비밀번호는 그대로입니다.
   근로자·관리자가 아닌 계정(서버관리자)은 빈 글자를 돌려줍니다. */
/* 승인 대기 목록의 서명 칸. 근로자는 서명을 받지 않으므로 "-" */
function sigMark(a) {
  if (a.role === "근로자") return "-";
  return a.hasSig ? '<span class="badge badge-c">있음</span>' : '<span class="badge badge-a">없음</span>';
}

function roleSwitch(u) {
  if (u.role !== "근로자" && u.role !== "관리자") return "";
  const one = (r) =>
    '<button type="button" data-setrole="' + r + '"' +
    (u.role === r ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') +
    ">" + r + "</button>";
  return '<span class="role-switch" role="group" aria-label="구분">' + one("근로자") + one("관리자") + "</span>";
}

function changeRole(u, next, done) {
  if (!next || next === u.role) return;
  AUTH.callAuth(
    { action: "setrole", uid: u.uid, role: next },
    function (res) {
      if (!res.ok) return toast("처리하지 못했습니다. " + (res.error || ""));
      const hadLeader = u.perm === "팀장" && !res.perm;
      u.role = res.role;
      u.perm = res.perm;
      done();
      toast(u.name + " 님을 " + res.role + "(으)로 바꿨습니다." + (hadLeader ? " 팀장 권한도 해제했습니다." : ""));
    },
    (m) => toast("처리하지 못했습니다. " + m)
  );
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

  if (!user) {
    slot.innerHTML = `<a class="btn btn-secondary btn-block" href="${GATE_PAGE}">로그인</a>
       <a class="btn btn-primary btn-block" href="report.html">신고하기</a>`;
    return;
  }

  // 관리자에게는 마이페이지 위에 관리 화면으로 가는 칸이 하나 더 붙습니다.
  // 세 칸 모두 같은 모양(btn-ghost)이라 한 덩어리로 읽힙니다.
  // 한 칸만 다른 모양으로 바꾸지 마세요. 따로 노는 것처럼 보입니다.
  const back = adminHome(user);
  slot.innerHTML =
    `<p class="small muted">${escapeHtml(roleLabel(user.role))} · ${escapeHtml(
      user.name
    )} — ${escapeHtml(user.companyName || "")}</p>` +
    (back
      ? `<a class="btn btn-ghost btn-block" href="${back}">관리자 페이지</a>`
      : "") +
    `<button class="btn btn-ghost btn-block" data-mypage>마이페이지</button>
     <button class="btn btn-ghost btn-block" data-signout>로그아웃</button>`;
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

  function close() {
    sheet.classList.remove("open");
    toggle.setAttribute("aria-expanded", "false");
    document.body.style.overflow = "";
  }

  toggle.addEventListener("click", () => {
    const open = sheet.classList.toggle("open");
    toggle.setAttribute("aria-expanded", String(open));
    document.body.style.overflow = open ? "hidden" : "";
  });

  /* 메뉴 안에서 무엇을 누르든 창을 닫습니다. 링크만 닫게 해 두었더니
     마이페이지를 누르면 창이 열린 채로 남아 그 뒤에서 열렸습니다.
     아래 칸은 나중에 다시 그려지므로 각 단추가 아니라 여기서 한 번에 받습니다. */
  sheet.addEventListener("click", (e) => {
    if (e.target.closest("a, button")) close();
  });
}

/* ---------- 옆으로 넘기는 표 ---------- */

/* 관리자 화면의 표는 좁은 화면에 다 들어가지 않아 옆으로 밀어야 합니다.
   밀 수 있다는 표시가 없으면 오른쪽 끝 [처리] 칸이 있는 줄도 모릅니다.
   그래서 표 오른쪽 위에 작고 연한 화살표를 얹고, 끝까지 밀면 지웁니다.

   화살표는 표와 같이 흘러가면 안 되므로, 넘어가는 칸(.admin-tablewrap)
   바깥에 자리 잡을 상자를 하나 씌우고 그 모서리에 붙입니다.
   HTML 아홉 곳에 손대지 않도록 여기서 한 번에 씌웁니다. */
function initTableScroll() {
  const wraps = [...document.querySelectorAll(".admin-tablewrap")];
  if (!wraps.length) return;

  const ARROW =
    '<span class="tablescroll-hint" aria-hidden="true">' +
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7">' +
    '<path d="M6 3.5L10.5 8 6 12.5" stroke-linecap="round" stroke-linejoin="round" />' +
    "</svg></span>";

  wraps.forEach((wrap) => {
    if (wrap.parentElement.classList.contains("tablescroll")) return;
    const box = document.createElement("div");
    box.className = "tablescroll";
    wrap.parentNode.insertBefore(box, wrap);
    box.appendChild(wrap);
    box.insertAdjacentHTML("beforeend", ARROW);
    wrap.addEventListener("scroll", () => sync(wrap), { passive: true });
  });

  function sync(wrap) {
    const hint = wrap.parentElement.querySelector(".tablescroll-hint");
    if (!hint) return;
    // 4px은 손가락으로 끝까지 민 뒤 남는 소수점 오차를 넘기려는 여유입니다.
    const more = wrap.scrollWidth - wrap.clientWidth - wrap.scrollLeft > 4;
    if (hint.classList.contains("show") !== more) hint.classList.toggle("show", more);
  }

  const syncAll = () => wraps.forEach(sync);
  syncAll();
  window.addEventListener("resize", syncAll);

  /* 표의 줄은 시트에서 내려온 뒤에 그려지고, 탭을 바꾸면 숨어 있던 표가
     그때 나타납니다. 그 순간마다 다시 재야 하므로 화면 변화를 지켜봅니다.
     화살표를 붙이고 떼는 일은 값이 달라질 때만 하므로 되돌지 않습니다. */
  let timer = null;
  new MutationObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(syncAll, 60);
  }).observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["hidden", "class"],
  });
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
  // 실제 신고는 주당 몇 건 수준이라 4칸 단위로 올립니다. 예전처럼 20으로
  // 올리면 선이 전부 바닥에 깔려 붙습니다(지어낸 수를 쓰던 시절의 규칙).
  const peak = Math.max(...series.flatMap((s) => s.values));
  const top = Math.max(4, Math.ceil(peak / 4) * 4);
  const step = top / 4;

  // 선은 가로로 늘어나야 읽히므로 viewBox 비율을 고정하고 폭에 맞춰 줄입니다.
  const W = 620;
  const H = 120; // 왼쪽 숫자 카드 세 장과 키를 맞추려고 납작하게 줄였습니다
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
  initTableScroll();
  initPending();
});