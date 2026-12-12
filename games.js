/**
 * ♥함께 즐기는 제니랜드♥ 게임 목록 데이터
 *
 * [유지보수 가이드]
 * 1. 새 게임 추가: 아래 games 배열에 객체를 추가하면 탭 개수·카테고리·검색이 자동 반영됩니다.
 * 2. url 필드: 각 게임의 실제 배포된 절대 경로(https://...)를 그대로 관리합니다.
 * 3. image 필드: 대표 썸네일 경로 (예: './thumbs/newgame.webp'). 비워두면 심플 커버가 자동 표시됩니다.
 * 4. 선택 필드:
 *    - desc: 카드 하단에 표시되는 한 줄 설명
 *    - tags: 검색 시 함께 매칭되는 키워드 배열
 *    - isNew: true로 설정하면 카드에 NEW 배지가 표시됩니다
 *    - hidden: true로 설정하면 포털 목록에서 임시 숨김 처리됩니다
 *    - liveDisabled: true로 설정하면 '실시간 화면' 모드에서 iframe 로딩을 건너뜁니다
 */
window.JENNYLAND_DATA = {
  categories: [
    { key: 'game', label: '게임 · 아케이드' },
    { key: 'quiz', label: '퀴즈 · 운세 · 테스트' }
  ],

  games: [
    // =========================================
    // 게임 · 아케이드
    // =========================================
    {
      id: 'jenga',
      category: 'game',
      title: '제니랑 젠가 한 판',
      url: 'https://sksnrl.github.io/jenny/3d_jenga.html',
      accent: '#d97706',
      badge: '3D 젠가',
      image: './thumbs/jenga.webp',
      desc: '물리 엔진으로 아슬아슬하게 블록을 빼는 3D 젠가 보드게임',
      tags: ['보드게임', '물리', '블록', '3D', '1인', '2인']
    },
    {
      id: 'punch',
      category: 'game',
      title: '현피 마려운 날 제니 펀치',
      url: 'https://sksnrl.github.io/jenny/ring.html',
      accent: '#dc2626',
      badge: '복싱',
      image: './thumbs/punch.webp',
      desc: '스트레스 해소용 3D 링 위 리얼 복싱 대결',
      tags: ['격투', '권투', '스트레스', '타격', '3D', '액션']
    },
    {
      id: 'pop',
      category: 'game',
      title: '제니 찌르기',
      url: 'https://sksnrl.github.io/jenny/pop.html',
      accent: '#ea580c',
      badge: '찌르기',
      image: './thumbs/pop.webp',
      desc: '어느 구멍에서 튀어나올지 모르는 짜릿한 크리스탈 통 찌르기',
      tags: ['복불복', '해적통', '운빨', '파티', '3D']
    },
    {
      id: 'dice',
      category: 'game',
      title: '건전한 도파민 주사위',
      url: 'https://sksnrl.github.io/jenny/dice2.html',
      accent: '#2563eb',
      badge: '주사위',
      image: './thumbs/dice.webp',
      desc: '홀짝과 숫자를 맞히며 보상 트랙을 오르는 3D 물리 주사위',
      tags: ['홀짝', '보상', '확률', '카지노', '3D']
    },
    {
      id: 'mafia',
      category: 'game',
      title: '마피아 게임',
      url: 'https://reverse-x3ff.onrender.com/',
      accent: '#4f46e5',
      badge: '멀티플레이',
      image: './thumbs/mafia.webp',
      desc: '방 코드를 공유해 함께 즐기는 실시간 추리 마피아',
      tags: ['추리', '심리전', '파티', '방만들기', '협동']
    },
    {
      id: 'racing',
      category: 'game',
      title: '제니라이더 레이싱',
      url: 'https://sksnrl.github.io/jenny/JENNIE_BALL.html',
      accent: '#0891b2',
      badge: '레이싱',
      image: './thumbs/racing.webp',
      desc: '귀여운 카트들이 서킷을 질주하는 3D 그랑프리 레이스',
      tags: ['카트', '경주', '그랑프리', '스피드', '3D']
    },
    {
      id: 'billiards',
      category: 'game',
      title: '제니 당구장',
      url: 'https://sksnrl.github.io/jenny/4ball.html',
      accent: '#059669',
      badge: '4구 당구',
      image: './thumbs/billiards.webp',
      desc: '당점과 각도를 섬세하게 조절하는 실력파 3D 4구 당구',
      tags: ['스포츠', '큐대', '쿠션', '당구', '3D']
    },
    {
      id: 'claw',
      category: 'game',
      title: '인형 뽑기',
      url: 'https://sksnrl.github.io/jenny/jenny.html',
      accent: '#db2777',
      badge: '아케이드',
      image: './thumbs/claw.webp',
      desc: '코인을 넣고 집게를 조작해 인형을 건져 올리는 3D 뽑기',
      tags: ['크레인', '뽑기', '오락실', '인형', '3D']
    },
    {
      id: 'slot',
      category: 'game',
      title: '슬롯 머신',
      url: 'https://sksnrl.github.io/jenny/',
      accent: '#ca8a04',
      badge: '슬롯',
      image: './thumbs/slot.webp',
      desc: '3x3 릴을 돌려 8라인 잭팟을 노리는 네온 3D 슬롯 머신',
      tags: ['잭팟', '릴', '카지노', '오락실', '3D']
    },
    {
      id: 'roadfighter',
      category: 'game',
      title: '로드파이터 제니',
      url: 'https://sksnrl.github.io/jenny/roadfighter/index.html',
      accent: '#e11d48',
      badge: '레트로 레이싱',
      image: './thumbs/roadfighter.webp',
      desc: '네온 거리를 돌파하며 라운드를 격파하는 레트로 액션 게임',
      tags: ['액션', '레트로', '네온', '횡스크롤', '격투'],
      isNew: true
    },
    {
      id: 'gunshot',
      category: 'game',
      title: '제니랜드 3D 사격장',
      url: 'https://sksnrl.github.io/jenny/gunshot.html',
      accent: '#f59e0b',
      badge: '3D 사격',
      image: './thumbs/gunshot.webp',
      desc: '코르크탄으로 일어서는 인형을 맞혀 상품을 뽑는 3D 오락실 사격장',
      tags: ['사격', '인형뽑기', '코르크총', '슈팅', '오락실', '3D'],
      isNew: true
    },

    // =========================================
    // 퀴즈 · 운세 · 테스트
    // =========================================
    {
      id: 'conch',
      category: 'quiz',
      title: '무엇이든 물어보세요 제니고동',
      url: 'https://sksnrl.github.io/jenny/conch2.html',
      accent: '#7c3aed',
      badge: '고민상담',
      image: './thumbs/conch.webp',
      desc: '고민을 입력하면 제니 소라고동이 명쾌한 한마디를 내려줍니다',
      tags: ['소라고동', '질문', '결정장애', '상담', '유머']
    },
    {
      id: 'mbti',
      category: 'quiz',
      title: 'MBTI 퀴즈 대결',
      url: 'https://sksnrl.github.io/jenny/quiz_mbti.html',
      accent: '#0284c7',
      badge: 'MBTI',
      image: './thumbs/mbti.webp',
      desc: '100문제로 겨루는 과몰입 상황별 MBTI 성격 간파 배틀',
      tags: ['성격', '심리', '대결', '100제', '퀴즈']
    },
    {
      id: 'quiz',
      category: 'quiz',
      title: '상식 퀴즈 대결',
      url: 'https://sksnrl.github.io/jenny/quiz.html',
      accent: '#0d9488',
      badge: '상식퀴즈',
      image: './thumbs/quiz.webp',
      desc: '선착순 역전이 펼쳐지는 SF 아레나 스타일 상식 100제',
      tags: ['상식', '대결', '배틀', '100제', '퀴즈']
    },
    {
      id: 'fortune',
      category: 'quiz',
      title: '오늘의 운세 제니 철학관',
      url: 'https://sksnrl.github.io/jenny/code_artifact.html',
      accent: '#9333ea',
      badge: '사주·운세',
      image: './thumbs/fortune.webp',
      desc: '생년월일로 살펴보는 사주 팔자와 오늘·내일의 운세 리포트',
      tags: ['사주', '운세', '철학관', '오늘의운세', '오행']
    },
    {
      id: 'lrc',
      category: 'quiz',
      title: '역재생 노래 제목 맞추기(자동선곡)',
      url: 'https://sksnrl.github.io/jenny/LRC.html',
      accent: '#e11d48',
      badge: '자동선곡',
      image: './thumbs/lrc.webp',
      desc: '떨어지는 가사 힌트와 함께 자동으로 출제되는 음악 퀴즈',
      tags: ['음악', '노래', '가사', '자동', '퀴즈']
    },
    {
      id: 'reve',
      category: 'quiz',
      title: '역재생 노래 제목 맞추기(수동)',
      url: 'https://sksnrl.github.io/jenny/reve.html',
      accent: '#f43f5e',
      badge: '수동선곡',
      image: './thumbs/reve.webp',
      desc: '직접 음원 파일을 올려 거꾸로 재생하고 정답을 맞히는 퀴즈',
      tags: ['음악', '노래', '역재생', '음원', '수동']
    },
    {
      id: 'color',
      category: 'quiz',
      title: '색맹 테스트',
      url: 'https://sksnrl.github.io/jenny/color.html',
      accent: '#16a34a',
      badge: '시력·색감',
      image: './thumbs/color.webp',
      desc: '미묘하게 다른 색상의 타일을 찾아내는 절대 색감 챌린지',
      tags: ['색감', '시력', '색약', '테스트', '관찰력']
    }
  ]
};
