# 구글 플레이 등록 준비 메모

개인용 링크 모음이라 스토어 심사에서 "단순 웹 링크 모음(기능 부족)"으로 반려될 수 있습니다. 혼자 쓴다면 홈 화면 설치로 충분합니다.

등록한다면:
- 패키지 이름 예: `com.myabc4411.appdrawer`
- PWABuilder(https://www.pwabuilder.com)에 `https://myabc4411-oss.github.io/hub/` 입력 → Android 패키지 생성
- `.well-known/assetlinks.json` 배열에 **항목을 추가** (기존 `com.myabc4411.workouttimerpro` 항목은 그대로 두기)
- 앱 이름: 앱 서랍 / 짧은 설명: 내가 만든 웹앱을 한곳에서 바로 여는 모음집
- 개인정보 처리방침: https://myabc4411-oss.github.io/hub/privacy.html
- 데이터 보안 양식: 동기화를 켠 사용자는 이메일(로그인)과 직접 등록한 주소·설정이 Google Firebase에 저장됩니다(선택 기능, 전송 중 암호화).
