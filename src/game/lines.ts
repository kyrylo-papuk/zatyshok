/**
 * What the room says: the avatar's own words when it does something by itself, its reminders of the next
 * lesson, and the kind words of the little surprises (a plane with a banner, a cat, a warm note).
 *
 * The Ukrainian lines never name the student's gender: no past tense and no short adjectives about them
 * ("ти важлива людина", "ти — молодець", not "ти найкращий"); the avatar speaks in the present or future.
 */
export type Lang = 'uk' | 'en';

export const pickOne = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

export const LINES = {
  uk: {
    study: ['Трохи позаймаюся 📚', 'Повторю конспект ✏️', 'Зроблю домашку, поки тихо', 'Ще одна задачка — і перерва'],
    play: ['Одну гру — і назад до справ 🎮', 'Пограю трішки 🎮', 'Хвилинка для гри 🕹️'],
    rest: ['Відпочину трошки ☕', 'Посиджу, послухаю музику 🎧', 'Перепочинок — теж справа', 'Просто посиджу в тиші'],
    window: ['Гарно там 🌤️', 'Подивлюся у вікно', 'Цікаво, що там надворі?', 'Який вид сьогодні!'],
    windowNight: ['Зорі сьогодні яскраві ✨', 'Тиха ніч за вікном 🌙'],
    cat: (name: string) => [`${name}, іди сюди 🐾`, `Хто тут такий пухнастий? ${name}!`, `${name} муркоче 💛`, 'Погладжу котика 🐱'],
    plant: ['Поллю квіти 🌱', 'Рослинкам теж треба води 💧', 'Ростіть, мої зелені 🌿'],
    stretch: ['Треба розімʼятися 🙆', 'Потягнуся трохи', 'Спина каже «дякую» 🙂'],
    dance: ['Люблю цю пісню 🎵', 'Трохи потанцюю 💃', 'Під таку музику не всидіти 🎶'],
    floor: ['Посиджу тут, на килимку', 'Тут затишно 🙂'],
    bed: ['Вже пізно. Час спати 🌙', 'Сон — це суперсила. На добраніч 😴', 'Завтра буде новий день. Сплю 🌙'],
    morning: ['Доброго ранку! ☀️', 'Новий день — нові сили ☀️', 'Ранок! Час потягнутися 🙆'],
    soon: (mins: number, title: string) =>
      mins > 10 ? `Через ${mins} хв — ${title}. Ще встигну перепочити ☕` : mins > 5 ? `Через ${mins} хв — ${title}. Можна потроху готуватися 📚` : `Через ${mins} хв — ${title}. Сяду за стіл 📚`,
    now: (title: string) => `Починається: ${title} ✨`,
    /** Kind words, said to the student. */
    kind: [
      'Ти важлива людина 💛',
      'Тебе люблять ❤️',
      'Ти — молодець!',
      'У тебе все вийде ✨',
      'Відпочивати — теж важливо 🌿',
      'Ти робиш більше, ніж здається 🌟',
      'Поруч є люди, які тебе підтримують 🤝',
      'Дихай глибше. Усе буде добре 🫶',
      'Пишаємося тобою! 🎉',
      'Сьогоднішній день — уже маленька перемога ☀️',
    ],
    /** Short enough for the banner behind a plane (the pixel font has no emoji; the banner adds its own heart). */
    banner: ['Ти найкраща людина!', 'Тебе люблять!', 'Ти важлива людина!', 'Ти — молодець!', 'У тебе все вийде!', 'Обіймаємо тебе!'],
    /** The avatar says it to itself. */
    self: ['Я впораюся. Крок за кроком 🙂', 'Мені можна відпочивати', 'Я роблю все, що можу, — і цього досить', 'Сьогодні я молодець 💪'],
    /** What is inside a parcel left by the door: warm and a little silly. */
    parcel: [
      'Вам посилка! Усередині: звання найкращої людини дня 🏆',
      'Доставка сердечок ❤️❤️❤️ Підпис: від усіх, хто тебе любить',
      'Вітаємо, перемога твоя! Приз — гарний настрій на весь день 🎉',
      'Прогноз із майбутнього: колись у тебе буде мільйон. А поки що тримай обійми 🤗',
      'Усередині порожньо… бо найцінніше в цій кімнаті — це ти ✨',
      'Офіційний лист: тобі дозволено відпочити. Печатка, підпис 📜',
      'Замовлення №1: одна порція віри в себе. Оплачено 💛',
      'Кіт просив передати: ти найкраща людина в цій квартирі 🐾',
      'Сертифікат на одну велику мрію. Термін дії — завжди 🌟',
      'Таємний шанувальник пише: «Ти класно тримаєшся!» 💌',
    ],
    purrs: (name: string, word: string) => `${name} муркоче: «${word}»`,
  },
  en: {
    study: ['Time to study a little 📚', 'Going over my notes ✏️', 'Homework while it is quiet', 'One more problem, then a break'],
    play: ['One game, then back to work 🎮', 'Playing for a bit 🎮', 'A minute for a game 🕹️'],
    rest: ['Taking a little rest ☕', 'Sitting back with some music 🎧', 'A break is work too', 'Just sitting in the quiet'],
    window: ['It is lovely out there 🌤️', 'Looking out of the window', 'I wonder what is going on outside', 'What a view today!'],
    windowNight: ['The stars are bright tonight ✨', 'A quiet night outside 🌙'],
    cat: (name: string) => [`${name}, come here 🐾`, `Who is this fluffy one? ${name}!`, `${name} is purring 💛`, `Time to stroke the cat 🐱`],
    plant: ['Watering the plants 🌱', 'The plants are thirsty too 💧', 'Grow, my green friends 🌿'],
    stretch: ['Time for a stretch 🙆', 'A little stretch', 'My back says thank you 🙂'],
    dance: ['I love this song 🎵', 'A little dance 💃', 'Can’t sit still to this 🎶'],
    floor: ['I’ll sit here on the rug', 'It is cosy here 🙂'],
    bed: ['It is late. Time to sleep 🌙', 'Sleep is a superpower. Good night 😴', 'Tomorrow is a new day. Off to bed 🌙'],
    morning: ['Good morning! ☀️', 'A new day, new energy ☀️', 'Morning! Time to stretch 🙆'],
    soon: (mins: number, title: string) =>
      mins > 10 ? `${title} in ${mins} min. Time for a short rest first ☕` : mins > 5 ? `${title} in ${mins} min. I can start getting ready 📚` : `${title} in ${mins} min. I’ll sit down at my desk 📚`,
    now: (title: string) => `${title} is starting ✨`,
    kind: [
      'You matter 💛',
      'You are loved ❤️',
      'You are doing great!',
      'You’ve got this ✨',
      'Resting matters too 🌿',
      'You do more than you think 🌟',
      'There are people who have your back 🤝',
      'Breathe. It is going to be okay 🫶',
      'We are proud of you! 🎉',
      'Getting through today is a small win ☀️',
    ],
    banner: ['You are the best!', 'You are loved!', 'You matter!', 'You are doing great!', 'You’ve got this!', 'Sending you a hug!'],
    self: ['I can do this, step by step 🙂', 'It is okay for me to rest', 'I am doing my best, and that is enough', 'I am doing great today 💪'],
    parcel: [
      'A parcel for you! Inside: the title of best person of the day 🏆',
      'A delivery of hearts ❤️❤️❤️ Signed: everyone who loves you',
      'Congratulations, you win! The prize is a good mood for the whole day 🎉',
      'A forecast from the future: one day you will be a millionaire. For now, here is a hug 🤗',
      'It is empty inside… because the most precious thing in this room is you ✨',
      'An official letter: you are allowed to rest. Stamped and signed 📜',
      'Order no. 1: one portion of belief in yourself. Paid for 💛',
      'The cat asked me to say: you are the best person in this flat 🐾',
      'A voucher for one big dream. Valid forever 🌟',
      'A secret admirer writes: “You are holding up great!” 💌',
    ],
    purrs: (name: string, word: string) => `${name} purrs: “${word}”`,
  },
};
