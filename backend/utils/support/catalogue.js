// What a school can record about a child who needs more than the usual, and what it can offer them.
//
// Two lists, kept apart on purpose.
//
//   NEEDS are about the child. They are sensitive: a diagnosis belongs to the family, and most staff have no
//   business reading one. They sit behind consent and are shown only to the people named on the plan.
//
//   ADJUSTMENTS are about what the school does differently. A class teacher needs "sits at the front, gets extra
//   time, instructions one at a time" and does not need to know why. So adjustments travel to whoever teaches the
//   child, while the reason stays with the few who need it.
//
// The adjustment categories follow the ones special-education practice has settled on — presentation, response,
// timing, setting, materials — with behaviour and sensory support added, because those are what Pakistani
// resource-room teachers actually describe.
//
// FACILITIES are about the building and the staff: ramps, an accessible toilet, a resource room, a shadow teacher.
// Pakistani survey work keeps finding these are what decides whether a child can attend at all, so a school
// records what it genuinely has and admissions can answer honestly instead of guessing.

const NEEDS = [
  { id: 'vision', label: 'Sight', note: 'Low vision, blindness, or a condition that affects seeing the board or a book.' },
  { id: 'hearing', label: 'Hearing', note: 'Deafness or partial hearing, with or without a hearing aid.' },
  { id: 'mobility', label: 'Moving about', note: 'Uses a wheelchair, crutches or a caliper, or tires quickly.' },
  { id: 'speech', label: 'Speech and language', note: 'Difficulty speaking or being understood, or understanding speech.' },
  { id: 'learning', label: 'Learning', note: 'Reading, writing or number work well behind the class, including dyslexia and dyscalculia.' },
  { id: 'attention', label: 'Attention and activity', note: 'Finds it hard to settle, to wait, or to hold attention.' },
  { id: 'social', label: 'Social communication', note: 'Includes autism. Finds people, change and noise hard to manage.' },
  { id: 'intellectual', label: 'Intellectual disability', note: 'Learns much more slowly across everything, and needs work set at a different level.' },
  { id: 'medical', label: 'A long-term medical condition', note: 'Epilepsy, diabetes, asthma, a heart condition, anything needing a plan in school.' },
  { id: 'emotional', label: 'Emotional and behavioural', note: 'Distress, anxiety or anger that gets in the way of learning.' },
  { id: 'gifted', label: 'Working far ahead', note: 'Needs harder work rather than easier. A support plan is still the right place for it.' },
];

const ADJUSTMENTS = [
  // how the work is put in front of the child
  { id: 'front-seat', cat: 'presentation', label: 'Sits at the front', forNeeds: ['vision', 'hearing', 'attention'] },
  { id: 'large-print', cat: 'presentation', label: 'Large print or a bigger font', forNeeds: ['vision'] },
  { id: 'braille', cat: 'presentation', label: 'Braille or a tactile version', forNeeds: ['vision'] },
  { id: 'read-aloud', cat: 'presentation', label: 'Questions read aloud', forNeeds: ['vision', 'learning'] },
  { id: 'sign-support', cat: 'presentation', label: 'Sign language support', forNeeds: ['hearing'] },
  { id: 'written-instructions', cat: 'presentation', label: 'Instructions in writing as well as spoken', forNeeds: ['hearing', 'attention', 'social'] },
  { id: 'one-step', cat: 'presentation', label: 'Instructions one step at a time', forNeeds: ['attention', 'intellectual', 'social'] },
  // how the child answers
  { id: 'scribe', cat: 'response', label: 'Somebody writes the answers down', forNeeds: ['mobility', 'learning'] },
  { id: 'oral-answers', cat: 'response', label: 'May answer out loud instead of in writing', forNeeds: ['learning', 'mobility'] },
  { id: 'typed', cat: 'response', label: 'May type instead of writing by hand', forNeeds: ['mobility', 'learning'] },
  { id: 'fewer-questions', cat: 'response', label: 'Fewer questions, same marks', forNeeds: ['learning', 'intellectual', 'medical'] },
  // time
  { id: 'extra-time', cat: 'timing', label: 'Extra time', forNeeds: ['vision', 'learning', 'mobility', 'attention', 'intellectual'] },
  { id: 'rest-breaks', cat: 'timing', label: 'Rest breaks, with the clock stopped', forNeeds: ['medical', 'attention', 'emotional'] },
  { id: 'split-paper', cat: 'timing', label: 'A long paper split across sittings', forNeeds: ['medical', 'attention'] },
  { id: 'late-start', cat: 'timing', label: 'May arrive later, for treatment or transport', forNeeds: ['medical', 'mobility'] },
  // where
  { id: 'separate-room', cat: 'setting', label: 'Sits the paper in a separate room', forNeeds: ['attention', 'social', 'emotional'] },
  { id: 'small-group', cat: 'setting', label: 'Works in a small group', forNeeds: ['learning', 'intellectual', 'social'] },
  { id: 'ground-floor', cat: 'setting', label: 'Lessons on the ground floor', forNeeds: ['mobility', 'medical'] },
  { id: 'quiet-corner', cat: 'setting', label: 'A quiet place to go to', forNeeds: ['social', 'emotional', 'attention'] },
  // what the child uses
  { id: 'hearing-aid', cat: 'materials', label: 'Hearing aid or an FM loop', forNeeds: ['hearing'] },
  { id: 'magnifier', cat: 'materials', label: 'Magnifier or a screen reader', forNeeds: ['vision'] },
  { id: 'calculator', cat: 'materials', label: 'May use a calculator', forNeeds: ['learning', 'intellectual'] },
  { id: 'own-device', cat: 'materials', label: 'Brings their own device', forNeeds: ['vision', 'mobility', 'learning'] },
  { id: 'adapted-furniture', cat: 'materials', label: 'A chair or desk set up for them', forNeeds: ['mobility'] },
  { id: 'adapted-materials', cat: 'materials', label: 'Worksheets adapted to their level', forNeeds: ['learning', 'intellectual'] },
  // the people around the child
  { id: 'shadow-teacher', cat: 'people', label: 'A shadow teacher beside them', forNeeds: ['social', 'intellectual', 'attention', 'mobility'] },
  { id: 'resource-room', cat: 'people', label: 'Time in the resource room each week', forNeeds: ['learning', 'speech', 'intellectual'] },
  { id: 'speech-therapy', cat: 'people', label: 'Speech and language sessions', forNeeds: ['speech', 'social'] },
  { id: 'buddy', cat: 'people', label: 'A classmate who helps at break and in the corridor', forNeeds: ['vision', 'mobility', 'social'] },
  // how the day is handled
  { id: 'behaviour-plan', cat: 'behaviour', label: 'An agreed way of handling difficult moments', forNeeds: ['emotional', 'social', 'attention'] },
  { id: 'movement-breaks', cat: 'behaviour', label: 'May get up and move', forNeeds: ['attention', 'social'] },
  { id: 'warn-changes', cat: 'behaviour', label: 'Warned in advance about changes to the day', forNeeds: ['social', 'emotional'] },
  { id: 'no-cold-calling', cat: 'behaviour', label: 'Not asked to read or answer in front of the class unexpectedly', forNeeds: ['speech', 'emotional', 'social'] },
  // getting to school and out of it
  { id: 'transport-ramp', cat: 'access', label: 'A bus with a ramp, and a seat near the door', forNeeds: ['mobility'] },
  { id: 'early-dismissal', cat: 'access', label: 'Leaves a few minutes early to avoid the crush', forNeeds: ['mobility', 'social', 'medical'] },
  { id: 'lift-access', cat: 'access', label: 'May use the lift', forNeeds: ['mobility', 'medical'] },
  { id: 'medicine-in-school', cat: 'access', label: 'Medicine kept and given in school', forNeeds: ['medical'] },
];

const CATEGORIES = [
  { id: 'presentation', label: 'How work is given' },
  { id: 'response', label: 'How they answer' },
  { id: 'timing', label: 'Time' },
  { id: 'setting', label: 'Where they work' },
  { id: 'materials', label: 'What they use' },
  { id: 'people', label: 'People who help' },
  { id: 'behaviour', label: 'Handling the day' },
  { id: 'access', label: 'Getting about' },
];

// Which adjustments an exam officer must honour. These are the ones that change how a paper is sat, so they are
// carried into the exam access arrangements rather than left in a document nobody opens on the day.
const EXAM_ADJUSTMENTS = ['extra-time', 'rest-breaks', 'split-paper', 'scribe', 'oral-answers', 'typed', 'read-aloud', 'large-print', 'braille', 'separate-room', 'calculator', 'magnifier', 'sign-support', 'fewer-questions'];

// What a school has, rather than what a child needs. Pakistani survey work keeps finding these decide whether a
// child can attend at all, so admissions can answer a family honestly instead of guessing.
const FACILITIES = [
  { id: 'ramps', label: 'Ramps at every entrance', note: 'With a handrail, not just a slope.' },
  { id: 'accessible-toilet', label: 'An accessible toilet', note: 'Wide door, grab rails, reachable basin.' },
  { id: 'lift', label: 'A lift, or everything on one floor', note: '' },
  { id: 'wide-doors', label: 'Doorways and corridors a wheelchair fits through', note: '' },
  { id: 'resource-room', label: 'A resource room', note: 'A quiet room set up for small-group and one-to-one work.' },
  { id: 'resource-teacher', label: 'A trained resource or special-education teacher', note: '' },
  { id: 'shadow-teachers', label: 'Shadow teachers can be arranged', note: 'Whether the school provides them or allows a family to.' },
  { id: 'speech-therapist', label: 'A speech and language therapist visits', note: '' },
  { id: 'counsellor', label: 'A counsellor or psychologist', note: '' },
  { id: 'nurse', label: 'A nurse or trained first aider on site all day', note: '' },
  { id: 'assistive-devices', label: 'Assistive devices available', note: 'Magnifiers, hearing loops, tablets, switches.' },
  { id: 'adapted-materials', label: 'Adapted teaching materials', note: 'Large print, tactile, simplified worksheets.' },
  { id: 'sign-language', label: 'Somebody on the staff signs', note: '' },
  { id: 'accessible-transport', label: 'School transport that takes a wheelchair', note: '' },
  { id: 'adapted-furniture', label: 'Adjustable desks and chairs', note: '' },
  { id: 'quiet-space', label: 'A quiet space a child may go to', note: '' },
  { id: 'staff-training', label: 'Staff have had inclusion training', note: '' },
  { id: 'parking', label: 'Accessible drop-off and parking', note: '' },
];

const byId = (list) => new Map(list.map((x) => [x.id, x]));
const NEED = byId(NEEDS); const ADJ = byId(ADJUSTMENTS); const FAC = byId(FACILITIES);

// Adjustments a school might reasonably consider for these needs, so a plan starts from a suggestion rather than
// a blank page. It is only a prompt: the people who know the child choose.
const suggestFor = (needIds = []) => {
  const want = new Set(needIds);
  return ADJUSTMENTS.filter((a) => a.forNeeds.some((n) => want.has(n))).map((a) => a.id);
};

const catalogue = () => ({
  needs: NEEDS,
  adjustments: ADJUSTMENTS,
  categories: CATEGORIES,
  facilities: FACILITIES,
  examAdjustments: EXAM_ADJUSTMENTS,
  note: 'A need says something about the child and is private. An adjustment says what the school does differently and goes to whoever teaches them. Keep them apart.',
});

module.exports = { NEEDS, ADJUSTMENTS, CATEGORIES, FACILITIES, EXAM_ADJUSTMENTS, NEED, ADJ, FAC, suggestFor, catalogue };
