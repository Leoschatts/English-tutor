/* ---------- content ---------- */
const DIMS = {
  you: { label: 'About you', sens: 0 },
  routine: { label: 'Daily life', sens: 0 },
  friends: { label: 'Friends', sens: 0 },
  fun: { label: 'Fun and hobbies', sens: 0 },
  family: { label: 'Family', sens: 1 },
  colleagues: { label: 'People at work', sens: 1 },
  stories: { label: 'Memories and stories', sens: 1 },
  goals: { label: 'Goals and dreams', sens: 1 },
  partner: { label: 'Love and partner', sens: 2 },
  values: { label: 'What matters to you', sens: 2 },
  support: { label: 'Stress and support', sens: 3 }
};
const DEPTH_HINT = {
  1: 'light and factual (who, what, where)',
  2: 'a bit more detail: a recent moment, or what it is like',
  3: 'feelings and meaning: why it matters to them. Keep it gentle and clearly optional'
};
// One fixed session per day: a short check-in (part 1), then a real-life scenario (part 2).
// Frameworks behind the tutor (see TUTOR_METHOD): people cards (Gottman Love Maps), life story (McAdams),
// values/goals/obstacles (ACT domains), graded disclosure (Aron), reflective dialogue (Motivational Interviewing).
const PEOPLE_DIMS = ['partner', 'family', 'friends', 'colleagues'];
const KINDS = ['like', 'ritual', 'recent', 'joy', 'worry', 'dream'];
const KIND_DEPTH = { like: 1, ritual: 1, recent: 2, joy: 2, worry: 3, dream: 3 };
const KIND_LABEL = { like: 'What they are like', ritual: 'What you do together', recent: 'What is going on lately', joy: 'What makes them happy', worry: 'What weighs on them', dream: 'What they hope for' };
const KIND_HINT = {
  like: 'what this person is like, in the user\'s own words',
  ritual: 'something they regularly do together (a routine, a tradition, a place)',
  recent: 'something going on in this person\'s life lately',
  joy: 'what makes this person happy or proud',
  worry: 'something that has been weighing on this person lately (gentle, clearly optional)',
  dream: 'something this person hopes for in the future'
};
const STORY_KINDS = ['high', 'chapter', 'future', 'low', 'turning'];
const STORY_DEPTH = { high: 1, chapter: 2, future: 2, low: 3, turning: 3 };
const STORY_LABEL = { high: 'Proud or happy moment', chapter: 'Life chapter', future: 'Looking ahead', low: 'A hard time', turning: 'Turning point' };
const STORY_HINT = {
  high: 'a moment they felt really proud or happy',
  chapter: 'a chapter of their life (for example moving cities, starting their career, a big change)',
  future: 'how they imagine their life in a few years',
  low: 'a hard time they got through (only what they feel like sharing)',
  turning: 'a moment that changed their direction'
};
const ACT = { family: 'family', couple: 'their couple relationship', friends: 'friendships', work: 'work and career', growth: 'learning and personal growth', fun: 'fun and free time', health: 'taking care of themselves' };
const VK = { values: 'value', goals: 'goal', support: 'obstacle' }; // dim -> kind of item
const VK_DIM = { value: 'values', goal: 'goals', obstacle: 'support' };
const VK_DEPTH = { value: 2, goal: 2, obstacle: 3 };
const SLOTS = [{ id: 'daily', title: 'Today\'s session', type: 'daily', min: 8, turns: 8 }];
const CHECKIN_TURNS = 3;
const SCENARIOS = [
  'At a cafe, ordering something you have never tried',
  'Making weekend plans with a new friend',
  'Telling a coworker about your day',
  'Small talk with a neighbor in the elevator',
  'Calling to reschedule an appointment',
  'Recommending a movie or series to a friend',
  'Planning a trip together',
  'Sharing good news with a close friend',
  'Dealing with a delayed flight at the airport',
  'Meeting your friend\'s parents for the first time',
  'Asking a stranger for directions',
  'Giving your opinion in a team meeting'
];
const TYPE_DESC = {
  checkin: 'Check-in: a light chat about how they are and how the day is going (or went, if it is late). Match the time of day.',
  evening: 'Evening wind-down: ask about their day, what went well, what was hard, and let them tell small stories.',
  free: 'Open conversation about anything they feel like talking about.'
};
const DEF_SETTINGS = { name: '', tutor: 'Sam', tone: 'sharp', news: true, topics: [], custom: [], level: 'B1', pt: true, auto: true, rate: 1, voice: '', voiceId: '', voiceStyle: 'warm', engine: 'device', cloudVoiceId: '', theme: 'auto', hide: false, autosend: false };
const newProf = () => ({ dims: {}, threads: [], trust: 0, streak: 0, lastDay: '', minutes: 0, sessions: 0, done: {}, onboarded: false, hyp: null, pauseUntil: 0, practice: { patterns: {}, words: [] } });

