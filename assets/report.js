/* ============================================================
   안전신문고 접수 폼

   유형에 따라 필요한 항목만 보여줍니다.
   안전개선제안은 아직 일어나지 않은 일이므로
   재해 유형·발생일시·위험등급을 묻지 않습니다.
   ============================================================ */

(function () {
  const form = document.getElementById("report-form");
  if (!form) return;

  const TYPES = ["near", "fac", "sug"];
  const PREFIX = { near: "NM", fac: "FC", sug: "SG" };

  /* ---------- 어느 기업의 신고인가 ----------

     세 군데에서 찾습니다.
     1) 주소 뒤 ?c=YH1  — 첫 화면에서 "익명으로 신고"를 눌러 들어온 경우
     2) 로그인한 계정의 소속 기업
     3) 첫 화면에서 골라 이 PC에 기억해 둔 기업
     셋 다 없으면 어디로 보낼지 알 수 없으므로 첫 화면으로 돌려보냅니다. */

  const COMPANY = findCompany();
  if (!COMPANY) {
    location.replace(GATE_PAGE);
    return;
  }
  showCompanyName();

  // 내 신고 이력은 로그인해야 열리므로 익명 신고자에게는 단추를 보이지 않습니다.
  const historyLink = document.querySelector("[data-history-link]");
  if (historyLink) historyLink.hidden = !AUTH.me();

  // 익명 신고자는 기업 홈에 못 들어갑니다. 빵부스러기의 "홈"을 첫 화면으로 바꿉니다.
  if (!AUTH.me()) {
    const crumb = document.querySelector(".breadcrumb a");
    if (crumb) crumb.href = GATE_PAGE;
  }

  function findCompany() {
    const param = (new URLSearchParams(location.search).get("c") || "").trim();
    const me = AUTH.me();
    const saved = AUTH.company();

    const code = param || (me && me.company) || (saved && saved.code) || "";
    if (!code) return null;

    let name = "";
    if (saved && saved.code === code) name = saved.name;
    else if (me && me.company === code) name = me.companyName;

    return { code: code, name: name };
  }

  function showCompanyName() {
    const box = document.querySelector("[data-company-name]");
    if (!box) return;

    if (COMPANY.name) {
      box.textContent = COMPANY.name;
      return;
    }
    // 이름을 모르면 코드만 먼저 보여주고 구글에 물어봅니다.
    box.textContent = COMPANY.code;
    AUTH.call({ action: "companies" }, function (res) {
      if (!res.ok) return;
      const hit = (res.rows || []).filter((c) => c.code === COMPANY.code)[0];
      if (!hit) return;
      COMPANY.name = hit.name;
      box.textContent = hit.name;
      AUTH.setCompany({ code: hit.code, name: hit.name });
    });
  }

  const PLACEHOLDER = {
    near: "예) 3번 라인 컨베이어 점검 중 안전커버가 열린 상태로 설비가 돌아가고 있었습니다. 손을 넣기 직전에 동료가 불러서 멈췄습니다.",
    fac: "예) 도장동 2층 계단 난간이 흔들립니다. 손으로 밀면 5cm 정도 움직입니다.",
    sug: "예) 야간 교대 시간에 주차장 통로가 어둡습니다. 센서등을 달면 좋겠습니다.",
  };

  const formView = document.querySelector("[data-form-view]");
  const receiptView = document.querySelector("[data-receipt-view]");
  const anon = form.querySelector("#anon");
  const reporterFields = form.querySelector("[data-reporter-fields]");
  const anonNote = form.querySelector("[data-anon-note]");
  const situation = form.querySelector("#situation");
  const counter = form.querySelector("[data-count]");
  const dateLabel = form.querySelector("[data-date-label]");

  let files = [];

  /* ---------- 유형 ---------- */

  function currentType() {
    return checked("rtype");
  }

  function syncType() {
    const type = currentType();

    document.querySelectorAll("[data-when]").forEach((el) => {
      const show = !!type && el.dataset.when.split(" ").includes(type);
      el.hidden = !show;
      if (!show) {
        el.querySelectorAll("[aria-invalid]").forEach((i) => clearError(i));
        el.querySelectorAll(".field-error.show").forEach((e) =>
          e.classList.remove("show")
        );
      }
    });

    dateLabel.textContent = type === "fac" ? "발견일" : "발생일";
    situation.placeholder = PLACEHOLDER[type || "near"];
    updateSteps();
  }

  form.querySelectorAll('input[name="rtype"]').forEach((el) =>
    el.addEventListener("change", () => {
      clearGroupError("rtype");
      // 아차사고용과 시설개선용 항목이 다르므로 고른 위험 유형은 초기화합니다.
      form.querySelectorAll('input[name="hazard"]').forEach((h) => {
        h.checked = false;
        h.dataset.was = "0";
      });
      clearGroupError("hazard");
      syncType();
    })
  );

  /* ---------- 초기값 ---------- */

  function prefill() {
    const date = form.querySelector("#date");
    date.value = todayISO();
    date.max = todayISO();
    form.querySelector("#time").value = nowTime();

    // 로그인해서 들어왔으면 아는 만큼 미리 채워 둡니다.
    const user = AUTH.me();
    if (user) {
      form.querySelector("#reporter-name").value = user.name || "";
      if (user.tel) form.querySelector("#reporter-tel").value = user.tel;
    }
    syncAnon();
  }

  // 푸터나 외부 링크에서 유형을 지정해 들어올 수 있습니다.
  function applyPresetType() {
    const preset = new URLSearchParams(location.search).get("type");
    if (!TYPES.includes(preset)) return;
    const el = form.querySelector(`input[name="rtype"][value="${preset}"]`);
    if (el) el.checked = true;
  }

  /* ---------- 익명 전환 ---------- */

  function syncAnon() {
    const on = anon.checked;
    reporterFields.hidden = on;
    anonNote.textContent = on
      ? "이름과 소속을 남기지 않습니다. 처리 결과는 접수번호로만 확인할 수 있고, 담당자가 추가로 물어볼 수 없습니다."
      : "이름을 남기면 담당자가 상황을 더 물어볼 수 있어 조치가 정확해집니다. 신고자 정보는 사업장 안전관리자만 열람합니다.";
    if (on) {
      reporterFields.querySelectorAll("input").forEach((el) => clearError(el));
    }
    updateSteps();
  }

  anon.addEventListener("change", syncAnon);

  /* ---------- 글자 수 ---------- */

  situation.addEventListener("input", () => {
    counter.textContent = situation.value.length.toLocaleString("ko-KR");
    clearError(situation);
    updateSteps();
  });

  /* ---------- 사진 첨부 ---------- */

  const dropzone = form.querySelector("[data-dropzone]");
  const fileInput = form.querySelector("[data-fileinput]");
  const fileList = form.querySelector("[data-filelist]");

  const MAX_FILES = 5;
  const MAX_BYTES = 10 * 1024 * 1024;

  dropzone.addEventListener("click", () => fileInput.click());
  dropzone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      fileInput.click();
    }
  });

  ["dragenter", "dragover"].forEach((type) =>
    dropzone.addEventListener(type, (e) => {
      e.preventDefault();
      dropzone.classList.add("dragover");
    })
  );

  ["dragleave", "drop"].forEach((type) =>
    dropzone.addEventListener(type, (e) => {
      e.preventDefault();
      dropzone.classList.remove("dragover");
    })
  );

  dropzone.addEventListener("drop", (e) => addFiles(e.dataTransfer.files));
  fileInput.addEventListener("change", () => {
    addFiles(fileInput.files);
    fileInput.value = "";
  });

  function addFiles(incoming) {
    for (const file of incoming) {
      if (files.length >= MAX_FILES) {
        toast(`사진은 ${MAX_FILES}장까지 첨부할 수 있습니다.`);
        break;
      }
      if (!file.type.startsWith("image/")) {
        toast(`${file.name}은 이미지 파일이 아닙니다.`);
        continue;
      }
      if (file.size > MAX_BYTES) {
        toast(`${file.name}은 10MB를 넘습니다.`);
        continue;
      }
      files.push(file);
    }
    renderFiles();
  }

  function renderFiles() {
    fileList.innerHTML = files
      .map(
        (file, i) => `
      <div class="fileitem">
        <span class="fileitem-name">${escapeHtml(file.name)}</span>
        <span class="fileitem-size">${formatSize(file.size)}</span>
        <button type="button" data-remove="${i}" aria-label="${escapeHtml(
          file.name
        )}">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
            <path d="M3.5 3.5l7 7M10.5 3.5l-7 7" stroke-linecap="round"/>
          </svg>
        </button>
      </div>`
      )
      .join("");
  }

  fileList.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-remove]");
    if (!btn) return;
    files.splice(Number(btn.dataset.remove), 1);
    renderFiles();
  });

  function formatSize(bytes) {
    return bytes < 1024 * 1024
      ? Math.round(bytes / 1024) + "KB"
      : (bytes / 1024 / 1024).toFixed(1) + "MB";
  }

  /* ---------- 작성 단계 표시 ---------- */

  const stepItems = document.querySelectorAll("[data-steps] li");

  function blockDone(n) {
    const type = currentType();
    // 신고 유형과 위험 유형은 둘 다 "무엇을 알리는가"라서 1단계로 함께 봅니다.
    if (n === 0) return !!type && (type === "sug" || !!checked("hazard"));
    if (n === 1) return situation.value.trim().length > 0;
    if (n === 2)
      return (
        !!form.querySelector("#building").value ||
        !!form.querySelector("#spot").value.trim()
      );
    if (n === 3) return type === "sug" || !!checked("grade");
    if (n === 4)
      return (
        anon.checked ||
        ["#reporter-team", "#reporter-name", "#reporter-tel"].some(
          (sel) => form.querySelector(sel).value.trim() !== ""
        )
      );
    return false;
  }

  // 단계 표시는 입력됨 / 미입력 두 가지뿐입니다.
  function updateSteps() {
    stepItems.forEach((li) => {
      li.classList.toggle("done", blockDone(Number(li.dataset.step)));
    });
  }

  form.addEventListener("change", updateSteps);
  form.addEventListener("input", updateSteps);

  /* ---------- 검증 ---------- */

  function checked(name) {
    const el = form.querySelector(`input[name="${name}"]:checked`);
    return el ? el.value : null;
  }

  // 위험 유형은 아차사고용과 시설개선용 두 벌이라 오류칸도 둘입니다.
  function setGroupError(name, message) {
    form.querySelectorAll(`[data-error-for="${name}"]`).forEach((box) => {
      box.textContent = message;
      box.classList.add("show");
    });
  }

  function clearGroupError(name) {
    form
      .querySelectorAll(`[data-error-for="${name}"]`)
      .forEach((box) => box.classList.remove("show"));
  }

  // 라디오는 원래 해제가 안 되므로, 고른 것을 다시 누르면 풀리도록 합니다.
  function makeDeselectable(name) {
    form.querySelectorAll(`input[name="${name}"]`).forEach((el) => {
      const arm = () => (el.dataset.was = el.checked ? "1" : "0");
      const label = el.closest("label");
      label.addEventListener("mousedown", arm);
      label.addEventListener("keydown", (e) => {
        if (e.key === " ") arm();
      });
      el.addEventListener("click", () => {
        if (el.dataset.was !== "1") return;
        el.checked = false;
        el.dataset.was = "0";
        el.dispatchEvent(new Event("change", { bubbles: true }));
      });
    });
  }

  makeDeselectable("hazard");
  makeDeselectable("grade");

  form.querySelectorAll('input[name="hazard"]').forEach((el) =>
    el.addEventListener("change", () => clearGroupError("hazard"))
  );
  form.querySelectorAll('input[name="grade"]').forEach((el) =>
    el.addEventListener("change", () => clearGroupError("grade"))
  );

  ["#building", "#date"].forEach((sel) => {
    const el = form.querySelector(sel);
    el.addEventListener("input", () => clearError(el));
    el.addEventListener("change", () => clearError(el));
  });

  function markError(input, message) {
    input.setAttribute("aria-invalid", "true");
    const box = input.closest(".field")?.querySelector(".field-error");
    if (box) {
      box.textContent = message;
      box.classList.add("show");
    }
  }

  function validate() {
    const problems = [];
    const type = currentType();

    if (!type) {
      setGroupError("rtype", "무엇을 알리려는지 골라주세요.");
      problems.push(form.querySelector(".typegrid"));
      return problems; // 유형을 골라야 나머지 항목이 정해집니다.
    }

    if (type !== "sug" && !checked("hazard")) {
      setGroupError("hazard", "어떤 위험이었는지 하나 골라주세요.");
      problems.push(form.querySelector(".choice-grid"));
    }

    if (!situation.value.trim()) {
      markError(situation, "내용을 적어주세요. 짧아도 괜찮습니다.");
      problems.push(situation);
    }

    if (type !== "sug") {
      // 장소와 발생일은 선택이지만, 미래 날짜는 입력 실수이므로 막습니다.
      const date = form.querySelector("#date");
      if (date.value && date.value > todayISO()) {
        markError(date, "오늘보다 뒤일 수 없습니다.");
        problems.push(date);
      }

      if (!checked("grade")) {
        setGroupError("grade", "얼마나 급한 상황인지 골라주세요.");
        problems.push(form.querySelector(".grade-list"));
      }
    }

    return problems;
  }

  /* ---------- 시트로 보낼 내용 만들기 ---------- */

  /* 시트에는 near·fac 같은 코드 대신 화면에 보이던 한글 그대로 넣습니다.
     문구를 HTML에서 읽어오므로, 항목 이름을 고쳐도 시트가 따라옵니다.
     사전을 따로 두면 한쪽만 고쳐져 어긋납니다. */

  function pickedTypeLabel() {
    const el = form.querySelector('input[name="rtype"]:checked');
    if (!el) return "";
    return text(el.closest("label").querySelector("strong"));
  }

  function pickedHazardLabel() {
    const el = form.querySelector('input[name="hazard"]:checked');
    if (!el) return "";
    return text(el.closest("label").querySelector(".choice-box").lastElementChild);
  }

  function pickedBuildingLabel() {
    const el = form.querySelector("#building");
    // 첫 번째 항목은 "공장동을 선택하세요"라서 고른 것으로 치지 않습니다.
    return el.selectedIndex > 0 ? text(el.options[el.selectedIndex]) : "";
  }

  function text(el) {
    return el ? el.textContent.replace(/\s+/g, " ").trim() : "";
  }

  function sheetPayload(record) {
    return {
      // 어느 기업 신고인지가 첫 칸입니다. 이 값으로 관리자마다 보이는 줄이 갈립니다.
      company: COMPANY.code,
      submittedAt: record.submittedAt,
      no: record.no,
      type: pickedTypeLabel(),
      hazard: pickedHazardLabel(),
      situation: record.situation,
      photos: record.photos,
      building: pickedBuildingLabel(),
      floor: record.floor,
      spot: record.spot,
      date: record.date || "",
      time: record.time || "",
      grade: record.grade || "",
      suggestion: record.suggestion,
      anon: record.anon ? "익명" : "실명",
      reporterTeam: record.reporter ? record.reporter.team : "",
      reporterName: record.reporter ? record.reporter.name : "",
      reporterTel: record.reporter ? record.reporter.tel : "",
      status: record.status,
      // 로그인한 사람이 실명으로 낸 신고에만 계정ID를 붙입니다.
      // 이 값이 있어야 "내 신고 이력"에 나옵니다. 익명이면 비워 둡니다.
      reporterUid: record.anon || !AUTH.me() ? "" : AUTH.me().uid,
    };
  }

  /* ---------- 제출 ---------- */

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const problems = validate();

    if (problems.length) {
      problems[0].scrollIntoView({ block: "center", behavior: "smooth" });
      if (problems[0].focus) problems[0].focus({ preventScroll: true });
      toast(`입력하지 않은 항목이 ${problems.length}개 있습니다.`);
      return;
    }

    const type = currentType();

    const record = {
      no: nextReceiptNo(type),
      type,
      hazard: type === "sug" ? null : checked("hazard"),
      situation: situation.value.trim(),
      suggestion: form.querySelector("#suggestion").value.trim(),
      building: form.querySelector("#building").value,
      floor: form.querySelector("#floor").value,
      spot: form.querySelector("#spot").value.trim(),
      date: type === "sug" ? null : form.querySelector("#date").value,
      time: type === "near" ? form.querySelector("#time").value : null,
      grade: type === "sug" ? null : checked("grade"),
      photos: files.length,
      anon: anon.checked,
      reporter: anon.checked
        ? null
        : {
            team: form.querySelector("#reporter-team").value.trim(),
            name: form.querySelector("#reporter-name").value.trim(),
            tel: form.querySelector("#reporter-tel").value.trim(),
          },
      status: "접수",
      submittedAt: new Date().toISOString(),
    };

    const reports = load(STORE.reports, []);
    reports.unshift(record);
    save(STORE.reports, reports);

    // 접수번호는 기다리지 않고 바로 보여줍니다. 전송은 뒤에서 끝냅니다.
    showReceipt(record);
    sendToSheet(sheetPayload(record), showSyncState);
  });

  // 구글로 갔는지 여부를 접수 화면에 한 줄로 알립니다.
  function showSyncState(ok) {
    const box = document.querySelector("[data-receipt-sync]");
    if (!box || ok === null) return;

    box.textContent = ok
      ? "접수 대장에 기록되었습니다."
      : "인터넷 연결이 끊겨 접수 대장에 기록되지 못했을 수 있습니다. 접수번호를 적어두시고 담당자에게 알려주세요.";
    box.classList.toggle("receipt-sync-fail", !ok);
    box.hidden = false;
  }

  /* 접수번호 생김새 —  YH1-NM-2026-0914-4712
       YH1  기업코드   번호만 봐도 어느 사업장인지 압니다
       NM   신고유형   아차사고 NM / 시설개선 FC / 안전개선제안 SG
       뒤 네 자리는 이 브라우저의 신고 순번이 아니라 시각과 무작위 수입니다.
       예전에는 순번이었는데, 신고가 한 시트에 모이면서 다른 PC끼리 같은
       번호가 나올 수 있게 되었습니다. 겹치면 처리 결과를 조회할 때
       엉뚱한 건이 잡힙니다. 순번으로 되돌리지 마세요. */
  function nextReceiptNo(type) {
    const d = new Date();
    const minutes = d.getHours() * 60 + d.getMinutes();
    const seq =
      pad(Math.floor(minutes / 15)) + pad(Math.floor(Math.random() * 100));
    return `${COMPANY.code}-${PREFIX[type]}-${d.getFullYear()}-${pad(
      d.getMonth() + 1
    )}${pad(d.getDate())}-${seq}`;
  }

  function showReceipt(record) {
    document.querySelector("[data-receipt-no]").textContent = record.no;

    document.querySelector("[data-receipt-sla]").textContent =
      record.type === "sug"
        ? "안전보건위원회 검토를 거쳐 채택 여부와 이유를 회신합니다."
        : record.grade === "A"
        ? "A등급으로 접수되어 안전관리자에게 함께 통보되었습니다. 오늘 중 현장을 확인합니다."
        : record.grade === "B"
        ? "2주 이내에 조치 계획과 결과를 회신합니다."
        : "다음 정기 위험성평가에 반영하고 결과를 회신합니다.";

    document.querySelector("[data-receipt-hint]").textContent = record.anon
      ? "익명으로 접수되어 이 번호가 처리 결과를 확인할 수 있는 유일한 방법입니다. 화면을 닫기 전에 적어두세요."
      : "이 번호로 처리 진행 상황을 확인할 수 있습니다. 결과는 등록된 연락처로도 안내됩니다.";

    formView.hidden = true;
    receiptView.hidden = false;
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  /* ---------- 초기화 ---------- */

  function resetAll() {
    files = [];
    renderFiles();
    counter.textContent = "0";
    form
      .querySelectorAll("[aria-invalid]")
      .forEach((el) => el.removeAttribute("aria-invalid"));
    form
      .querySelectorAll(".field-error.show")
      .forEach((el) => el.classList.remove("show"));
    prefill();
    syncType();
  }

  document.querySelector("[data-report-again]").addEventListener("click", () => {
    form.reset();
    resetAll();
    const sync = document.querySelector("[data-receipt-sync]");
    if (sync) sync.hidden = true;
    receiptView.hidden = true;
    formView.hidden = false;
    window.scrollTo({ top: 0, behavior: "auto" });
  });

  form.addEventListener("reset", () => {
    setTimeout(resetAll, 0);
  });

  /* 좁은 화면에서는 오른쪽 사이드가 폼 위로 통째로 올라갑니다.
     그러면 '접수 후에는'을 다 읽고 나서야 폼이 시작되고, 정작 다 쓰고 난
     뒤에는 접수 후 무슨 일이 생기는지가 화면 저 위에 있습니다.
     그래서 이 카드만 연락처 칸 아래, 제출 단추 위로 옮깁니다.
     (제출 줄의 윗 선이 그대로 구분선 역할을 합니다.)
     카드는 하나를 옮겨 쓰는 것이라 문구가 두 벌이 되지 않습니다. */
  function initFlowCard() {
    const card = document.querySelector("[data-flow-card]");
    const submit = form.querySelector(".form-submit");
    const aside = document.querySelector(".form-aside");
    if (!card || !submit || !aside) return;

    const narrow = window.matchMedia("(max-width: 900px)");
    const place = () => {
      if (narrow.matches) form.insertBefore(card, submit);
      else aside.appendChild(card);
    };

    place();
    // 옛 사파리는 addEventListener를 못 받습니다.
    if (narrow.addEventListener) narrow.addEventListener("change", place);
    else narrow.addListener(place);
  }

  /* ---------- 시작 ---------- */

  applyPresetType();
  prefill();
  syncType();
  initFlowCard();
})();
