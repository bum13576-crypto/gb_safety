/* ============================================================
   안전본부 — 허가서 한 장 그리기 (종이 양식과 같은 배치)

   permit.html(허가서 보기 · 인쇄)과 sign.html(업체 책임자 서명)이 같이 씁니다.
   같은 그림을 두 군데 복사해 두면 한쪽만 고쳐져 어긋나므로 여기 한 곳에만 둡니다.

   ★ 체크 항목 문구는 permit.html의 작성 양식(#permit-form)에만 있습니다.
     그래서 그릴 때 그 양식을 같이 넘겨받아 거기서 글자를 읽습니다.
   ============================================================ */

const PERMIT_SHEET = (function () {
  "use strict";

  const $ = (s, root) => (root || document).querySelector(s);
  const $$ = (s, root) => Array.prototype.slice.call((root || document).querySelectorAll(s));

  function text(el) {
    return el ? el.textContent.replace(/\s+/g, " ").trim() : "";
  }

  function kindLabel(input) {
    return text(input.closest("label"));
  }

  function groupTitle(g) {
    return text($(".checkgroup-title", g));
  }

  // 제출 서류 중 목록에 없는 것은 이 말머리를 붙여 한 줄로 적습니다.
  const PAPER_ETC = "[그 밖의 서류] ";

  /* 시트에 적힌 제출 서류 글자.
     shortcut: 2026-12-17 서류 이름을 "작업계획서 (굴착, 중장비 작업)" → "(굴착 · 중장비 작업)"으로 바꿨습니다(사용자 지정).
     그 전에 저장된 허가서도 체크가 맞게 옛 이름을 새 이름으로 읽습니다. 옛 허가서가 다 정리되면 지워도 됩니다. */
  function papersOf(r) {
    return String(r.papers || "").replace(/작업계획서 \(굴착, 중장비 작업\)/g, "작업계획서 (굴착 · 중장비 작업)");
  }

  // 체크한 서류 이름들. 묶음 이름을 떼고 겹치는 것을 하나로 칩니다.
  function paperNameList(r) {
    const names = papersOf(r)
      .split("\n")
      .map((l) => l.replace(/^\[[^\]]*\]\s*/, "").trim())
      .filter(Boolean);
    return names.filter((n, i) => names.indexOf(n) === i);
  }

  const WEEK = "일월화수목금토";

  function dateParts(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
    if (!m) return null;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return { y: m[1], m: Number(m[2]), d: Number(m[3]), w: WEEK.charAt(d.getDay()) };
  }

  function shortDate(iso) {
    const p = dateParts(iso);
    return p ? p.y.slice(2) + "." + pad(p.m) + "." + pad(p.d) + "(" + p.w + ")" : "";
  }

  function longDate(iso) {
    const p = dateParts(iso);
    return p
      ? p.y + " 년 " + p.m + " 월 " + p.d + " 일 (" + p.w + ")"
      : "&nbsp;&nbsp;&nbsp;&nbsp; 년 &nbsp;&nbsp; 월 &nbsp;&nbsp; 일";
  }

  /* r     허가서 한 줄(구글 시트에서 내려온 것)
     form  permit.html의 작성 양식. 체크 항목 문구를 여기서 읽습니다
     stamp 허가서 위에 붉게 띄울 안내. 빈 글자면 띄우지 않습니다 */
  function html(r, form, stamp) {
    const esc = escapeHtml;
    const box = (on) => '<span class="pw-box' + (on ? " on" : "") + '">' + (on ? "✓" : "") + "</span>";

    const kinds = String(r.kinds || "").split(", ");
    const kindCells = $$('input[name="kind"]', form)
      .map((i) => {
        const label = kindLabel(i);
        const shown = label === "기타" ? "기타( " + esc(r.kindEtc || "") + " )" : esc(label);
        return '<span class="pw-chk">' + box(kinds.indexOf(label) !== -1) + "<span>" + shown + "</span></span>";
      })
      .join("");

    const lines = String(r.checks || "").split("\n");
    const groups = $$("[data-group]", form)
      .map((g) => {
        const title = groupTitle(g);
        const items = $$("input", g)
          .map((i, n) => {
            const label = kindLabel(i);
            const on = lines.indexOf("[" + title + "] " + label) !== -1;
            return "<li><span>" + (n + 1) + ". " + esc(label) + "</span>" + box(on) + "</li>";
          })
          .join("");
        return '<div class="pw-group"><p>[ ' + esc(title) + " ]</p><ol>" + items + "</ol></div>";
      })
      .join("");

    const extra = $$("[data-extra] li", form).map((li) => "▶" + esc(text(li)));

    // 결재 칸 하나: 직함 / 서명(서명이 없는 옛 계정은 이름) / 결재한 날(26.12.16). 아직 안 했으면 날짜 자리는 비워 둡니다.
    const sign = (label, name, sig, at) =>
      '<td class="pw-sign"><span>' + label + "</span><b>" + (SIG.svg(sig) || esc(name || "")) + "</b>" +
      "<small>" + esc(String(at || "").slice(2, 10).replace(/-/g, ".")) + "</small></td>";

    // 엑셀 양식처럼 이름은 칸 가운데, (인)은 오른쪽 끝. 서명은 (인) 위에 겹쳐 찍습니다.
    const seal = (name, sig) =>
      '<div class="pw-seal"><span>' + esc(name || "") + '</span><span class="pw-in">(인)' + SIG.svg(sig) + "</span></div>";

    // 제출 서류 네 가지. 작성 화면의 체크 목록을 그대로 읽어 옵니다.
    const paperLines = String(r.papers || "").split("\n");
    const paperNames = paperNameList(r);
    const paperEtc = (paperLines.filter((l) => l.indexOf(PAPER_ETC) === 0)[0] || "").slice(PAPER_ETC.length);
    const paperLabels = $$("[data-paper] input", form).map(kindLabel);
    const paper = (n) => {
      const label = paperLabels[n] || "";
      return '<td class="pw-paper">' + (label ? '<span class="pw-chk">' + box(paperNames.indexOf(label) !== -1) + "<span>" + esc(label) + "</span></span>" : "") + "</td>";
    };

    return (
      (stamp ? '<p class="pw-stamp">' + esc(stamp) + "</p>" : "") +
      '<div class="pw-sheet">' +
      '<table class="pw-t pw-head"><colgroup><col /><col style="width:5%" />' +
      '<col style="width:13%" /><col style="width:13%" /><col style="width:13%" /></colgroup>' +
      '<tr><th class="pw-title">안전작업 계획(허가)서</th>' +
      '<td class="pw-sign-h">결<br />재</td>' +
      sign("작성자", r.authorName || r.manager, r.authorSig, r.createdAt) +
      sign("안전관리자", r.safetyName, r.safetySig, r.safetyAt) +
      sign("안전팀장", r.leaderName, r.leaderSig, r.leaderAt) +
      "</tr></table>" +

      '<div class="pw-kinds">' + kindCells + "</div>" +

      '<table class="pw-t pw-center"><colgroup><col style="width:17%" /><col style="width:35%" /><col style="width:17%" /><col /></colgroup>' +
      "<tr><th>관리 부서</th><td>" + esc(r.dept || "") + "</td>" +
      '<th rowspan="2">안전관리자</th><td rowspan="2">' +
      seal(r.safetyAt ? r.safetyName : "", r.safetyAt ? r.safetySig : "") + "</td></tr>" +
      "<tr><th>담당자 / 연락처</th><td>" + esc(r.manager || "") + " &nbsp;/&nbsp; " + esc(r.managerTel || "") + "</td></tr></table>" +

      '<table class="pw-t pw-center"><colgroup><col style="width:17%" /><col style="width:35%" /><col style="width:17%" /><col /></colgroup>' +
      "<tr><th>공 사 명</th><td>" + esc(r.project || "") + "</td><th>업체 대표</th><td>" + esc(r.vendorCeo || "") + "</td></tr>" +
      '<tr class="pw-dash"><th rowspan="2">업 체 명</th><td rowspan="2">' + esc(r.vendor || "") + "</td>" +
      // 업체 책임자는 서명 링크(sign.html)로 서명합니다. 아직 안 했으면 인쇄한 뒤 (인)에 직접 서명합니다.
      "<th>안전/작업 책임자</th><td>" + seal(r.chief, r.chiefSig) + "</td></tr>" +
      "<tr><th>연락처</th><td>" + esc(r.chiefTel || "") + "</td></tr>" +
      "<tr><th>작 업 기 간</th><td>" + esc(shortDate(r.from)) + " &nbsp;~&nbsp; " + esc(shortDate(r.to)) + "</td>" +
      '<th>작 업 인 원</th><td>' + esc(r.workers || "") + " 명</td></tr></table>" +

      // 엑셀 양식처럼 오른쪽에 제출 서류 칸을 둡니다 (작업 내용이 세 줄을 차지).
      '<table class="pw-t"><colgroup><col style="width:17%" /><col /><col style="width:30%" /></colgroup>' +
      '<tr><th colspan="2" class="pw-sec">작업장소 및 반입장비</th><th class="pw-sec">제출 서류</th></tr>' +
      '<tr><td class="pw-sub">[ 작업 장소 ]</td><td>' + esc(r.place || "") + "</td>" + paper(0) + "</tr>" +
      '<tr><td class="pw-sub" rowspan="3">[ 작업 내용 ]</td><td rowspan="3" class="pw-content">' + esc(r.content || "") + "</td>" + paper(1) + "</tr>" +
      "<tr>" + paper(2) + "</tr><tr>" + paper(3) + "</tr>" +
      '<tr><td class="pw-sub">[ 기계·기구,장비 ]</td><td>' + esc(r.equip || "") + "</td>" +
      '<td class="pw-paper-note">※ 해당 서류는 작업 전 허가서와 함께 제출</td></tr></table>' +

      '<div class="pw-checkwrap"><p class="pw-sec">안전조치 이행 계획사항</p>' +
      '<div class="pw-checks">' + groups + "</div></div>" +

      '<table class="pw-t pw-mid"><colgroup><col style="width:17%" /><col /><col /></colgroup>' +
      '<tr><td class="pw-sub" rowspan="2">기타 안전작업<br />확인 사항</td><td>' + (extra[0] || "") + "</td><td>" + (extra[1] || "") + "</td></tr>" +
      "<tr><td>" + (extra[2] || "") + "</td><td>" + (extra[3] || "") + "</td></tr></table>" +

      '<table class="pw-t pw-end"><colgroup><col /><col style="width:34%" /></colgroup>' +
      '<tr><td class="pw-ok"><strong>상기 작업을 허가(승인)합니다.</strong>' +
      "<p>※ 작업계획서는 작업 전 시공업체 대표가 직접 작성 후, 작업 해당팀장 확인 날인 후 주관부서에서 최종 점검결과에 대하여 작업을 허가하는 절차입니다.</p>" +
      "<p>※ 작업 허가서를 공사장 입구 입간판에 공지 후 진행하시기 바랍니다.</p></td>" +
      '<td class="pw-date">' + longDate(r.leaderAt) + "</td></tr></table>" +

      '<p class="pw-foot"><span>' + esc(r.no || "") + " · " + esc(r.companyName || "") +
      (paperEtc ? " · 그 밖의 서류: " + esc(paperEtc) : "") + "</span>" +
      '<img src="assets/logo-yh.png" alt="YEONG HWA METAL CO., LTD." /></p>' +
      "</div>"
    );
  }

  /* 인쇄 직전에 A4 한 장(여백 10mm 안쪽 190×275mm)에 들어가는지 재고, 넘치면 그만큼 줄입니다.
     작업 내용이 길면 세로가 늘어나기 때문입니다. Ctrl+P로 인쇄해도 같이 돕니다.
     인쇄 대상은 .pw-page 안의 허가서입니다(서명 화면의 작은 미리보기는 .pw-page가 아닙니다). */
  const MM = 96 / 25.4; // 화면 1mm = 3.78px
  window.addEventListener("beforeprint", () => {
    // 이수자 명단 쪽도 190mm로 맞춥니다. 하나라도 794px(210mm)로 남으면 크롬이 모든 쪽을 90%로 줄여 아래가 빕니다.
    $$(".pw-page .pw-sheet").forEach((s) => s.classList.add("pw-printing"));
    const sheet = $(".pw-page .pw-sheet");
    if (!sheet) return;
    sheet.style.zoom = "";
    const stamp = $(".pw-page .pw-stamp");
    const room = 275 * MM - (stamp ? stamp.offsetHeight + 12 : 0);
    const scale = Math.min(1, (190 * MM) / sheet.scrollWidth, room / sheet.offsetHeight);
    if (scale < 1) sheet.style.zoom = String(Math.floor(scale * 1000) / 1000);
  });
  window.addEventListener("afterprint", () => {
    $$(".pw-page .pw-sheet").forEach((s) => {
      s.classList.remove("pw-printing");
      s.style.zoom = "";
    });
  });

  /* sign.html · edu.html의 작은 허가서 그림 ------------------------------ */

  // 체크 항목 문구가 permit.html에만 있어서 그 파일을 읽어 와 양식만 꺼냅니다.
  // shortcut: 이 PC 파일로 열면 브라우저가 막아서 null이 옵니다(부르는 쪽이 글자 요약으로 대신). 인터넷 주소에서는 됩니다.
  function loadForm() {
    return fetch("permit.html", { cache: "no-cache" }) // 저장해 둔 옛 양식 말고 지금 것을 받습니다
      .then((res) => (res.ok ? res.text() : ""))
      .then((t) => new DOMParser().parseFromString(t, "text/html").querySelector("#permit-form"))
      .catch(() => null);
  }

  // 허가서(A4 폭 794px)를 미리보기 칸 폭에 맞게 줄입니다. 화면에 나온 뒤에야 폭을 잴 수 있습니다.
  function fit(box, inner) {
    if (box.hidden || !box.clientWidth) return;
    inner.style.transform = "";
    const k = box.clientWidth / inner.scrollWidth;
    inner.style.transform = "scale(" + k + ")";
    box.style.height = Math.ceil(inner.offsetHeight * k) + "px";
  }

  return {
    html: html,
    text: text,
    kindLabel: kindLabel,
    groupTitle: groupTitle,
    PAPER_ETC: PAPER_ETC,
    papersOf: papersOf,
    loadForm: loadForm,
    fit: fit,
  };
})();
