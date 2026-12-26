export type Bi = { uk: string; en: string };

export interface BreathPhase {
  /** Phase word shown on screen. */
  word: Bi;
  seconds: number;
  /** Does the shape grow, shrink, or stay as it is. */
  move: 'grow' | 'shrink' | 'hold';
}

export interface BreathExercise {
  kind: 'breath';
  id: 'exhale' | 'box';
  title: Bi;
  blurb: Bi;
  intro: Bi;
  phases: BreathPhase[];
  rounds: number;
}

export interface StepsExercise {
  kind: 'steps';
  id: 'senses' | 'body' | 'notice';
  title: Bi;
  blurb: Bi;
  intro: Bi;
  steps: Bi[];
}

export type Exercise = BreathExercise | StepsExercise;

/**
 * In the steps, *a word between stars* is the one to lean on: the panel shows it in the accent colour.
 * (CalmPanel.accent turns the stars into <strong class="accent">.)
 */
export const BREATH_NOTE: Bi = {
  uk: 'Якщо в тебе астма чи бувають панічні атаки, спершу порадься з лікарем. Якщо паморочиться голова — зупинись і дихай як зазвичай.',
  en: 'If you have asthma or panic attacks, talk to a doctor first. If you feel dizzy, stop and breathe as usual.',
};

export const EXERCISES: Exercise[] = [
  {
    kind: 'breath',
    id: 'exhale',
    title: { uk: 'Повільний видих', en: 'Slow exhale' },
    blurb: { uk: 'Вдих на 3, видих на 5. Кілька хвилин тиші.', en: 'Breathe in for 3, out for 5. A few quiet minutes.' },
    intro: {
      uk: 'Сядь зручно. Дихай спокійно й не напружуйся. Видих трохи *довший* за вдих.',
      en: 'Sit comfortably. Breathe gently and do not strain. The out-breath is a little *longer* than the in-breath.',
    },
    phases: [
      { word: { uk: 'Вдих', en: 'Breathe in' }, seconds: 3, move: 'grow' },
      { word: { uk: 'Видих', en: 'Breathe out' }, seconds: 5, move: 'shrink' },
    ],
    rounds: 8,
  },
  {
    kind: 'breath',
    id: 'box',
    title: { uk: 'Дихання квадратом', en: 'Box breathing' },
    blurb: { uk: 'Вдих, пауза, видих, пауза: по 4 секунди.', en: 'In, pause, out, pause: 4 seconds each.' },
    intro: {
      uk: 'Сядь зручно. Кожна сторона квадрата триває чотири секунди. Якщо пауза незручна, зроби її коротшою.',
      en: 'Sit comfortably. Each side of the square lasts four seconds. If a pause feels uncomfortable, make it shorter.',
    },
    phases: [
      { word: { uk: 'Вдих', en: 'Breathe in' }, seconds: 4, move: 'grow' },
      { word: { uk: 'Пауза', en: 'Hold' }, seconds: 4, move: 'hold' },
      { word: { uk: 'Видих', en: 'Breathe out' }, seconds: 4, move: 'shrink' },
      { word: { uk: 'Пауза', en: 'Hold' }, seconds: 4, move: 'hold' },
    ],
    rounds: 5,
  },
  {
    kind: 'steps',
    id: 'senses',
    title: { uk: '5-4-3-2-1', en: '5-4-3-2-1' },
    blurb: { uk: 'Повернись до «тут і зараз» через відчуття.', en: 'Come back to the here and now through your senses.' },
    intro: {
      uk: 'Іди крок за кроком, не поспішай. Можна називати подумки або вголос.',
      en: 'Go step by step, no rush. You can name things in your head or out loud.',
    },
    steps: [
      { uk: 'Назви *5 речей*, які ти *бачиш*.', en: 'Name *5 things* you can *see*.' },
      { uk: 'Назви *4 речі*, яких можна *торкнутися*.', en: 'Name *4 things* you can *touch*.' },
      { uk: 'Назви *3 звуки*, які ти *чуєш*.', en: 'Name *3 sounds* you can *hear*.' },
      { uk: 'Назви *2 запахи*, які ти відчуваєш.', en: 'Name *2 things* you can *smell*.' },
      { uk: 'Назви *1 смак* або *1 хорошу річ* про себе.', en: 'Name *1 taste*, or *1 good thing* about yourself.' },
    ],
  },
  {
    kind: 'steps',
    id: 'body',
    title: { uk: 'Заземлення тілом', en: 'Grounding through the body' },
    blurb: { uk: 'Кілька простих рухів, щоб відчути опору.', en: 'A few simple movements to feel steady.' },
    intro: {
      uk: 'Робитимемо по одному маленькому кроку. Рухайся в зручному для тебе темпі.',
      en: 'We will take one small step at a time. Move at a pace that feels good to you.',
    },
    steps: [
      { uk: 'Притисни *стопи до підлоги* й відчуй, як вона тебе тримає.', en: 'Press your *feet into the floor* and notice how it holds you.' },
      { uk: '*Повільно* притисни долоні одна до одної на кілька секунд, а потім *відпусти*.', en: '*Slowly* press your palms together for a few seconds, then *let go*.' },
      { uk: '*Потягнись* руками вгору, наскільки зручно.', en: '*Stretch* your arms up, as far as feels comfortable.' },
      { uk: '*Озирнись* навколо й скажи собі, *де ти* і який сьогодні день.', en: '*Look around* and tell yourself *where you are* and what day it is.' },
      { uk: 'Зроби один *повільніший* видих.', en: 'Take one *slower* breath out.' },
    ],
  },
  {
    kind: 'steps',
    id: 'notice',
    title: { uk: 'Допитливе спостереження', en: 'Curious noticing' },
    blurb: { uk: 'Одна річ, одна хвилина, свіжий погляд.', en: 'One object, one minute, fresh eyes.' },
    intro: {
      uk: 'Обери будь-який предмет поруч: кружку, олівець, листок. Дивись на нього так, ніби бачиш уперше.',
      en: 'Pick any object nearby: a mug, a pencil, a leaf. Look at it as if you are seeing it for the first time.',
    },
    steps: [
      { uk: 'Який у нього *колір*? Скільки відтінків ти можеш помітити?', en: 'What *colour* is it? How many shades can you notice?' },
      { uk: 'Яка в нього *форма*? Де лінії рівні, а де округлі?', en: 'What *shape* is it? Where are the lines straight and where are they round?' },
      { uk: 'Де на ньому *світло*, а де *тінь*?', en: 'Where is the *light* on it, and where is the *shadow*?' },
      { uk: 'Якщо можна, *торкнись*: яка поверхня, яка вага, тепла чи прохолодна?', en: 'If you can, *touch* it: what is the surface like, how heavy is it, warm or cool?' },
      { uk: 'Коли думки відлітають, *це нормально*. Просто *мʼяко* повертайся до предмета.', en: 'When your thoughts wander, *that is okay*. Just *gently* come back to the object.' },
    ],
  },
];
