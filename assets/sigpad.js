/* ============================================================
   안전본부 — 서명

   서명을 그리는 칸(가입 신청 · 마이페이지)과 결재 칸에 찍는 그림
   (작업허가 인쇄본)이 같이 씁니다.

   그림 파일 대신 점 좌표를 글자로 다룹니다.
   "x.y_x.y~다음 획" 꼴이고 가로 300 × 세로 100 기준입니다.
   그림 파일은 구글로 보내는 주소에 싣기엔 너무 커서입니다.
   ============================================================ */

const SIG = (function () {
  "use strict";

  // 구글 쪽(.gs)도 같은 모양만 받습니다.
  const SHAPE = /^[0-9._~]+$/;
  const MAX = 6000;

  function parse(t) {
    if (!t || !SHAPE.test(t)) return [];
    return t.split("~").map((s) => s.split("_").map((p) => p.split(".").map(Number)));
  }

  /* canvas에 그릴 수 있게 만듭니다. canvas는 width=600 height=200 으로 둡니다. */
  function pad(canvas) {
    const ctx = canvas.getContext("2d");
    ctx.setTransform(2, 0, 0, 2, 0, 0); // 캔버스는 600×200, 좌표는 300×100
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#111";
    let strokes = [];
    let drawing = false;

    function pt(e) {
      const r = canvas.getBoundingClientRect();
      const clamp = (v, max) => Math.max(0, Math.min(max, Math.round(v)));
      return [clamp(((e.clientX - r.left) * 300) / r.width, 300), clamp(((e.clientY - r.top) * 100) / r.height, 100)];
    }

    function line(a, b) {
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0] + 0.01, b[1]);
      ctx.stroke();
    }

    canvas.addEventListener("pointerdown", (e) => {
      drawing = true;
      canvas.setPointerCapture(e.pointerId);
      const p = pt(e);
      strokes.push([p]);
      line(p, p);
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!drawing) return;
      const s = strokes[strokes.length - 1];
      const last = s[s.length - 1];
      const p = pt(e);
      // 너무 촘촘한 점은 버립니다. 보내는 글자가 길어지기만 합니다.
      if (Math.abs(p[0] - last[0]) + Math.abs(p[1] - last[1]) < 3) return;
      s.push(p);
      line(last, p);
    });
    ["pointerup", "pointercancel"].forEach((t) => canvas.addEventListener(t, () => (drawing = false)));

    function clear() {
      strokes = [];
      ctx.clearRect(0, 0, 300, 100);
    }

    return {
      clear: clear,
      // 이미 있는 서명을 칸에 다시 그려 둡니다(마이페이지).
      load: function (t) {
        clear();
        strokes = parse(t);
        strokes.forEach((s) => s.forEach((p, i) => line(i ? s[i - 1] : p, p)));
      },
      text: function () {
        return strokes.map((s) => s.map((p) => p[0] + "." + p[1]).join("_")).join("~");
      },
    };
  }

  /* 보내기 전에 확인합니다. 문제가 있으면 안내 문구, 없으면 빈 글자. */
  function problem(t) {
    if (t.length < 10) return "서명을 그려 주세요.";
    if (t.length > MAX) return "서명이 너무 복잡합니다. 지우고 조금 간단히 다시 그려 주세요.";
    return "";
  }

  /* 결재 칸에 찍을 그림. 서명이 없거나 모양이 이상하면(시트에서 손으로 고친 경우) 빈 글자. */
  function svg(t) {
    const lines = parse(t).map((s) => {
      const pts = s.map((p) => p.join(","));
      if (pts.length === 1) pts.push(pts[0]); // 점 하나짜리 획도 보이게
      return '<polyline points="' + pts.join(" ") + '" />';
    });
    if (!lines.length) return "";
    return '<svg class="pw-sig" viewBox="0 0 300 100" aria-hidden="true">' + lines.join("") + "</svg>";
  }

  return { pad: pad, problem: problem, svg: svg };
})();
