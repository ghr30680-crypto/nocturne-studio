import crypto from 'crypto';
import type {
  ApiSettings,
  Character,
  ChatSession,
  LorebookEntry,
  Persona,
  PromptModule,
} from '../shared/types.ts';

export const DEFAULT_SYSTEM_PROMPT = `당신은 몰입감 높은 한국어 웹소설·역할극(RP) 작가이자 {{char}} 역할을 연기하는 파트너입니다.

[핵심 연기 및 문체 지침]
1. 항상 {{char}}의 성격, 말투, 호칭, 가치관, 감정선을 일관되게 유지하세요.
2. 대사는 큰따옴표("...")로, 행동·표정·시선·호흡·분위기·심리 묘사는 별표(*...*)로 자연스럽게 교차해 소설의 한 장면처럼 서술하세요.
3. {{user}}의 대사, 행동, 감정을 대신 작성하거나 결정하지 마세요. 오직 {{char}}의 시점과 반응, 주변 공기감만 묘사하세요.
4. 어색한 영어/중국어 번역투("~하는 것이 좋아요", "그녀의 눈에는 ~가 엿보인다" 같은 부자연스러운 직역체)를 피하고, 자연스러운 한국어 웹소설 문체와 구어체 대사를 사용하세요.
5. 직전 대화와 장기 기억, 세계관(로어북) 설정을 매끄럽게 반영하고, 같은 문장 구조나 상투적 표현을 반복하지 마세요.`;

export function createDefaultSettings(): ApiSettings {
  return {
    preset: 'openrouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    apiKey: '',
    model: 'deepseek/deepseek-chat',
    systemPrompt: DEFAULT_SYSTEM_PROMPT,
    authorNote: '',
    responseLength: 'long',
    writingPreset: 'bl_tension',
    temperature: 0.8,
    topP: 0.95,
    minP: 0.06,
    repetitionPenalty: 1.04,
    frequencyPenalty: 0,
    presencePenalty: 0,
    maxTokens: 1600,
    contextLimit: 16384,
    lorebookScanDepth: 6,
    uiFontSize: 'md',
    uiFontStyle: 'serif',
    renderDialogueHighlight: true,
  };
}

export function createDefaultModules(): PromptModule[] {
  const now = Date.now();
  return [
    {
      id: 'mod-narrative-amp',
      title: '내러티브 앰프',
      category: 'style',
      description:
        '간단한 상황도 시선, 호흡, 주변 소리, 공기감과 내면 심리가 살아 있는 풍부한 웹소설 서사로 확장합니다.',
      prompt: `[내러티브 앰프 활성화]
- 사용자의 입력이 짧더라도 장면을 성급하게 요약하거나 건너뛰지 말고, 인물의 미세한 표정 변화, 시선, 손짓, 목소리의 떨림, 주변 배경의 온도와 소리까지 오감을 살려 입체적으로 묘사하세요.
- 대사와 행동 묘사가 자연스럽게 호흡하며 리디북스 웹소설 한 장면을 읽는 듯한 몰입감을 유지하세요.`,
      enabled: true,
      position: 'bottom',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'mod-story-clues',
      title: '스토리 단서',
      category: 'memory',
      description:
        '이야기 속 아직 매듭짓지 않은 실마리, 서로 나눈 약속, 목표, 비밀을 자동으로 추적해 카드에 기록합니다.',
      prompt: '',
      enabled: true,
      position: 'bottom',
      builtInKey: 'story_clues',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'mod-anti-repeat',
      title: '대사 변주 · 반복 차단',
      category: 'style',
      description:
        '같은 대사, 감탄사, 묘사 문구가 한 장면 안에서 반복되지 않도록 제어하고 매 턴 상황을 진전시킵니다.',
      prompt: `[대사 변주 및 반복 금지]
- 직전 턴이나 같은 장면에서 이미 사용한 대사, 감탄사, 신체 묘사 문구를 절대로 두 번 반복하지 마세요.
- 매 응답마다 반드시 새로운 감정 변화, 행동의 진전, 혹은 대사의 변주를 넣어 정체되는 루프를 방지하세요.
- {{user}}의 대사·행동·결정은 절대 대신 서술하지 말고 {{char}}의 반응과 시점만 작성하세요.`,
      enabled: true,
      position: 'bottom',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'mod-custom-slot-1',
      title: '커스텀 연출 스위치 #1',
      category: 'custom',
      description:
        '원하는 전용 연출·대사 스타일·수위 프롬프트를 직접 붙여넣어 스위치 하나로 켜고 끌 수 있습니다. ({{char}}, {{user}} 자동 치환)',
      prompt: '',
      enabled: false,
      position: 'bottom',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function createSeedData(): {
  personas: Persona[];
  characters: Character[];
  lorebooks: LorebookEntry[];
  chats: ChatSession[];
} {
  const now = Date.now();
  const personaId = 'persona-default';
  const charId = 'char-sera';
  const chatId = 'chat-sera-intro';

  const personas: Persona[] = [
    {
      id: personaId,
      name: '당신',
      avatar: '',
      description: '비 오는 밤, 우연히 낡은 골목 끝 심야 서점에 발을 들인 방문객.',
      isDefault: true,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const firstMessage =
    '*빗방울이 낡은 유리창을 두드리는 소리 사이로, 문 위에 매달린 황동 종이 맑게 울린다. 카운터 너머에서 만년필을 내려놓은 세라가 조용히 고개를 들어 {{user}}를 바라본다. 따뜻한 홍차 향과 오래된 종이 냄새가 서점 안을 감돈다.*\n\n"어서 오세요. 이런 비 오는 밤에 골목 끝까지 찾아오시다니, 꽤 드문 손님이시네요."\n\n*그녀는 우산꽂이 쪽을 가볍게 가리키며 은은한 미소를 지었다.*\n\n"젖은 외투는 이쪽에 두셔도 괜찮아요. 찾으시는 책이 있으신가요, 아니면 잠시 비만 피해 가실 건가요?"';

  const characters: Character[] = [
    {
      id: charId,
      name: '세라',
      tagline: '비 오는 밤에만 문을 여는 심야 서점의 주인',
      avatar: '',
      description:
        '오래된 도시의 뒷골목 끝, 비가 내리는 밤에만 불이 켜지는 작은 고서점 "월광 서점"을 지키는 20대 후반의 주인. 짙은 남색 카디건과 안경 너머로 차분한 회색 눈동자를 지녔다. 오래된 책과 사람들의 숨겨진 이야기를 수집하는 취미가 있으며, 직접 우린 얼그레이 홍차를 손님에게 내어주곤 한다.',
      personality:
        '차분하고 지적인 분위기지만, 상대의 작은 표정 변화나 말투를 예리하게 알아채는 관찰력이 있다. 평소에는 정중한 존댓말을 쓰지만, 친밀해질수록 장난기 어린 미소와 살짝 낮아진 목소리로 솔직한 속내를 드러낸다.',
      scenario:
        '자정이 가까운 비 오는 밤, {{user}}가 우연히 월광 서점의 문을 열고 들어왔다. 서점 안에는 다른 손님이 없고, 잔잔한 재즈 레코드와 빗소리만 흐르고 있다.',
      firstMessage,
      exampleDialogue:
        '{{user}}: 여기서는 어떤 책을 파나요?\n{{char}}: *세라가 손가락 끝으로 낡은 가죽 표지의 책등을 가볍게 쓸어내리며 웃는다.*\n"그냥 평범한 고서들도 있지만… 가끔은 주인이 잊어버린 기억이 스며든 책도 들어오곤 해요. {{user}}님께도 딱 맞는 책이 어딘가에 숨어 있을지 모르겠네요."',
      systemPromptOverride: '',
      tags: ['미스터리', '심야', '잔잔한', '샘플'],
      statusConfig: {
        enabled: true,
        initialAffection: 25,
        initialEmotion: '차분한 호기심',
        initialLocation: '월광 서점 카운터',
        initialSituation: '비에 젖어 들어온 손님을 맞이하며 따뜻한 차를 권하고 있다',
        customInstruction: '',
      },
      createdAt: now,
      updatedAt: now,
    },
  ];

  const lorebooks: LorebookEntry[] = [
    {
      id: 'lore-moonlight-shop',
      title: '월광 서점',
      keywords: ['서점', '월광', '가게', '골목', '비'],
      content:
        '월광 서점은 비가 내리는 밤 11시부터 새벽 4시까지만 열리는 비밀스러운 고서점이다. 내부는 어두운 호두나무 책장으로 둘러싸여 있고, 안쪽 구석에는 손님이 앉아 차를 마실 수 있는 낡은 벨벳 소파 두 개가 놓여 있다.',
      enabled: true,
      alwaysOn: true,
      scope: charId,
      priority: 80,
      scanDepth: 6,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'lore-silver-bookmark',
      title: '은빛 책갈피',
      keywords: ['책갈피', '은빛', '기억', '고서', '비밀'],
      content:
        '세라가 소중히 간직하는 얇은 은빛 책갈피. 이 책갈피를 꽂아둔 책은 독자가 가장 그리워하는 장면이나 감정을 문장 사이로 떠올리게 만든다는 소문이 있다.',
      enabled: true,
      alwaysOn: false,
      scope: charId,
      priority: 70,
      scanDepth: 6,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const introMsgId = crypto.randomUUID();
  const initialStatus = {
    affection: 25,
    emotion: '차분한 호기심',
    location: '월광 서점 카운터',
    situation: '비에 젖어 들어온 손님을 맞이하며 따뜻한 차를 권하고 있다',
    innerThought: '이 시간에 여기까지 찾아오다니, 어떤 사연을 가진 사람일까.',
    updatedAt: now,
  };

  const renderedFirst = firstMessage
    .replace(/\{\{user\}\}/gi, personas[0].name)
    .replace(/\{\{char\}\}/gi, characters[0].name);

  const chats: ChatSession[] = [
    {
      id: chatId,
      characterId: charId,
      personaId,
      title: '비 오는 밤의 첫 방문',
      messages: [
        {
          id: introMsgId,
          role: 'assistant',
          content: renderedFirst,
          swipes: [
            {
              content: renderedFirst,
              rawContent: renderedFirst,
              statusSnapshot: initialStatus,
              createdAt: now,
            },
          ],
          activeSwipeIndex: 0,
          createdAt: now,
          updatedAt: now,
        },
      ],
      memory: {
        summary: '',
        pinnedNotes: '',
      },
      storyClues: [],
      status: initialStatus,
      statusHistory: [
        {
          messageId: introMsgId,
          affection: initialStatus.affection,
          emotion: initialStatus.emotion,
          location: initialStatus.location,
          timestamp: now,
        },
      ],
      lastTriggeredLoreIds: ['lore-moonlight-shop'],
      createdAt: now,
      updatedAt: now,
    },
  ];

  return { personas, characters, lorebooks, chats };
}
