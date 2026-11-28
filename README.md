# Sentence Note (Sentence Vault)

영어 예문 속 핵심 표현과 다중 색인(Multi-Index)을 체계적으로 수집하고, 망각 곡선에 맞춘 **Anki 방식의 간격 반복(SRS)**으로 복습할 수 있는 모던 영어 학습 웹 애플리케이션입니다.

## ✨ 주요 기능

1. **다중 색인 관리 (Multi-Index Sentence Vault)**
   - 한 문장 안에 포함된 여러 핵심 표현(구동사, 숙어, 주요 단어)을 동시에 색인 등록 및 관리
   - 동사 변형(시제, 분리형 구동사 `breathed N into ~` 등) 자동 감지 및 스마트 하이라이트

2. **2-Tier 그룹형 라이브러리 (Sentence Library)**
   - 알파벳 챕터(A~Z)와 유니크 색인 카드 단위의 2단계 계층형 뷰
   - 빠른 스크롤 점프 북마크 레일 및 플로팅 인덱스 버블
   - 문장별 개별 수정, 삭제, 즐겨찾기 관리

3. **Anki 스타일의 간격 반복 복습 (Review & Practice)**
   - SM-2 간격 반복(Spaced Repetition System) 알고리즘 적용
   - 4단계 복습 평가: **Again** (세션 종료 후 재복습, 당일 복습 목록에 유지), **Hard**, **Good**, **Easy**
   - Anki 3색 덱 카운터 (New, Learn, Due) 및 키보드 단축키 지원 (`Space`, `1~4`)
   - 타겟 표현 블라인드 마스킹, 사전 뜻, 한국어 번역, 메모 및 원어민 TTS 발음 듣기

4. **데이터 백업 및 복원**
   - 문장·색인과 복습 진도를 담은 JSON 백업 및 복원 지원. 기존 문장 전용 JSON도 가져올 수 있습니다.
   - 로그인 전에는 현재 브라우저에 저장합니다.

5. **기기 간 클라우드 동기화**
   - 게시된 Sentex에서 **Sentence Library → 클라우드 동기화**를 열고 두 기기에서 같은 ChatGPT 계정으로 로그인합니다.
   - 기존 문장이 있는 기기에서 **이 브라우저의 기존 문장 가져오기**를 누르면 문장과 복습 기록이 계정에 복사됩니다. 로그인 전 데이터는 기존 브라우저에도 보관됩니다.
   - 로그인 후 문장, 색인, 즐겨찾기, 번역, 메모, 복습 기록이 자동 동기화됩니다. 사이트가 열려 있으면 약 10초 간격으로 다른 기기의 변경을 확인합니다.
   - 오프라인 변경은 로그인한 브라우저에 보관하고 연결이 돌아오면 재시도합니다. 같은 문장이나 복습 카드를 동시에 수정하면 나중에 동기화된 편집이 반영되고, 삭제와 편집이 겹치면 삭제가 우선합니다.

## 🛠 기술 스택

- **Frontend**: React 19, TypeScript, Vite
- **Styling**: Tailwind CSS
- **Icons**: Lucide React
- **Testing & Quality**: Vitest, React Testing Library, Oxlint

## 🚀 시작하기

```bash
# 패키지 설치
npm install

# 로컬 개발 서버 실행
npm run dev

# 테스트 실행
npm test

# 린트 및 빌드
npm run lint
npm run build
```

## Sites 배포

`npm run build`는 React 클라이언트와 Sites Worker를 빌드합니다. 배포 매니페스트에는 D1 `DB` 바인딩이 선언되어 있으며, Sites 게시 과정에서 `drizzle/`의 스키마를 적용합니다. 로그인에는 Sites의 ChatGPT 인증을 사용합니다. Vite 개발 서버와 정적 미리보기에서는 브라우저 저장 기능을 사용할 수 있습니다.
