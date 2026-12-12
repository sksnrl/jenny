# DOUBLE DRAGON: NEON STREETS (All 10 Rounds)

주인공 **허제니**와 자동 전투 도우미가 함께 싸우는 더블 드래곤 스타일의 2.5D 벨트스크롤 3D 격투 게임입니다. (총 10라운드 · 각 3웨이브 완전 구현)

## 실행 방법
1. `start-game.bat` 파일을 더블클릭하면 로컬 서버(`http://127.0.0.1:3456`)가 실행되며 브라우저에서 게임이 자동으로 열립니다.
2. 또는 터미널에서 직접 실행할 수도 있습니다:
   ```powershell
   cd g:\double-dragon-game
   node server.mjs
   ```
   이후 브라우저에서 `http://127.0.0.1:3456` 접속.

## GLB 캐릭터 교체 방법 (리깅 지원)
`index.html`과 같은 폴더인 **`g:\double-dragon-game\`** 바로 아래에 아래 파일 이름으로 리깅된 `.glb` 파일을 넣어두면 자동으로 불러옵니다:

### 주인공 허제니 5인
- **화이트제니**: `g:\double-dragon-game\jenny.glb`
- **해적제니**: `g:\double-dragon-game\jenny2.glb`
- **산타제니**: `g:\double-dragon-game\jenny3.glb`
- **교복제니**: `g:\double-dragon-game\jenny4.glb`
- **메이드제니**: `g:\double-dragon-game\jenny5.glb`

### 도우미 5인
- **너드남**: `g:\double-dragon-game\helper.glb`
- **제비남**: `g:\double-dragon-game\helper2.glb`
- **비만남**: `g:\double-dragon-game\helper3.glb`
- **헬창남**: `g:\double-dragon-game\helper4.glb`
- **꼰대남**: `g:\double-dragon-game\helper5.glb`

- **GLB가 폴더에 없을 때**: 각 캐릭터 컨셉에 맞춘 임시 3D 리깅 캐릭터가 자동으로 표시됩니다.
- **바로 테스트하기**: 출격 전 화면에서 `📁 GLB 테스트 불러오기` 버튼으로 로컬 `.glb` 파일을 즉시 적용하고 캐릭터별 고유 모션을 미리 확인할 수 있습니다.

## 리깅 동작 매핑 방식 (`src/engine/CharacterRig.js`)
- GLB 내부에 애니메이션 클립(`idle`, `walk`, `run`, `punch`, `kick`, `jump`, `hit`, `ko`, `victory` 등)이 있으면 우선 재생합니다.
- 내장 클립이 없거나 특정 동작이 비어 있으면, GLB 내부의 리깅된 본(Mixamo, ReadyPlayerMe, Blender, VRM, Unity Humanoid 등 표준 본 이름 자동 매핑)에 T-Pose/A-Pose 자동 보정 및 절차적 격투 애니메이션을 적용합니다.

## 조작법
- 이동: `WASD` 또는 `방향키` (좌/우 두 번 탭하면 달리기)
- 펀치 (3단 콤보): `J` 또는 `Z`
- 강 발차기 (넉백): `K` 또는 `X`
- 점프 / 공중 날아차기: `Space` (공중에서 `J` 또는 `K`)
- 필살기 (드래곤 회오리 킥): `L` 또는 `C` (SP 35 소모)
- 가드: `Shift`
- 일시정지: `P` 또는 `Esc`
