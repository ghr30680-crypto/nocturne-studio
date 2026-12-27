# Nocturne Studio

개인용 다크모드 소설/RP AI 캐릭터 채팅 스튜디오입니다. 모든 캐릭터, 대화, 로어북, 아바타 이미지, 설정은 내 PC의 `data/` 폴더에만 로컬 저장됩니다.

## 주요 기능

- **캐릭터 & 페르소나**: 캐릭터 생성/편집, 아바타 업로드, SillyTavern V2 JSON 카드 가져오기/내보내기, 대화방별 유저 페르소나 전환
- **소설/RP 채팅**: 실시간 스트리밍, `"대사"`와 `*행동 묘사*` 시각적 강조, 메시지 수정/삭제/되감기, **재생성(Reroll 스와이프 `< 1 / 3 >`)**, **이어쓰기(Continue)**
- **상태창 (캐릭터별 ON/OFF)**: 호감도(0~100), 현재 감정, 장소, 상황, 속마음 자동 업데이트 및 수동 편집, 변화 히스토리
- **로어북(세계관) & 장기 기억**: 키워드 자동 감지/상시 주입 로어북, AI 원클릭 장기 기억 요약, 핵심 고정 기억(Pinned Notes), 실시간 컨텍스트 토큰 현황
- **로컬 & 외부 API 자유 전환**: OpenRouter, LM Studio, Ollama, KoboldCPP, 커스텀 OpenAI 호환 API 지원

## 실행 방법

1. **`start.bat`** 파일을 더블클릭하면 자동으로 서버가 켜지고 브라우저에서 `http://localhost:3100`이 열립니다.
2. 또는 터미널에서:
   ```bash
   npm start
   ```
   (개발 모드로 코드 수정하며 실행하려면 `npm run dev` 실행 후 `http://localhost:5173`)

## AI 모델 연결 가이드

우측 상단 또는 좌측 하단 **[API 설정]**에서 선택할 수 있습니다.

1. **OpenRouter (한국어 RP 고품질 추천)**
   - 프리셋에서 `OpenRouter` 선택 → OpenRouter에서 발급한 API 키 입력 → **[모델 목록 불러오기]** 또는 원하는 모델 ID 입력 (예: `deepseek/deepseek-chat`) → **[연결 테스트]** 후 저장
2. **내 PC 로컬 무료 실행 (AMD Radeon RX 9060 8GB 기준)**
   - **LM Studio** 또는 **KoboldCPP** 설치 (모델 파일은 여유 공간이 넉넉한 D/E 드라이브 권장)
   - 7B~12B Q4 양자화 모델을 **Vulkan** 백엔드로 로드하고 로컬 서버 켜기
   - 앱의 **[API 설정]**에서 `LM Studio` (`http://localhost:1234/v1`) 또는 `KoboldCPP` (`http://localhost:5001/v1`) 프리셋 선택 → **[연결 테스트]** 후 저장
