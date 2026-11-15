// 약관·연령 관련 설정을 한 곳에 모아둔 파일.
// (법률 검토 후 값만 바꾸면 앱 전체에 반영돼요)

// 가입 가능한 최소 만 나이. 변경하면 가입 동의 문구와 프로필 검사에 같이 반영됨.
export const MIN_AGE = 19;

// 약관 내용을 바꿀 때마다 올려주세요. 가입자가 "어느 버전에 동의했는지" 같이 기록돼요.
export const CONSENT_VERSION = "2026-11-07"; // 약관 시행일과 맞춤

// 약관 전문은 앱 안 화면(LegalDocScreen, 내용은 src/legal/documents.js)으로 보여주고,
// 아래 웹 주소는 앱스토어 제출용·외부 공유용으로 써요. (GitHub Pages에 docs 폴더 올린 뒤 주소)
export const LEGAL_LINKS = {
  terms: "https://randyrandyworld.github.io/DatingAppCOOKIE/terms.html", // 서비스 이용약관
  privacy: "https://randyrandyworld.github.io/DatingAppCOOKIE/privacy.html", // 개인정보처리방침
  location: "https://randyrandyworld.github.io/DatingAppCOOKIE/location.html", // 위치기반서비스 이용약관
};