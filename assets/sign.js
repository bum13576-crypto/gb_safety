/* ============================================================
   안전본부 — 외부업체 책임자 서명 (sign.html)

   작업허가서 작성자가 [업체 서명 받기]로 만든 링크를 문자로 받아 들어옵니다.
   주소에 허가번호(no)와 비밀 글자(k)가 있고, 구글 쪽이 그 둘이 맞는지만 봅니다.
   업체 책임자는 계정이 없으므로 로그인은 받지 않습니다.

   허가서는 목록 화면과 같은 그림(permit-sheet.js)으로 작게 보여 주고,
   누르면 크게 열어 PDF로 저장·인쇄할 수 있게 합니다.
   ============================================================ */

(function () {
  "use strict";

  const $ = (s) => document.querySelector(s);
  const q = new URLSearchParams(location.search);
  const no = q.get("no") || "";
  const key = q.get("k") || "";

  const state = $("[data-state]");
  const say = (msg) => {
    state.textContent = msg;
    state.hidden = false;
  };

  if (!no || !key) {
    say("링크가 올바르지 않습니다. 받은 문자의 링크를 다시 눌러 주세요.");
    return;
  }

  const pad = SIG.pad($("[data-sig]"));
  $("[data-sig-clear]").addEventListener("click", pad.clear);

  const day = (v) => String(v || "").slice(0, 10);
  let permit = null;
  let form = null; // permit.html의 작성 양식. 체크 항목 문구가 여기에만 있습니다.

  /* ---------- 허가서 그리기 ---------- */

  function draw() {
    if (!form) return drawSummary();
    $("[data-thumb-sheet]").innerHTML = PERMIT_SHEET.html(permit, form, "");
    $("[data-full-sheet]").innerHTML = PERMIT_SHEET.html(
      permit,
      form,
      permit.chiefSig ? "" : "아직 허가 전인 허가서입니다 · 업체 서명 → 안전관리자 허가 → 안전팀장 승인"
    );
    $("[data-thumb]").hidden = false;
    fitThumb();
  }

  // 허가서(A4 폭 794px)를 미리보기 칸 폭에 맞게 줄입니다.
  function fitThumb() {
    const box = $("[data-thumb]");
    const inner = $("[data-thumb-sheet]");
    if (box.hidden) return;
    inner.style.transform = "";
    const k = box.clientWidth / inner.scrollWidth;
    inner.style.transform = "scale(" + k + ")";
    box.style.height = Math.ceil(inner.offsetHeight * k) + "px";
  }
  window.addEventListener("resize", fitThumb);

  // 양식을 못 불러왔을 때(이 PC 파일로 연 경우 등) 글자로만 보여 줍니다.
  function drawSummary() {
    const p = permit;
    const rows = [
      ["기업", p.companyName],
      ["허가번호", p.no],
      ["공사명", p.project],
      ["업체명", p.vendor],
      ["안전/작업 책임자", p.chief],
      ["작업 종류", String(p.kinds || "").replace("기타", p.kindEtc ? "기타(" + p.kindEtc + ")" : "기타")],
      ["작업 기간", day(p.from) + " ~ " + day(p.to)],
      ["작업 장소", p.place],
      ["작업 내용", p.content],
      ["기계·기구·장비", p.equip],
    ].filter((r) => r[1]);
    $("[data-dl]").innerHTML = rows
      .map((r) => "<dt>" + escapeHtml(r[0]) + "</dt><dd>" + escapeHtml(r[1]) + "</dd>")
      .join("");
    $("[data-dl-wrap]").hidden = false;
  }

  /* ---------- 크게 보기 ---------- */

  const full = $("[data-full]");
  $("[data-thumb]").addEventListener("click", () => {
    full.hidden = false;
    document.body.style.overflow = "hidden"; // 뒤 화면이 같이 밀리지 않게
    full.scrollTop = 0;
  });
  $("[data-full-close]").addEventListener("click", () => {
    full.hidden = true;
    document.body.style.overflow = "";
  });
  $("[data-full-print]").addEventListener("click", () => window.print());

  /* ---------- 불러오기 ---------- */

  function show(p) {
    permit = p;
    draw();

    // 시트에는 "[화기 작업] 소화기 비치" 꼴로 한 줄씩 들어 있습니다.
    const checks = String(p.checks || "").split("\n").filter(Boolean);
    $("[data-checks]").innerHTML = checks.map((c) => "<li>" + escapeHtml(c) + "</li>").join("");
    $("[data-checks-wrap]").hidden = !checks.length;

    $("[data-body]").hidden = false;
    state.hidden = true;
    fitThumb(); // 화면에 나온 뒤에야 폭을 잴 수 있습니다

    if (p.signed) return done("이미 서명하셨습니다. (" + day(p.signedAt) + ") 감사합니다.");
    if (!p.open) return done("이미 안전관리자 검토가 끝났거나 반려된 허가서라 서명할 수 없습니다. 담당자에게 문의해 주세요.");
  }

  // 서명이 끝났거나 받을 수 없으면 서명 칸을 치우고 안내만 남깁니다.
  function done(msg) {
    $("[data-form]").hidden = true;
    say(msg);
    $("[data-body]").appendChild(state);
  }

  // 체크 항목 문구가 permit.html에만 있어서 그 파일을 읽어 와 양식만 꺼냅니다.
  // shortcut: 이 PC 파일로 열면 브라우저가 막아서 글자 요약으로 대신 보여 줍니다. 인터넷 주소에서는 됩니다.
  const formReady = fetch("permit.html")
    .then((res) => (res.ok ? res.text() : ""))
    .then((t) => (form = new DOMParser().parseFromString(t, "text/html").querySelector("#permit-form")))
    .catch(() => null);

  AUTH.call(
    { action: "chiefview", no: no, key: key },
    (res) => {
      if (!res.ok) return say(res.error || "불러오지 못했습니다.");
      formReady.then(() => show(res.permit));
    },
    (msg) => say(msg)
  );

  /* ---------- 서명 보내기 ---------- */

  const submit = $("[data-submit]");
  $("[data-form]").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!$("[data-agree]").checked) return toast("내용을 확인했다는 칸에 체크해 주세요.");
    const sig = pad.text();
    const problem = SIG.problem(sig);
    if (problem) return toast(problem);

    submit.disabled = true;
    submit.textContent = "보내는 중…";
    const back = () => {
      submit.disabled = false;
      submit.textContent = "서명 제출";
    };
    AUTH.call(
      { action: "chiefsign", no: no, key: key, sig: sig },
      (res) => {
        back();
        if (!res.ok) return toast(res.error || "서명을 보내지 못했습니다.");
        // 방금 한 서명을 허가서 (인) 자리에 바로 찍어 보여 줍니다.
        permit.chiefSig = sig;
        draw();
        done("서명이 접수되었습니다. 감사합니다. 이 창은 닫으셔도 됩니다.");
      },
      (msg) => {
        back();
        toast("서명을 보내지 못했습니다. " + msg);
      }
    );
  });
})();
