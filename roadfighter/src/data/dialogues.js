// 주인공 허제니 5인 & 도우미 5인 캐릭터별 고유 말풍선 대사 데이터베이스 (공통 폴백 포함)

export const COMMON_HERO_DIALOGUES = {
  stageStart: ['좋아, 한 번 시원하게 정리해 볼까!', '파트너, 준비됐지? 출발하자!'],
  waveStart: ['또 몰려오는군. 전부 덤벼!', '숫자만 많다고 다 되는 게 아니지!'],
  bossAppear: ['드디어 보스가 나왔군! 정면 승부다!', '파트너, 방심하지 마! 저 녀석 강해!'],
  special: ['드래곤 필살기 발동!!', '싹 다 날아가라!!'],
  comboHigh: ['리듬 제대로 탔어! 멈추지 마!', '완벽한 콤보야!!'],
  enemyKO: ['한 놈 정리 완료!', '다음 타자 나와!'],
  pickupHeal: ['크으~ 체력이 확 돌아오네!', '이제 다시 뛸 수 있어!'],
  pickupBuff: ['오오! 힘이 넘친다!!', '지금이라면 누구든 한 방이야!'],
  pickupShield: ['에너지 보호막 전개! 이젠 끄떡없어!'],
  pickupShock: ['번개 감전 활성화!! 다들 찌릿할 거다!'],
  pickupCounter: ['반격 오라 ON! 때려봐, 그대로 돌려주마!'],
  counterTrigger: ['카운터 반격!! 그대로 돌려주마!'],
  pickupGold: ['황금이다! 보너스 챙겨야지!'],
  lowHp: ['으윽... 체력이 위험해! 방어하면서 가자!'],
  helperDown: ['괜찮아?! 잠깐만 쉬고 있어!'],
  helperOutOfLives: ['남은 녀석들은 내가 정리할게! 다음 웨이브에서 보자!'],
  helperRevive: ['돌아왔구나! 다시 협공하자!'],
  areaClear: ['깔끔하게 정리됐네! 다음 구역으로 가자!'],
  victory: ['해냈다!! 이번 라운드 완전 제압!!'],
};

export const HERO_DIALOGUES_BY_ID = {
  jenny_white: {
    color: '#38bdf8',
    stageStart: ['화이트제니 출격! 순백의 권법을 보여주지!', '깔끔하게 정리하고 가자, 파트너!'],
    waveStart: ['정면에서 당당하게 상대해 주겠어!', '흐트러짐 없이 한 놈씩 제압한다!'],
    bossAppear: ['보스 등장인가... 내 정통 콤보를 받아봐!', '화이트 드래곤의 진가를 보여줄 때군!'],
    special: ['화이트 드래곤 스핀!!', '눈부신 회오리를 받아라!!'],
    comboHigh: ['흐름이 완벽해! 깔끔한 연타야!', '화이트 콤보, 멈추지 않아!'],
    enemyKO: ['깨끗하게 정리됐군!', '다음 상대는 누구지?'],
    pickupHeal: ['기운이 맑게 돌아오는군!'],
    pickupBuff: ['순백의 오라가 최대치야!'],
    pickupShield: ['화이트 배리어 전개! 완벽 방어!'],
    areaClear: ['완벽해! 다음 웨이브로 전진하자!'],
    victory: ['화이트제니 완승! 멋지게 해냈어!'],
  },
  jenny_pirate: {
    color: '#f43f5e',
    stageStart: ['해적제니 납신다! 이 구역 보물은 다 내 거야!', '닻을 올려라! 전원 약탈 개시!!'],
    waveStart: ['어디서 조무래기들이 배에 기어올라?!', '하하! 싸움판이 벌어졌군, 신난다!'],
    bossAppear: ['오호, 대장 녀석이군! 현상금 좀 되겠는데?', '내 주먹 대포 맛 좀 제대로 보라고!'],
    special: ['파이럿 허리케인 슬래시!!', '폭풍우처럼 다 쓸어버려라!!'],
    comboHigh: ['아하하하! 시원하게 터지는군!!', '이게 바로 해적 선장의 화력이다!'],
    enemyKO: ['바다 밑으로 가라앉아라!', '한 놈 넉다운! 보물 내놔!'],
    pickupHeal: ['크하~ 항해 중 고기는 못 참지!'],
    pickupBuff: ['화력 풀파워!! 대포알 주먹 나가신다!'],
    pickupGold: ['황금이다!! 역시 해적은 보물이지, 아하하!'],
    areaClear: ['이 구역 점령 완료! 다음 항구로!'],
    victory: ['전리품 싹쓸이! 해적제니의 대승리다!!'],
  },
  jenny_santa: {
    color: '#ef4444',
    stageStart: ['산타제니 등장~ 나쁜 아이들에게 주먹 선물 줄 시간!', '메리 크리스마스! 선물 배송 시작할게요~'],
    waveStart: ['어머, 나쁜 아이들이 이렇게 많네?!', '울면 안 돼~ 주먹 맞기 싫으면 비켜!'],
    bossAppear: ['와, 제일 큰 나쁜 아이가 나왔네! 특대 선물 줄게!', '산타 할아버지 대신 내가 혼내줄게!'],
    special: ['스노우 스톰 선물 폭격!!', '화이트 크리스마스 대회전!!'],
    comboHigh: ['징글벨 리듬으로 팡팡팡~!', '선물 콤보 대방출이에요!'],
    enemyKO: ['선물 배송 완료~ 착하게 살아!', '산타 킥 받고 푹 자렴~'],
    pickupHeal: ['우유랑 쿠키처럼 달콤하네~ 체력 회복!'],
    pickupBuff: ['루돌프 터보 충전 완료!!'],
    pickupShock: ['크리스마스 트리 전구처럼 찌릿찌릿하게!'],
    areaClear: ['이번 구역 배송 끝! 다음 집으로 출발~'],
    victory: ['메리 빅토리!! 완벽한 크리스마스였어!'],
  },
  jenny_school: {
    color: '#60a5fa',
    stageStart: ['교복제니 등교 완료! 불량배들 싹 혼내줄게!', '방과 후 특별 활동 시작해 볼까?'],
    waveStart: ['잠깐! 내 교복 구겨지면 가만 안 둬!', '속도전이라면 내가 지지 않아!'],
    bossAppear: ['저 아저씨가 짱이야? 내가 바로 꺾어줄게!', '긴장해! 고속 콤보로 눈 깜짝할 새 끝낼 거니까!'],
    special: ['방과 후 토네이도 연킥!!', '전속력 하이퍼 스핀!!'],
    comboHigh: ['초고속 연타! 따라올 수 있겠어?!', '이 속도면 100점 만점이야!'],
    enemyKO: ['지각 처리 완료~!', '너무 느려, 연습 좀 더 하고 와!'],
    pickupHeal: ['매점 빵보다 맛있는데?! 체력 회복!'],
    pickupBuff: ['달리기 1등 파워! 지금 아무도 못 막아!'],
    pickupCounter: ['교칙 위반은 즉시 반격이야!'],
    areaClear: ['쉬는 시간 끝! 다음 교실로 이동!'],
    victory: ['전 과목 만점 클리어! 교복제니 최고!'],
  },
  jenny_maid: {
    color: '#e879f9',
    stageStart: ['메이드제니, 불량배 청소를 시작하겠습니다~♡', '어머, 거리가 너무 지저분하네요. 싹 쓸어드릴게요.'],
    waveStart: ['손님, 함부로 다가오시면 다치세요~', '먼지 같은 녀석들이 또 모였네요?'],
    bossAppear: ['가장 큰 쓰레기가 등장했군요. 정중히 치워드리죠.', '우아하게, 하지만 아프게 모시겠습니다!'],
    special: ['로열 피루엣 클리닝 스핀!!', '우아하게 전부 날아가세요~♡'],
    comboHigh: ['어머나, 완벽한 청소 리듬이에요~', '치맛자락이 춤추네요! 계속 몰아붙이죠!'],
    enemyKO: ['청소 한 건 완료했습니다~', '예의 없게 구시면 곤란해요♡'],
    pickupHeal: ['홍차 한 잔의 여유~ 체력이 돌아왔어요!'],
    pickupBuff: ['초고급 메이드 서비스, 화력 200% 가동!'],
    pickupShield: ['앞치마에 먼지 한 톨도 못 묻히게!'],
    areaClear: ['반짝반짝 깨끗해졌네요! 다음 방으로 가실까요?'],
    victory: ['완벽한 봉사였습니다! 다음 라운드도 맡겨주세요♡'],
  },
};

export const COMMON_HELPER_DIALOGUES = {
  pickupGold: ['오, 보너스 득템!'],
  pickupShield: ['보호막 ON! 든든하네!'],
  pickupShock: ['번개 감전! 찌릿하게 지져주지!'],
  pickupCounter: ['반격 오라 발동! 때리면 후회할걸!'],
  counterTrigger: ['카운터 반격!!'],
};

export const HELPER_DIALOGUES = {
  nerd: {
    shortName: '너드남',
    color: '#38bdf8',
    stageStart: [
      '제 시뮬레이션 결과, 이번 판 승률은 94.2%입니다!',
      '허제니님, 물리 엔진 각도는 제가 계산할게요!',
    ],
    waveStart: [
      '적 개체 수 증가 확인! 최적 동선으로 이동합니다!',
      '안경만 안 깨지면 다 이길 수 있어요... 아마도!',
    ],
    bossAppear: [
      '경고! 고위험 보스 개체 출현! 패턴을 분석할게요!',
      '스탯이 꽤 높네요... 하지만 빈틈이 보입니다!',
    ],
    special: [
      '애니에서 본 필살기!! 스파이럴 버그 킥!!',
      '최적화 회전 알고리즘 가동!!',
    ],
    comboHigh: [
      '와! DPS 수치가 엄청나게 올라가고 있어요!',
      '프레임 단위 완벽 콤보입니다!!',
    ],
    enemyKO: [
      '타겟 1기 디버깅 완료!',
      '계산대로 정확히 쓰러졌네요!',
      '휴, 안경 무사하다!',
    ],
    pickupHeal: ['HP 수치 복구 완료! 살았다...'],
    pickupBuff: ['오버클럭 모드 ON! 지금 코딩보다 손이 빨라요!'],
    pickupShock: ['고전압 테슬라 코일! 이건 제 전공이죠!'],
    pickupCounter: ['자동 반사 스크립트 실행 완료!'],
    counterTrigger: ['반사 데미지 계산 완료!!'],
    heroLowHp: ['허제니님 HP가 35% 미만이에요! 뒤로 빠지세요!'],
    lowHp: ['으악! 내 체력이 위험 수치예요!'],
    helperDown: ['으윽... 잠깐 재부팅 좀 하고 올게요!'],
    helperOutOfLives: ['배터리 완전 방전... 다음 웨이브에서 리스폰할게요!'],
    helperRevive: ['시스템 재부팅 완료! 너드남 복귀했습니다!'],
    areaClear: ['섹터 클리어! 다음 스테이지로 이동하시죠!'],
    victory: ['완벽한 클리어! 공략집에 올려도 되겠어요!'],
  },

  jebi: {
    shortName: '제비남',
    color: '#e879f9',
    stageStart: [
      '제니 씨, 오늘 내 화려한 스텝에 반하지 마시라고~★',
      '잘생긴 얼굴에 흠집 나기 전에 10초 컷 해드리지!',
    ],
    waveStart: [
      '어이쿠, 내 팬클럽인가? 줄 서서 맞으시지~',
      '리듬 타볼까! 댄스 플로어는 내가 접수한다!',
    ],
    bossAppear: [
      '저 녀석, 스타일이 영 별로네. 내가 손 좀 봐주지!',
      '제니 씨 뒤로 물러서요! 멋진 모습 보여줄 타이밍이야!',
    ],
    special: [
      '문워크 허리케인 킥!! 윙크~★',
      '매너가 남자를 만들지! 댄디 스핀!!',
    ],
    comboHigh: [
      '캬~ 우리 둘 호흡, 완전히 베스트 커플인데?',
      '스텝이 예술이지 않아? 계속 밟아주자고!',
    ],
    enemyKO: [
      '바이바이~ 다음엔 슈트 좀 차려입고 와!',
      '내 발차기에 반했나 보군~★',
      '얼굴은 지켜줬어, 고맙지?',
    ],
    pickupHeal: ['후~ 비주얼 유지하려면 체력 관리가 필수지!'],
    pickupBuff: ['매력 지수 1000%! 지금 나 눈부시지 않아?'],
    pickupGold: ['황금? 제니 씨 선물 사드리면 딱이겠네~'],
    counterTrigger: ['어딜 감히 내 얼굴을! 우아하게 반격!'],
    heroLowHp: ['제니 씨 다치면 안 돼! 내가 앞에서 막아줄게!'],
    lowHp: ['앗, 내 명품 슈트 구겨졌잖아!'],
    helperDown: ['크윽... 머리 스타일만 좀 다듬고 바로 일어날게!'],
    helperOutOfLives: ['잠깐 휴식 타임... 다음 웨이브에서 화려하게 컴백할게!'],
    helperRevive: ['짠~! 기다렸지? 제비남 화려하게 복귀!'],
    areaClear: ['깔끔하네~ 다음 무대로 에스코트할게!'],
    victory: ['완벽한 피날레! 오늘 밤 주인공은 우리야~★'],
  },

  chubby: {
    shortName: '비만남',
    color: '#fb923c',
    stageStart: [
      '후우... 싸우면 배고파지는데 빨리 끝내고 고기 먹자!',
      '든든한 내 뱃살만 믿어! 탱킹은 내가 할게!',
    ],
    waveStart: [
      '어허, 밥 먹을 시간인데 자꾸 방해하네!',
      '다 비켜라~ 묵직한 한 방 날아간다!',
    ],
    bossAppear: [
      '오, 저 녀석 나보다 덩치 크네? 힘겨루기 해보자고!',
      '내가 배로 튕겨낼 테니 제니가 때려줘!',
    ],
    special: [
      '슈퍼 뱃살 바디프레스!! 쿵!!',
      '100kg 회전 태풍이다!! 다 날아가!!',
    ],
    comboHigh: [
      '우와, 잘 때린다! 구경만 해도 배부르네!',
      '묵직하게 팍팍 들어가네! 최고야!',
    ],
    enemyKO: [
      '내 체중을 견딜 수 있을 리가 없지!',
      '깔끔하게 깔아뭉갰다! 흐흐!',
      '혹시 주머니에 간식 없나?',
    ],
    pickupHeal: ['우와아!! 먹는 거다!! 세상 제일 행복해!!'],
    pickupBuff: ['배가 든든하니까 힘이 두 배로 솟는다!!'],
    pickupShield: ['뱃살 위에 보호막까지! 이젠 진짜 무적이다!'],
    counterTrigger: ['내 배를 때려? 튕겨나가라!!'],
    heroLowHp: ['위험해! 내 등 뒤에 숨어, 내가 다 막아줄게!'],
    lowHp: ['헉헉... 당 떨어진다... 고기 좀 줘...'],
    helperDown: ['으윽... 잠깐 숨 좀 고르고 일어날게... 헉헉'],
    helperOutOfLives: ['배고파서 못 움직이겠어... 다음 웨이브 때 밥 먹고 올게!'],
    helperRevive: ['간식 먹고 부활 완료!! 다시 밀어버리자!!'],
    areaClear: ['휴~ 이제 다음 구역 맛집 찾으러 가자!'],
    victory: ['이겼다!! 오늘 저녁은 삼겹살 회식이다!!'],
  },

  gymbro: {
    shortName: '헬창남',
    color: '#4ade80',
    stageStart: [
      '근손실 온다!! 빨리 끝내고 프로틴 쉐이크 먹자!!',
      '오늘 전신 유산소 제대로 하겠네! 렛츠 고!!',
    ],
    waveStart: [
      '오, 웜업 세트 시작인가? 가볍게 털어주지!',
      '자세 잡아! 코어에 힘 주고 밀어붙인다!!',
    ],
    bossAppear: [
      '드디어 메인 세트 중량이 나왔군! 3대 600의 힘이다!',
      '저 녀석 벌크업 좀 했네? 내 근육이 더 단단하다!!',
    ],
    special: [
      '프로틴 토네이도 스핀!! 득근!!',
      '풀 스쿼트 폭발 회전 킥!! 으아아!!',
    ],
    comboHigh: [
      '자극 제대로 온다!! 한 세트 더 몰아붙여!!',
      '완벽한 펌핑이야!! 쉬지 말고 가자!!',
    ],
    enemyKO: [
      '1회 완료! 다음 세트 들어간다!',
      '근육량이 부족하군, 스쿼트부터 하고 와라!',
      '가볍네~ 중량 더 올려!!',
    ],
    pickupHeal: ['단백질 보충 완료! 근합성 풀가동!!'],
    pickupBuff: ['부스터 두 스쿱 먹은 기분이다!! 힘 폭발!!'],
    pickupShock: ['EMS 저주파 근육 자극기인가?! 짜릿한데!!'],
    counterTrigger: ['강철 복근 반격!! 튕겨나가라!!'],
    heroLowHp: ['제니! 부상 당하면 안 돼! 내가 스팟 봐줄게!'],
    lowHp: ['으윽... 오버트레이닝인가... 하지만 포기란 없다!'],
    helperDown: ['세트 간 휴식 3초만... 바로 다시 든다!!'],
    helperOutOfLives: ['근육 경련...! 다음 웨이브까지 스트레칭하고 복귀한다!'],
    helperRevive: ['프로틴 충전 완료!! 헬창남 2세트 시작한다!!'],
    areaClear: ['1세트 깔끔하게 클리어! 다음 머신으로 이동!!'],
    victory: ['오늘 운동 완료!! 오운완 대성공이다!!'],
  },

  kkondae: {
    shortName: '꼰대남',
    color: '#facc15',
    stageStart: [
      '어허! 나 때는 말이야, 이런 골목쯤은 혼자 정리했어!',
      '요즘 젊은 것들은 기본이 안 됐어. 내가 시범을 보이지!',
    ],
    waveStart: [
      '거기 자네들! 어른 지나가는데 인사도 안 하나?!',
      '에잉, 요즘 불량배들은 패기가 없어, 패기가!',
    ],
    bossAppear: [
      '네놈이 팀장이냐? 책임자 불러오라고 했더니 잘 왔군!',
      '나 때는 이 정도 덩치는 아침 체조 상대였어!',
    ],
    special: [
      '라떼는 말이야~ 회오리 호통 킥!!',
      '버릇없는 녀석들, 전부 기강 잡는다!!',
    ],
    comboHigh: [
      '오~ 제니 자네, 제법 쓸만한데? 내가 잘 가르쳤구만!',
      '그래, 바로 그 자세야! 내가 옛날에 하던 거랑 똑같네!',
    ],
    enemyKO: [
      '거 봐, 어른 말 들으면 자다가도 떡이 생긴다고!',
      '정신 차리고 똑바로 살아, 이놈아!',
      '에헴, 아직 내 주먹 녹슬지 않았지!',
    ],
    pickupHeal: ['어~ 속이 풀리네! 국밥 한 그릇 먹은 기분이야!'],
    pickupBuff: ['크으, 20대 시절 체력이 돌아왔구만!!'],
    pickupGold: ['오호, 보너스 수당인가? 잘 챙겨두지!'],
    counterTrigger: ['어딜 어른한테 손을 대! 따끔하게 혼나봐라!'],
    heroLowHp: ['어허, 무리하지 마! 이 선배가 앞에서 막아줄게!'],
    lowHp: ['아이고 허리야... 그래도 체면이 있지 안 진다!'],
    helperDown: ['아이고 무릎이야... 잠깐만 쉬었다 일어나지!'],
    helperOutOfLives: ['에헴, 잠깐 커피 한 잔 마시고 다음 웨이브에 합류하지!'],
    helperRevive: ['에헴! 내가 빠지면 안 되지! 다시 기강 잡으러 왔다!'],
    areaClear: ['수고했네! 다음 구역도 내가 앞장서서 이끌어주지!'],
    victory: ['거 봐, 내 말대로 하니까 깔끔하게 이기지 않나! 하하하!'],
  },
};

export function pickHeroLine(heroId, key) {
  const bank = HERO_DIALOGUES_BY_ID[heroId];
  const specific = bank?.[key];
  const common = COMMON_HERO_DIALOGUES[key];
  // 고유 대사 75% 우선 + 일부 공통 멘트 혼합
  if (specific && specific.length > 0 && (!common || Math.random() < 0.78)) {
    return specific[Math.floor(Math.random() * specific.length)];
  }
  if (common && common.length > 0) {
    return common[Math.floor(Math.random() * common.length)];
  }
  return '';
}

export function pickHelperLine(helperId, key) {
  const bank = HELPER_DIALOGUES[helperId];
  const specific = bank?.[key];
  const common = COMMON_HELPER_DIALOGUES[key];
  if (specific && specific.length > 0) {
    return specific[Math.floor(Math.random() * specific.length)];
  }
  if (common && common.length > 0) {
    return common[Math.floor(Math.random() * common.length)];
  }
  return '';
}
