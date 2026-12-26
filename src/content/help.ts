// Where a student can turn for help. Every fact below was read on the service's own page
// or in the «Ти як?» list of helplines on the date in HELP_CHECKED — nothing is from memory
// and nothing is taken from a search-result summary.
// Before changing or adding an entry, open its sources again and update the date.
//
// `free` and `anonymous` are set only where a page that was read says so in words:
//   • child line — «анонімно і конфіденційно» is on la-strada.org.ua; «дзвінки безкоштовні» is
//     written in the list only next to 116 111, so it is in that number's note, not a badge;
//   • 15-47 — the list says «цілодобово, дзвінки безкоштовні». Anonymity and "violence against
//     children" were seen only in a search summary of 2020–2023 government news, so they are
//     not claimed here; open the line's official page before adding them back;
//   • 116 123 / 0 800 500 335 — free on both pages, anonymity is not stated on either.
// `false` means "not stated on the pages read": the panel shows no badge, never "paid".
//
// Deliberately NOT listed (checked 2026-12-09):
//   • Lifeline Ukraine 7333 — its own site says the line is on pause
//     («Робота гарячої лінії на паузі… тимчасово не приймають звернення»).

type Bi = { uk: string; en: string };

export interface HelpPhone {
  /** Text shown on the button. */
  text: string;
  /** `tel:` link. */
  tel: string;
  /** How the number can be reached, as its source words it. */
  note?: Bi;
}

export interface HelpService {
  id: string;
  name: Bi;
  /** Who the service is for and with what — taken from its source. */
  forWhat: Bi;
  phones: HelpPhone[];
  url?: string;
  /** Extra link, e.g. Telegram. */
  extraUrl?: { label: string; href: string };
  hours: Bi;
  free: boolean;
  anonymous: boolean;
  /** Pages the facts were read on. */
  sources: string[];
  checked: string;
}

export const HELP_CHECKED = '2026-12-09';

const LA_STRADA = 'https://la-strada.org.ua/garyachi-liniyi';
const TY_YAK = 'https://howareu.com/hot-lines';

export const HELP_SERVICES: HelpService[] = [
  {
    id: 'child-line',
    name: {
      uk: 'Національна гаряча лінія для дітей та молоді (ГО «Ла Страда-Україна»)',
      en: 'National Hotline for Children and Youth (La Strada-Ukraine)',
    },
    forWhat: {
      uk: 'Діти, підлітки та студентська молодь можуть анонімно і конфіденційно отримати підтримку в будь-яких складних життєвих ситуаціях.',
      en: 'Children, teenagers and students can get support, anonymously and confidentially, in any difficult life situation.',
    },
    phones: [
      { text: '116 111', tel: 'tel:116111', note: { uk: 'з мобільного, цілодобово, дзвінки безкоштовні', en: 'from a mobile, 24/7, calls are free' } },
      { text: '0 800 500 225', tel: 'tel:0800500225', note: { uk: 'з мобільного або стаціонарного', en: 'from a mobile or a landline' } },
    ],
    url: LA_STRADA,
    extraUrl: { label: 'Telegram', href: 'https://t.me/CHL116111' },
    hours: { uk: '116 111 — цілодобово', en: '116 111 — 24/7' },
    free: false, // stated for 116 111 only — see that number's note
    anonymous: true,
    sources: [LA_STRADA, TY_YAK],
    checked: HELP_CHECKED,
  },
  {
    id: 'teenergizer',
    name: { uk: 'Teenergizer — онлайн-консультації', en: 'Teenergizer — online consultations' },
    forWhat: {
      uk: 'Психологічна підтримка підлітків онлайн: пишеш свою історію, а відповідають психологи та рівні консультанти. Не для термінових ситуацій — відповідь приходить не одразу.',
      en: 'Online psychological support for teenagers: you write your story, and psychologists and peer counsellors reply. Not for urgent situations — the reply does not come at once.',
    },
    phones: [],
    url: 'https://teenergizer.org/consultations/',
    hours: {
      uk: '09:00–23:00 за київським часом; відповідь — від 20 хвилин до 2 годин',
      en: '09:00–23:00 Kyiv time; a reply takes from 20 minutes to 2 hours',
    },
    free: true,
    anonymous: true,
    sources: ['https://teenergizer.org/consultations/'],
    checked: HELP_CHECKED,
  },
  {
    id: 'gov-1547',
    name: {
      uk: 'Гаряча лінія 15-47 з питань протидії торгівлі людьми та домашньому насильству',
      en: 'Hotline 15-47 on combating human trafficking and domestic violence',
    },
    forWhat: {
      uk: 'Якщо тебе чи когось із знайомих стосується домашнє насильство або торгівля людьми.',
      en: 'If domestic violence or human trafficking affects you or someone you know.',
    },
    phones: [{ text: '15-47', tel: 'tel:1547', note: { uk: 'цілодобово', en: '24/7' } }],
    hours: { uk: 'цілодобово', en: '24/7' },
    free: true,
    anonymous: false,
    sources: [TY_YAK],
    checked: HELP_CHECKED,
  },
  {
    id: 'la-strada-national',
    name: {
      uk: 'Національна гаряча лінія з попередження домашнього насильства, торгівлі людьми та ґендерної дискримінації (ГО «Ла Страда-Україна»)',
      en: 'National hotline on preventing domestic violence, human trafficking and gender discrimination (La Strada-Ukraine)',
    },
    forWhat: {
      uk: 'Психологічні та юридичні консультації, якщо тебе чи когось із близьких стосується домашнє насильство, ґендерно зумовлене насильство або торгівля людьми.',
      en: 'Psychological and legal advice if you or someone close to you is affected by domestic violence, gender-based violence or human trafficking.',
    },
    phones: [
      { text: '0 800 500 335', tel: 'tel:0800500335', note: { uk: 'з мобільного або стаціонарного, цілодобово', en: 'from a mobile or a landline, 24/7' } },
      { text: '116 123', tel: 'tel:116123', note: { uk: 'з мобільного, цілодобово', en: 'from a mobile, 24/7' } },
    ],
    url: LA_STRADA,
    hours: { uk: 'цілодобово', en: '24/7' },
    free: true,
    anonymous: false,
    sources: [LA_STRADA, TY_YAK],
    checked: HELP_CHECKED,
  },
  {
    id: 'ty-yak',
    name: { uk: '«Ти як?» — перелік гарячих ліній', en: '“How are you?” — list of helplines' },
    forWhat: {
      uk: 'Гарячі лінії, зібрані на сайті «Ти як?», — «для негайного звʼязку із професіоналами, готовими вас підтримати».',
      en: 'Helplines collected on the “How are you?” (Ty yak?) site — “for immediate contact with professionals ready to support you”.',
    },
    phones: [],
    url: TY_YAK,
    hours: { uk: '', en: '' },
    free: false,
    anonymous: false,
    sources: [TY_YAK],
    checked: HELP_CHECKED,
  },
];

/**
 * Words that tell a diary entry is about not wanting to live or about hurting oneself (Ukrainian, Russian,
 * English, with their common endings). The diary shows a warm card with the numbers above when it sees one.
 * The check runs on the device as the text is typed; nothing about it is stored or sent.
 */
const CRISIS = new RegExp(
  [
    // Ukrainian
    'су[її]цид', 'самогубств', 'самогубц', "(?:в|у)б['’ʼ]?(?:ити|ю|ити б) себе", 'не хоч(?:у|еться) (?:більше )?жити', 'хочу (?:по|в)мерти', 'покінч(?:ити|у) (?:і)?з собою', 'накласти на себе руки',
    'самоушкодж', '(?:по)?ріж(?:у|ати) себе', 'порізати себе', 'краще б мене не було', 'нема(?:є)? сенсу жити',
    // Russian
    'суицид', 'самоубийств', 'самоубийц', 'уб(?:ить|ью) себя', 'не хоч(?:у|ется) (?:больше )?жить', 'хочу (?:умереть|сдохнуть)', 'поконч(?:ить|у) с собой', 'наложить на себя руки',
    '(?:по)?реж(?:у|ать) себя', 'порезать себя', 'лучше бы меня не было', 'нет смысла жить',
    // English
    'suicid', 'kill(?:ing)? myself', '(?:want|wanna|wish) to die', 'wanna die', "(?:don['’]?t|do not) want to (?:live|be alive)", 'end(?:ing)? my life', 'end it all', 'self[- ]?harm', '(?:hurt|cut)(?:ting)? myself',
    'better off dead', 'no reason to live',
  ].join('|'),
  'i',
);
export const crisisWords = (text: string): boolean => CRISIS.test(text.replace(/\s+/g, ' '));
