/* ============================================================
   안전본부 — 연결 설정

   모든 화면이 제일 먼저 읽는 파일입니다.
   구글 쪽 주소가 바뀌면 여기 한 줄만 고치면 됩니다.
   ============================================================ */

/* 구글 Apps Script 웹 앱 주소입니다.
   (https://script.google.com/macros/s/... 로 시작하고 /exec 로 끝납니다)
   배포를 다시 하더라도 "배포 관리 → 편집 → 새 버전"으로 하면
   이 주소는 그대로입니다. "새 배포"를 누르면 주소가 바뀌니 그때만 고치세요. */
const SHEET_API =
  "https://script.google.com/macros/s/AKfycbwtnCG_muxU8xHhjzwRheK0I0YO8zypEJ7vYHBdWgnlCLUII6dG1xX41HFFLbwuQ4xr9w/exec";

/* 사업장 내부 안전교육 영상(edu.html)입니다. 모든 공사가 같이 씁니다.
   유튜브에 "일부 공개"로 올린 뒤 그 주소를 따옴표 안에 그대로 붙여 넣으세요.
   예) "https://youtu.be/AbCdEfGhIjK"
   비어 있으면 교육 화면에 "교육 영상 준비 중"이 뜨고 이수를 받지 않습니다. */
const EDU_VIDEO = "";

/* 첫 화면 파일 이름입니다. 로그인이 풀리면 여기로 돌려보냅니다. */
const GATE_PAGE = "start.html";
