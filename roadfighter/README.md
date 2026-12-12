# DOUBLE DRAGON: NEON STREETS (All 10 Rounds)

주인공 **허제니**와 자동 전투 도우미가 함께 싸우는 더블 드래곤 스타일의 2.5D 벨트스크롤 3D 격투 게임입니다. (총 10라운드 · 각 3웨이브 완전 구현)

## 실행 방법
1. `start-game.bat` 파일을 더블클릭하면 로컬 서버(`http://127.0.0.1:3456`)가 실행되며 브라우저에서 게임이 자동으로 열립니다.
2. 또는 터미널에서 직접 실행할 수도 있습니다:
   ```powershell
   cd G:\Git-sksnrl\jenny\roadfighter
   node server.mjs
   ```
   이후 브라우저에서 `http://127.0.0.1:3456` 접속.

## GLB 캐릭터 교체 방법 (리깅 지원)
`index.html`과 같은 폴더인 **`G:\Git-sksnrl\jenny\roadfighter\`** 바로 아래에 아래 파일 이름으로 리깅된 `.glb` 파일을 넣어두면 자동으로 불러옵니다:

### 주인공 허제니 5인
- **화이트제니**: `G:\Git-sksnrl\jenny\roadfighter\jenny.glb`
- **해적제니**: `G:\Git-sksnrl\jenny\roadfighter\jenny2.glb`
- **산타제니**: `G:\Git-sksnrl\jenny\roadfighter\jenny3.glb`
- **교복제니**: `G:\Git-sksnrl\jenny\roadfighter\jenny4.glb`
- **메이드제니**: `G:\Git-sksnrl\jenny\roadfighter\jenny5.glb`

### 도우미 5인
- **너드남**: `G:\Git-sksnrl\jenny\roadfighter\helper.glb`
- **제비남**: `G:\Git-sksnrl\jenny\roadfighter\helper2.glb`
- **비만남**: `G:\Git-sksnrl\jenny\roadfighter\helper3.glb`
- **헬창남**: `G:\Git-sksnrl\jenny\roadfighter\helper4.glb`
- **꼰대남**: `G:\Git-sksnrl\jenny\roadfighter\helper5.glb`

- **GLB가 폴더에 없을 때**: 각 캐릭터 컨셉에 맞춘 임시 3D 리깅 캐릭터가 자동으로 표시됩니다.
- **바로 테스트하기**: 출격 전 화면에서 `📁 GLB 테스트 불러오기` 버튼으로 로컬 `.glb` 파일을 즉시 적용하고 캐릭터별 고유 모션을 미리 확인할 수 있습니다.

## 리깅 동작 매핑 방식 (`src/engine/CharacterRig.js`)
- GLB 내부에 애니메이션 클립(`idle`, `walk`, `run`, `punch`, `kick`, `jump`, `hit`, `ko`, `victory` 등)이 있으면 우선 재생합니다.
- 내장 클립이 없거나 특정 동작이 비어 있으면, GLB 내부의 리깅된 본(Mixamo, ReadyPlayerMe, Blender, VRM, Unity Humanoid 등 표준 본 이름 자동 매핑)에 T-Pose/A-Pose 자동 보정 및 절차적 격투 애니메이션을 적용합니다.

## 조작법 (PC & 모바일)
- **PC 키보드**:
  - 이동: `WASD` 또는 `방향키` (좌/우 두 번 탭하면 달리기)
  - 펀치 (3단 콤보): `J` 또는 `Z`
  - 강 발차기 (넉백): `K` 또는 `X`
  - 점프 / 공중 날아차기: `Space` (공중에서 `J` 또는 `K`)
  - 필살기 (SP 35 소모): `L` 또는 `C`
  - 가드: `Shift` · 일시정지: `P` 또는 `Esc`
- **모바일 터치 조작**:
  - 스마트폰/태블릿으로 접속하면 화면 하단에 **360° 가상 아날로그 조이스틱(끝까지 밀면 달리기)**과 **5개 액션 버튼(펀치/킥/점프/필살기/가드)**이 자동으로 표시됩니다(PC에서도 상단 `📱 터치패드` 버튼으로 켜고 끌 수 있습니다).

## 🎮 도우미 직접하기 (인터넷 2P 원격 협동 플레이)
1. **1P 호스트(허제니)**: 로비 도우미 패널에서 **`🎮 도우미 직접하기 (2P 접속)`** 버튼을 누르면 **글로벌 인터넷 방**이 즉시 개설되며 **6자리 방 코드**와 **초대 링크**가 생성됩니다.
2. **2P 도우미 플레이어**: **서로 다른 네트워크(외부 인터넷·모바일 LTE/5G·다른 지역 PC)**에서 초대 링크(`https://sksnrl.github.io/jenny/roadfighter/?join=방코드`)를 열거나, 첫 화면 우측 상단의 **`📱 2P 도우미로 참가하기`**에서 방 코드를 입력해 접속합니다.
3. 연결이 완료되면 2P가 도우미를 실시간으로 직접 조작할 수 있으며, 2P 화면에서도 실시간 3D 게임 화면 또는 모바일 절전용 `🎮 패드전용` 모드를 선택해 플레이할 수 있습니다.
   - **인터넷 어디서나 접속 가능**: 내장된 순수 JS `WSS(MQTT over WebSocket)` 멀티 브로커 릴레이(EMQX 기본 + HiveMQ 자동 백업)를 사용하므로, 국내 모바일 LTE/5G(CGNAT)나 방화벽 환경에서도 별도 서버 구축 없이 바로 연결됩니다.
   - **로컬 PC ↔ GitHub Pages 크로스 연결 지원**: 1P가 로컬 PC에서 실행 중이더라도 2P가 공개 URL(`https://sksnrl.github.io/jenny/roadfighter/`)로 접속해 방 코드를 입력하면 인터넷으로 연결됩니다(최신 코드를 GitHub에 push해 두면 즉시 적용).
