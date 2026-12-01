/* ───────── 앱 목록 (앱 이름·설명·분류를 고칠 때는 이 파일만) ─────────
 * id    : GitHub 저장소 이름. url 을 비우면 https://myabc4411-oss.github.io/<id>/ 로 열려요.
 * icon  : 그 저장소 안의 아이콘 경로. 없으면 emoji 가 보여요.
 * needsUrl : GitHub Pages 가 아닌 곳에 배포한 앱. 앱 화면에서 주소를 한 번 넣어 주면 돼요.
 * 여기에 없는 새 저장소도 Pages 를 켜면 "새 앱" 분류에 자동으로 나타나요.
 * 주의: 이 파일은 누구나 볼 수 있어요. 비공개로 둘 주소(GAS 등)는 앱의 "웹사이트 등록"을 쓰세요.
 */
const GITHUB_USER = 'myabc4411-oss';
/* 처음에 보이는 분류. 앱 화면의 "분류 관리"에서 이름·색·순서를 바꾸거나 새로 만들 수 있어요. */
const CATEGORIES = ['생활', '건강·학습', '투자', '영상·농구', '업무', '기타'];
const APPS = [
  { id: 'what-to-play', name: '오늘 뭐 놀지', desc: '0~12세 연령대별 놀이 추천', emoji: '🎲', cat: '생활', icon: 'icons/icon-192.png' },
  { id: 'kidsnote-reply', name: '알림장 답장 도우미', desc: '선생님 알림장에 보낼 답장 문구', emoji: '💌', cat: '생활', icon: 'icon-192.png' },
  { id: 'where-to-go', name: '오늘 어디가?', desc: '랜덤 여행지 · 지하철 놀거리', emoji: '🧭', cat: '생활', icon: 'icons/icon-192.png' },
  { id: 'spot-difference', name: '틀린그림 돋보기', desc: '사진으로 다른 곳 후보 찾기', emoji: '🔍', cat: '생활', icon: 'icons/icon-192.png' },
  { id: 'memo', name: '내 메모장', desc: '구글 동기화 메모장', emoji: '📒', cat: '생활', icon: 'icons/icon-192.png' },
  { id: 'workout-timer', name: 'Workout Timer PRO', desc: '인터벌 운동 타이머 · 세트 기록', emoji: '💪', cat: '건강·학습', icon: 'icons/icon-192.png' },
  { id: 'pronounce-lab', name: 'Pronounce Lab', desc: '영어 발음·문법 연습', emoji: '🗣️', cat: '건강·학습', icon: 'icon-192.png' },
  { id: 'stock-calculator', name: '주식 스노우볼 계산기', desc: '복리 · 세금 · 배당 시뮬레이션', emoji: '📈', cat: '투자', icon: 'icons/icon-192.png' },
  { id: 'basketball-marker', name: '농구 슛 마커', desc: '영상에 슛 성공·실패 마킹', emoji: '🏀', cat: '영상·농구' },
  { id: 'cutlab', name: 'CutLab', desc: '구간 편집 · 다빈치 EDL 내보내기', emoji: '🎬', cat: '영상·농구' },
  { id: 'subtitle-generator', name: '카운트 자막 생성기', desc: '3점슛 숫자 카운트 SRT 자막', emoji: '🔢', cat: '영상·농구' },
  { id: 'speech-to-srt', name: '음성 → 자막 변환', desc: '영상 음성을 텍스트·SRT로', emoji: '💬', cat: '영상·농구', needsUrl: true },
  { id: 'pay-calc', name: '강사료 계산기', desc: '강사료 계산 · 엑셀 계산', emoji: '🧮', cat: '업무' },
  { id: 'headcount-log', name: '인원 기록', desc: '날짜별 인원 현황 (로그인)', emoji: '👥', cat: '업무' },
  { id: 'Scraper', name: '직인날인기록부 수집기', desc: '전자결재 발송 목록 수집 도구', emoji: '📦', cat: '업무' }
];
