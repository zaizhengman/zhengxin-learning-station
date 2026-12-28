// 10 道基础测评题：只用于给学习起点/路线建议，不作就业或录取承诺。
export const QUESTIONS = [
  {
    id: 'q1', tag: '安全', chapter: 0,
    prompt: '检修电气设备前，第一步应该做什么？',
    options: ['直接拆线检查', '切断电源、验电并挂牌上锁', '戴一双绝缘手套就可以', '先通电看看哪里有问题'],
    answer: 1,
    explain: '停电、验电、挂牌上锁是电气检修的基本安全顺序。',
  },
  {
    id: 'q2', tag: '安全', chapter: 0,
    prompt: '发现有人触电，首先应该怎么做？',
    options: ['直接用手把人拉开', '切断电源，或用干燥绝缘物挑开电线，再急救', '往人身上泼水', '先拍照记录'],
    answer: 1,
    explain: '先脱离电源，救援者自身也要避免直接接触触电者。',
  },
  {
    id: 'q3', tag: '电工基础', chapter: 0,
    prompt: '三相异步电机要改变转向，正确做法是？',
    options: ['任意对调两根电源相线', '三根相线全部对调', '把电压调高一倍', '给电机并联电容'],
    answer: 0,
    explain: '任意对调两根相线即可改变旋转磁场方向，也就是改变转向。',
  },
  {
    id: 'q4', tag: '电工基础', chapter: 1,
    prompt: '用万用表测量线路电压时，表笔通常应该怎么接？',
    options: ['串联在线路中', '并联在被测两端，并先选合适量程', '怎样接都可以', '不用选量程，直接测'],
    answer: 1,
    explain: '测电压要并联；先选合适量程，不确定时先用较大量程并注意安全。',
  },
  {
    id: 'q5', tag: '电机基础', chapter: 1,
    prompt: '星三角降压启动的主要目的是什么？',
    options: ['提高电机转速', '降低启动电流', '增大启动转矩', '改变电机极对数'],
    answer: 1,
    explain: '星形启动时绕组电压降低，启动电流减小；运行后切换到三角形。',
  },
  {
    id: 'q6', tag: 'PLC 概念', chapter: 2,
    prompt: 'PLC 的输入端通常接哪一类元件？',
    options: ['接触器线圈', '按钮、开关、传感器触点', '电动机', '加热棒'],
    answer: 1,
    explain: '数字量输入常见的是按钮/开关/传感器触点；接触器线圈、电动机等属于输出负载。',
  },
  {
    id: 'q7', tag: 'PLC 逻辑', chapter: 2,
    prompt: '梯形图里的“自锁”通常是怎么实现的？',
    options: ['把启动按钮换成常闭触点', '用输出线圈的常开触点与启动按钮并联', '把停止按钮串联起来', '在回路上加一个定时器'],
    answer: 1,
    explain: '启动按钮并联输出线圈的常开触点，松开启动按钮后回路仍保持导通，这就是自锁。',
  },
  {
    id: 'q8', tag: '变频器', chapter: 3,
    prompt: '变频器改变三相异步电机转速，最主要是改变什么？',
    options: ['输出频率', '电源的相数', '电机极数', '机械负载大小'],
    answer: 0,
    explain: '变频器通过改变输出频率来改变同步转速；需要配合 V/f 或矢量控制。',
  },
  {
    id: 'q9', tag: '伺服', chapter: 3,
    prompt: '伺服驱动器常见的“三模式”不包括下面哪一项？',
    options: ['位置控制', '速度控制', '转矩控制', '温度控制'],
    answer: 3,
    explain: '伺服常见的是位置、速度、转矩三种控制模式，温度控制不是这里的“三模式”。',
  },
  {
    id: 'q10', tag: '模拟量', chapter: 3,
    prompt: '4–20 mA 模拟量信号里，4 mA 通常代表量程的什么位置？',
    options: ['0%（活零点）', '50%', '100%', '一定是断线故障'],
    answer: 0,
    explain: '4–20 mA 是“活零点”：4 mA 对应 0%，20 mA 对应 100%；低于 4 mA 可用来判断断线等异常。',
  },
];

const CHAPTERS = {
  0: { num: 0, title: '第 0 关 · 从 0 到 1', sub: '把电柜认全，建立电气安全感' },
  1: { num: 1, title: '第 1 关 · 电气基础搭建', sub: '元器件、工具、仪表、线缆与电柜工艺' },
  2: { num: 2, title: '第 2 关 · PLC 入门', sub: 'S7-1200、博途 V18、逻辑、通信与排故' },
  3: { num: 3, title: '第 3 关 · 核心进阶', sub: '模拟量、高速计数、运动控制、PID 与实战' },
  4: { num: 4, title: '第 4 关 · 组态联结', sub: '数据解析、通信组网、SCL、框架与触摸屏' },
  5: { num: 5, title: '第 5 关 · 系统集成', sub: '上位机、WinCC、数据库与项目交付' },
  7: { num: 7, title: '第 7 关 · 登峰选修', sub: '数学、电学、控制、机电、计算机与工程工具' },
};

const LEVELS = [
  { level: 0, label: '刚起步', summary: '别急着报班，先把第 0 关的电工安全和电学基础走一遍。', path: [0, 1, 2], firstBookCode: '0.0' },
  { level: 1, label: '有电气基础', summary: '你有一定的电气直觉，建议系统补齐第 1 关的元件与工艺，再上 PLC。', path: [1, 2, 3], firstBookCode: '1.1' },
  { level: 2, label: '可以开始 PLC', summary: '电气基础已经不是主要问题，建议把第 2 关的 S7-1200、梯形图与通信学扎实。', path: [2, 3, 4], firstBookCode: '2.1' },
  { level: 3, label: '可以进入核心进阶', summary: '你的基础足够进入第 3 关，重点补模拟量、运动控制和 PID 的实战。', path: [3, 4, 5], firstBookCode: '3.1' },
  { level: 4, label: '可以挑战高阶', summary: '你的基础不错，可以直接从第 4 关的数据解析开始，再补第 5 关系统集成；第 3 关只作可选复习。', path: [4, 5], firstBookCode: '4.1', reviewChapters: [3] },
];

function levelFor(score) {
  if (score <= 2) return 0;
  if (score <= 4) return 1;
  if (score <= 6) return 2;
  if (score <= 8) return 3;
  return 4;
}

function suggestedClassFor(score, profile = {}) {
  const engineering = profile.major === '工科相关';
  const college = ['大专', '本科及以上'].includes(profile.education);
  const hasExperience = ['做过实验/课程设计', '有现场经验'].includes(profile.experience);
  if (score >= 9 && engineering && college && hasExperience) return '可先了解高级班（需老师测评）';
  if (score >= 7 && engineering && college) return '进阶班（建议先试训 3 天）';
  if (score >= 5) return '基础班 / 进阶班先试训';
  if (score >= 3) return '基础班（或入门班先试水）';
  return '入门班先试水';
}

export function gradeAssessment(answers, profile = {}) {
  const arr = Array.isArray(answers) ? answers : [];
  const review = QUESTIONS.map((q, i) => {
    const selected = Number.isInteger(arr[i]) && arr[i] >= 0 && arr[i] < q.options.length ? arr[i] : -1;
    const correct = selected === q.answer;
    return {
      id: q.id, tag: q.tag, chapter: q.chapter, prompt: q.prompt,
      selected_index: selected, selected_text: selected >= 0 ? q.options[selected] : '未作答',
      correct_index: q.answer, correct_text: q.options[q.answer],
      correct, explain: q.explain,
    };
  });
  const score = review.filter((r) => r.correct).length;
  const total = QUESTIONS.length;
  const level = levelFor(score);
  const levelInfo = LEVELS[level];
  const start = levelInfo.path[0];
  const pathNums = levelInfo.path;
  const strong = [...new Set(review.filter((r) => r.correct).map((r) => r.tag))];
  const weak = [...new Set(review.filter((r) => !r.correct).map((r) => r.tag))];
  const suggestedClass = suggestedClassFor(score, profile);
  // 先补安全：前两道安全题只要错一道，首册改成 0.2，但主线档位保留。
  const safetyWrong = review.slice(0, 2).some((r) => !r.correct);
  const firstBookCode = safetyWrong ? '0.2' : levelInfo.firstBookCode;
  const watch = safetyWrong
    ? '先补 0.2 安全规范与防护；补完再接主线第一册。安全比进度更重要。'
    : (score >= 7 ? '基础题表现不错；建议先试训，由老师看真机操作后再定班型。' : '先按建议起点学 1–2 册，再来做一次测评；不用急着报班。');
  return {
    score, total, level, levelLabel: levelInfo.label,
    startChapter: start,
    firstBookCode,
    mainFirstBookCode: levelInfo.firstBookCode,
    safetyOverride: safetyWrong,
    safetyNote: safetyWrong ? '前两道安全题有错，先补 0.2 安全规范与防护；主线仍按你的分数档位保留。' : '',
    suggestedClass,
    summary: levelInfo.summary,
    nextStep: watch,
    suggestedPath: pathNums.map((num) => CHAPTERS[num]).filter(Boolean),
    reviewChapters: (levelInfo.reviewChapters || []).map((num) => CHAPTERS[num]).filter(Boolean),
    strong, weak,
    review,
  };
}

export function publicQuestions() {
  return QUESTIONS.map((q, index) => ({
    index, id: q.id, tag: q.tag, prompt: q.prompt, options: q.options,
  }));
}
