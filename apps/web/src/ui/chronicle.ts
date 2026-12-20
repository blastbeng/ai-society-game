/**
 * The chronicle, told in sentences.
 *
 * An event is a record: a kind and a bag of numbers, which is what the simulation
 * writes down and what a replay reads. A *person* cannot read that, and a
 * chronicle nobody can read is a chronicle nobody has. This module turns a record
 * into the one thing it means — what happened, to whom, where — and keeps the
 * numbers underneath, labelled, for whoever wants them.
 *
 * Two rules it exists to keep:
 *
 * - **nothing is authored here.** The sentences are built from the event's own
 *   fields: an event kind is an engine kind (`rain`, `birth`, `technique`), never
 *   a cultural one, and the names in the sentences are the world's own names,
 *   read from the bodies the chronicle is shown beside. A kind this file has
 *   never seen still renders — as its fields, labelled — because the chronicle
 *   must never show `undefined` or a wall of JSON.
 * - **no JSON ever reaches the screen.** Unknown keys are humanised
 *   (`windSpeed` → "Wind"), numbers are rounded for reading, and nested objects
 *   are walked one level deep with their path as a label.
 */

import type { ChronicleEvent } from '../types';
import type { Lang } from '../i18n';
import { factName } from './technique';

/** One labelled number of a record, as the details panel shows it. */
export interface Fact {
  label: string;
  value: string;
  /** The engine's own key, so the panel can group and order if it ever needs to. */
  key: string;
}

/** A person the record names, so the reader can be taken to them. */
export interface PersonRef {
  /** The engine's own key. It is what the map is asked for, never what is read. */
  id: string;
  /** The name the world gave, or null when nobody has named this body yet. */
  name: string | null;
}

/** One event, as a person reads it. */
export interface Story {
  /** The headline: what happened. */
  title: string;
  /** What the headline does not say: who, where, how. */
  lines: string[];
  /** Everything the record holds, labelled and formatted. */
  facts: Fact[];
  /**
   * Where it happened, in tiles, when the record carries a place. It is what
   * lets the reader go there: a chronicle that says *a fire* and not *where*
   * leaves the only question a reader of a world map has, unanswered.
   */
  place: { x: number; y: number } | null;
  /**
   * The people the record names, in the order it names them. The screen draws
   * their names as things to press; a body nobody has named yet is in the list
   * with `name: null`, because it is still one of the people it happened to.
   */
  cast: PersonRef[];
}

/** How the caller resolves a body id to the name the world gave it. */
export type NameOf = (id: string) => string | null;

const T = {
  en: {
    // kinds
    rain: 'Rain', snow: 'Snow', storm: 'Storm', fog: 'Fog', clear: 'The sky cleared',
    frost: 'Frost', heat: 'Heat', drought: 'Drought', wind: 'Wind', flood: 'Flooding',
    fire: 'Fire', fall: 'A fall from the sky',
    arrival: 'Arrival', ground: 'The ground moved', death: 'Death', injury: 'Injury',
    campSetOut: 'Set out for another ground', campTaken: 'Took another ground', campLeft: 'Left a ground',
    conflict: 'Conflict',
    conflictGrievance: 'Took food from another place’s ground',
    conflictQuiet: 'A grievance fell quiet',
    conflictExhausted: 'A grievance ended on spent ground',
    conflictYielded: 'A grievance ended as a place let go',
    conflictShared: '{n} tiles both places answer for',
    conflictLoss: 'lost {a} kcal and {b} kcal',
    conflictPresses: '{a} takes and {b} takes',
    conflictStays: 'one place left the ground to the other',
    birth: 'Birth', technique: 'An idea', word: 'A word', name: 'A name', collective: 'A decision',
    talk: 'A conversation', mourn: 'Mourning',
    norm: 'A practice', share: 'A meal handed over', weather: 'Weather',
    // A heap of matter somebody piled up. The record says it happened; what it
    // is *called* is a word the world invents, so the chronicle never supplies
    // one — the Codex holds the concept, the chronicle holds the act.
    structure: 'Matter raised',
    // sentences
    began: {
      rain: 'It began to rain over the place the band lives.',
      snow: 'It began to snow over the place the band lives.',
      storm: 'A storm broke over the place the band lives.',
      fog: 'Fog came down over the place the band lives.',
      clear: 'The rain stopped and the sky cleared.',
    },
    born: 'was born',
    bornOf: 'to',
    died: 'died',
    wasHurt: 'was hurt',
    wasBitten: 'was bitten',
    stoodBy: 'stood by',
    invented: 'worked something out:',
    rediscovered: 'brought back something the world had lost:',
    adopted: 'kept doing something that works:',
    learned: 'learned by watching:',
    rejected: 'gave up on something that did not work:',
    forgot: 'forgot',
    saidWord: 'learned the word',
    wordLost: 'and the word for it is gone',
    namedWord: 'named a thing the band does',
    namedPlace: 'named a place the band holds',
    namedPeople: 'named the people who had no name',
    namedGroup: 'named the group they belong to',
    people: 'A group apart',
    peopleSplit: 'A part of the band parted and took another ground',
    peopleSchism: 'A place parted from the group it stood in and keeps its ground',
    peopleEnded: 'A group that stood apart is no more',
    conflictPeoples: 'two groups stood on the two sides',
    peopleConflict: 'Wrongs between two groups',
    peopleConflictOpen: 'A record of wrongs opened between two groups',
    peopleConflictSpread: 'Another grievance joined the wrongs between two groups',
    peopleConflictCarried: 'A group that parted carries on the wrongs of the ground it keeps',
    peopleConflictQuiet: 'The wrongs between two groups fell quiet',
    peopleConflictEnded: 'The wrongs between two groups closed with one group gone',
    accord: 'An accord between two groups',
    accordMade: 'Two groups laid their wrongs down',
    accordKept: 'The accord between two groups held',
    accordBroken: 'The accord between two groups was broken',
    accordEnded: 'The accord ended with one group gone',
    placeWhyBorn: 'born here',
    placeWhyWhole: 'the whole place moved',
    placeWhyHunger: 'the hungry set out',
    peopleWhyWrong: 'the wrong broke the accord they had laid down',
    placeWhySpent: 'the ground was spent',
    placeWhySmall: 'the group was too small',
    placeWhyThin: 'the ground was getting thin',
    placeFootprint: '{n} tiles, elevation {lo}–{hi}',
    placeFootprintOne: '{n} tiles, elevation {lo}',
    decided: 'people decided together',
    joinedCarried: 'fell in with a decision',
    following: 'following',
    atSecondHand: 'the order had already changed hands',
    keptPractice: 'kept a practice',
    practiceGone: 'let a practice go',
    keptTogether: 'kept a practice together',
    practiceMissed: 'was let down',
    gaveMeal: 'handed a meal to',
    gaveMealBack: 'paid a meal back to',
    gaveKept: 'gave of what it had kept to',
    repaidKcal: '{kcal} kcal of what it owed',
    fireOut: 'A fire went out.',
    fireBurning: 'A fire is spreading.',
    stormFormed: 'A storm formed.',
    fallStruck: 'The ground was struck from the sky.',
    groundMoved: 'The ground was moved from outside.',
    groundWaterRose: 'water rose {depth} m over {share}% of it',
    groundWaterFell: 'water left {share}% of it',
    quakeStruck: 'The ground broke along a line.',
    ventOpened: 'The ground opened: a cone came up from below.',
    groundLevelled: 'The ground was levelled from outside.',
    groundFilled: 'A hollow was filled from outside.',
    groundSmoothed: 'The ground was raked from outside.',
    groundRaised: 'The ground was raised from outside.',
    bandArrived: 'A band arrived.',
    // A conversation between two inhabitants: the one record of the world that
    // is made of words rather than of quantities, so it is told as it happened.
    spokeWith: 'spoke with',
    firstTalk: 'the first time they spoke',
    // Raising matter: the world's own quantities (how much, how tall, how wide),
    // never a name for the thing raised.
    raisedMatter: 'raised matter into a heap',
    // The verdict of the trial a heap opens: what it returned against what its
    // hours cost. It is a measurement, not a name for the heap.
    heapPaid: 'found the heap repaid its hours',
    heapCostly: 'found the heap did not repay its hours',
    // labels
    facts: 'What was recorded',
    lbl: {
      temperature: 'Temperature', precipitation: 'Precipitation (mm/h)', precipitationKind: 'Falling as',
      humidity: 'Humidity (%)', pressure: 'Pressure (hPa)', cloud: 'Cloud cover (%)',
      windSpeed: 'Wind (m/s)', windFrom: 'Wind from', visibility: 'Visibility (km)',
      category: 'Sky', soil: 'Soil moisture', bodyId: 'Inhabitant', motherId: 'Mother',
      fatherId: 'Father', from: 'Learned from', mode: 'Learned by', fidelity: 'How much survived',
      wordFidelity: 'How much of the word survived', labelLost: 'Word lost in the telling',
      word: 'Word', kind: 'Kind', label: 'Name', signature: 'The idea', ruleId: 'Rule',
      conceptId: 'Concept', via: 'Decided by', realisations: 'Tries', wins: 'Successes',
      losses: 'Failures', net: 'Net (kcal)', state: 'State', cause: 'Cause', ageYears: 'Age (years)',
      heightM: 'Height (m)', massKg: 'Mass (kg)', adultHeightM: 'Adult height (m)',
      sex: 'Sex', x: 'Position', y: '', level: 'Height level', tiles: 'Area (tiles)',
      radiusTiles: 'Radius (tiles)', minutes: 'Minutes', at: 'Place', by: 'By', need: 'Need',
      action: 'Action', size: 'Minds', members: 'Who', diverged: 'Who disagreed',
      times: 'Times taken part in', keptFor: 'Kept for (days)',
      to: 'Joined', hops: 'Hands the order passed through', until: 'The order ends at (minute)',
      because: 'Why', holders: 'Minds holding it', heardBy: 'Minds that heard it',
      count: 'Named', names: 'Names', depth: 'How badly it was needed', giver: 'Given by',
      amount: 'Amount', reason: 'Reason', crop: 'Ground', biome: 'Land', height: 'Height (m)',
      slope: 'Slope', suspected: 'Suspected', unwitnessed: 'Nobody saw it', phase: 'Day',
      hour: 'Hour', totalMinutes: 'Minute', rediscoveredFrom: 'Lost since', lostAt: 'Lost in',
      since: 'Since', model: 'Mind that answered', source: 'From', target: 'Of',
      factor: 'Factor', outcome: 'Outcome', place: 'Place', clock: 'Moment',
      withId: 'With', topic: 'What about', spoken: 'What was said', first: 'First time',
      deadId: 'Who died', kcal: 'Energy (kcal)', surplus: 'Out of what was kept',
    } as Record<string, string>,
    // values
    val: {
      model: 'a mind', outcome: 'the band itself', network: 'a mind', cache: 'a mind',
      teaching: 'by being shown', imitation: 'by watching', invented: 'worked out',
      rediscovered: 'brought back', adopted: 'in use', rejected: 'given up',
      learned: 'learned', forgotten: 'forgotten', lost: 'lost', named: 'named',
      decided: 'decided', out: 'out', burning: 'burning', female: 'female', male: 'male',
      rain: 'rain', snow: 'snow', storm: 'storm', fog: 'fog', clear: 'clear sky',
      hail: 'hail', drizzle: 'drizzle', dry: 'dry', frost: 'frost', heat: 'heat',
      dehydration: 'thirst', starvation: 'hunger', hypothermia: 'cold', hyperthermia: 'heat',
      cold: 'cold', fire: 'fire', injury: 'an injury', age: 'old age', illness: 'illness',
      // A wound a disturbed animal laid on a body: the cause, in the body's own
      // physical vocabulary. What the animal is called is a word the world has to
      // invent (the lexicon), so the chronicle names only what happened.
      animal: 'a wild animal',
      unknown: 'unknown', none: '—',
      // What two people had between them, in the body layer's own name for it.
      water: 'water', food: 'food', warmth: 'warmth', rest: 'rest', pain: 'pain',
      kin: 'its own blood', knowledge: 'what it knows', company: 'nothing but company',
      // A decision that reached somebody who did not take it.
      carried: 'met by others',
      // What a body was doing, as the body layer names the verb.
      idle: 'wait', wander: 'walk', settle: 'settle', drink: 'drink', forage: 'look for food',
      sleep: 'sleep', shelter: 'shelter', nurse: 'nurse', mourn: 'mourn', share: 'take food to someone',
      repay: 'bring a meal back', build: 'raise matter',
    } as Record<string, string>,
    yes: 'yes', no: 'no', unnamed: 'someone unnamed',
  },
  it: {
    rain: 'Pioggia', snow: 'Neve', storm: 'Tempesta', fog: 'Nebbia', clear: 'Il cielo si è aperto',
    frost: 'Gelo', heat: 'Caldo', drought: 'Siccità', wind: 'Vento', flood: 'Allagamento',
    fire: 'Incendio', fall: 'Una caduta dal cielo', arrival: 'Arrivo', ground: 'La terra si è mossa', death: 'Morte',
    campSetOut: 'Partiti per un’altra terra', campTaken: 'Presa un’altra terra', campLeft: 'Lasciata una terra',
    conflict: 'Contesa',
    conflictGrievance: 'Preso cibo dalla terra di un altro luogo',
    conflictQuiet: 'Una contesa si è spenta nel silenzio',
    conflictExhausted: 'Una contesa è finita sulla terra esaurita',
    conflictYielded: 'Una contesa è finita con un luogo che ha lasciato',
    conflictShared: '{n} tessere a cui rispondono entrambi i luoghi',
    conflictLoss: 'persi {a} kcal e {b} kcal',
    conflictPresses: '{a} prese e {b} prese',
    conflictStays: 'un luogo ha lasciato la terra all’altro',
    injury: 'Ferita',
    birth: 'Nascita', technique: 'Un’idea', word: 'Una parola', name: 'Un nome', collective: 'Una decisione',
    talk: 'Una conversazione', mourn: 'Lutto',
    norm: 'Una consuetudine', share: 'Un pasto passato', weather: 'Meteo',
    structure: 'Materia alzata',
    began: {
      rain: 'Ha cominciato a piovere sul posto dove vive la banda.',
      snow: 'Ha cominciato a nevicare sul posto dove vive la banda.',
      storm: 'Si è scatenata una tempesta sul posto dove vive la banda.',
      fog: 'La nebbia è scesa sul posto dove vive la banda.',
      clear: 'La pioggia è finita e il cielo si è aperto.',
    },
    born: 'è nato',
    bornOf: 'da',
    died: 'è morto',
    wasHurt: 'si è ferito',
    wasBitten: 'è stato morso',
    stoodBy: 'è rimasto accanto a',
    invented: 'ha capito qualcosa:',
    rediscovered: 'ha ritrovato qualcosa che il mondo aveva perso:',
    adopted: 'continua a fare una cosa che funziona:',
    learned: 'ha imparato guardando:',
    rejected: 'ha rinunciato a una cosa che non funzionava:',
    forgot: 'ha dimenticato',
    saidWord: 'ha imparato la parola',
    wordLost: 'e la parola per dirlo non c’è più',
    namedWord: 'ha dato un nome a una cosa che la banda fa',
    namedPlace: 'ha dato un nome a un luogo della banda',
    namedPeople: 'ha dato un nome alle persone che non ne avevano',
    namedGroup: 'ha dato un nome al gruppo a cui appartiene',
    people: 'Un gruppo a parte',
    peopleSplit: 'Una parte della banda si è separata e ha preso un’altra terra',
    peopleSchism: 'Una terra si è separata dal gruppo in cui stava e tiene il proprio suolo',
    peopleEnded: 'Un gruppo separato non c’è più',
    conflictPeoples: 'due gruppi stavano dai due lati',
    peopleConflict: 'Torti tra due gruppi',
    peopleConflictOpen: 'Un registro di torti si è aperto tra due gruppi',
    peopleConflictSpread: 'Un’altra contesa si è aggiunta ai torti tra due gruppi',
    peopleConflictCarried: 'Un gruppo che si è separato porta avanti i torti del luogo che tiene',
    peopleConflictQuiet: 'I torti tra due gruppi si sono spenti nel silenzio',
    peopleConflictEnded: 'I torti tra due gruppi si sono chiusi con un gruppo in meno',
    accord: 'Un accordo tra due gruppi',
    accordMade: 'Due gruppi hanno deposto i loro torti',
    accordKept: 'L’accordo tra due gruppi ha tenuto',
    accordBroken: 'L’accordo tra due gruppi è stato rotto',
    accordEnded: 'L’accordo è finito con un gruppo in meno',
    placeWhyBorn: 'nato qui',
    placeWhyWhole: 'si è mossa l’intera terra',
    placeWhyHunger: 'sono partiti gli affamati',
    peopleWhyWrong: 'il torto ha rotto l’accordo che avevano deposto',
    placeWhySpent: 'la terra era consumata',
    placeWhySmall: 'il gruppo era troppo piccolo',
    placeWhyThin: 'la terra si stava diradando',
    placeFootprint: '{n} tessere, livello {lo}–{hi}',
    placeFootprintOne: '{n} tessere, livello {lo}',
    decided: 'persone hanno deciso insieme',
    joinedCarried: 'si sono uniti a una decisione',
    following: 'seguendo',
    atSecondHand: 'l’ordine era già passato di mano',
    keptPractice: 'ha preso una consuetudine',
    practiceGone: 'ha lasciato andare una consuetudine',
    keptTogether: 'ha tenuto una consuetudine insieme a',
    practiceMissed: 'è rimasto deluso da',
    gaveMeal: 'ha dato da mangiare a',
    gaveMealBack: 'ha restituito un pasto a',
    gaveKept: 'ha dato di ciò che aveva conservato a',
    repaidKcal: '{kcal} kcal di quanto doveva',
    fireOut: 'Un incendio si è spento.',
    fireBurning: 'Un incendio si sta allargando.',
    stormFormed: 'Si è formata una tempesta.',
    fallStruck: 'Il suolo è stato colpito dal cielo.',
    groundMoved: 'La terra è stata mossa dall’esterno.',
    groundWaterRose: 'l’acqua è salita di {depth} m sul {share}% di quel terreno',
    groundWaterFell: 'l’acqua ha lasciato il {share}% di quel terreno',
    quakeStruck: 'Il suolo si è rotto lungo una linea.',
    ventOpened: 'Il suolo si è aperto: un cono è salito da sotto.',
    groundLevelled: 'La terra è stata spianata dall’esterno.',
    groundFilled: 'Una cavità è stata riempita dall’esterno.',
    groundSmoothed: 'La terra è stata levigata dall’esterno.',
    groundRaised: 'La terra è stata alzata dall’esterno.',
    bandArrived: 'È arrivata una banda.',
    spokeWith: 'ha parlato con',
    firstTalk: 'la prima volta che si sono parlati',
    raisedMatter: 'ha alzato materia in un mucchio',
    heapPaid: 'ha visto che il mucchio ha ripagato le ore',
    heapCostly: 'ha visto che il mucchio non ha ripagato le ore',
    facts: 'Che cosa è stato registrato',
    lbl: {
      temperature: 'Temperatura', precipitation: 'Precipitazioni (mm/h)', precipitationKind: 'Cade come',
      humidity: 'Umidità (%)', pressure: 'Pressione (hPa)', cloud: 'Nuvole (%)',
      windSpeed: 'Vento (m/s)', windFrom: 'Vento da', visibility: 'Visibilità (km)',
      category: 'Cielo', soil: 'Umidità del suolo', bodyId: 'Abitante', motherId: 'Madre',
      fatherId: 'Padre', from: 'Imparato da', mode: 'Imparato', fidelity: 'Quanto è sopravvissuto',
      wordFidelity: 'Quanto è sopravvissuta la parola', labelLost: 'Parola persa nel racconto',
      word: 'Parola', kind: 'Tipo', label: 'Nome', signature: 'L’idea', ruleId: 'Regola',
      conceptId: 'Concetto', via: 'Deciso da', realisations: 'Prove', wins: 'Riuscite',
      losses: 'Fallite', net: 'Saldo (kcal)', state: 'Stato', cause: 'Causa', ageYears: 'Età (anni)',
      heightM: 'Altezza (m)', massKg: 'Peso (kg)', adultHeightM: 'Altezza da adulto (m)',
      sex: 'Sesso', x: 'Posizione', y: '', level: 'Livello', tiles: 'Area (celle)',
      radiusTiles: 'Raggio (celle)', minutes: 'Minuti', at: 'Luogo', by: 'Da', need: 'Bisogno',
      action: 'Azione', size: 'Menti', members: 'Chi', diverged: 'Chi non era d’accordo',
      times: 'Volte a cui ha preso parte', keptFor: 'Tenuta per (giorni)',
      to: 'Si sono uniti', hops: 'Passaggi di mano dell’ordine', until: 'L’ordine scade al minuto',
      because: 'Perché', holders: 'Menti che la tengono', heardBy: 'Menti che l’hanno sentita',
      count: 'Nominati', names: 'Nomi', depth: 'Quanto mancava', giver: 'Dato da',
      amount: 'Quantità', reason: 'Motivo', crop: 'Terreno', biome: 'Ambiente', height: 'Quota (m)',
      slope: 'Pendenza', suspected: 'Sospetto', unwitnessed: 'Nessuno l’ha visto', phase: 'Momento',
      hour: 'Ora', totalMinutes: 'Minuto', rediscoveredFrom: 'Persa da', lostAt: 'Persa in',
      since: 'Da', model: 'Mente che ha risposto', source: 'Da', target: 'Di',
      factor: 'Fattore', outcome: 'Esito', place: 'Luogo', clock: 'Momento',
      withId: 'Con', topic: 'Di che cosa', spoken: 'Che cosa si sono detti', first: 'Prima volta',
      deadId: 'Chi è morto', kcal: 'Energia (kcal)', surplus: 'Da ciò che era conservato',
    } as Record<string, string>,
    val: {
      model: 'una mente', outcome: 'la banda stessa', network: 'una mente', cache: 'una mente',
      teaching: 'mostrandolo', imitation: 'guardando', invented: 'capito',
      rediscovered: 'ritrovato', adopted: 'in uso', rejected: 'abbandonato',
      learned: 'imparato', forgotten: 'dimenticato', lost: 'persa', named: 'dato un nome',
      decided: 'deciso', out: 'spento', burning: 'attivo', female: 'femmina', male: 'maschio',
      rain: 'pioggia', snow: 'neve', storm: 'tempesta', fog: 'nebbia', clear: 'cielo sereno',
      hail: 'grandine', drizzle: 'pioggerella', dry: 'asciutto', frost: 'gelo', heat: 'caldo',
      dehydration: 'sete', starvation: 'fame', hypothermia: 'freddo', hyperthermia: 'caldo',
      cold: 'freddo', fire: 'fuoco', injury: 'una ferita', age: 'vecchiaia', illness: 'malattia',
      animal: 'un animale selvatico',
      unknown: 'sconosciuto', none: '—',
      water: 'l’acqua', food: 'il cibo', warmth: 'il calore', rest: 'il riposo', pain: 'il dolore',
      kin: 'il proprio sangue', knowledge: 'quello che sa fare', company: 'solo la compagnia',
      carried: 'incontrata da altri',
      idle: 'aspettare', wander: 'camminare', settle: 'fermarsi', drink: 'bere', forage: 'cercare cibo',
      sleep: 'dormire', shelter: 'ripararsi', nurse: 'allattare', mourn: 'vegliare', share: 'portare cibo a qualcuno',
      repay: 'riportare un pasto', build: 'alzare materia',
    } as Record<string, string>,
    yes: 'sì', no: 'no', unnamed: 'qualcuno senza nome',
  },
};

/** The label of an event kind, in the reader's language. */
export function kindLabel(lang: Lang, kind: string): string {
  const table = T[lang] as Record<string, unknown>;
  const direct = table[kind];
  if (typeof direct === 'string') return direct;
  if (kind === 'drought' || kind === 'wind' || kind === 'flood' || kind === 'frost' || kind === 'heat') {
    return (T[lang].lbl as Record<string, string>)[kind] ?? humanise(kind);
  }
  return humanise(kind);
}

/** `windSpeed` → "Wind speed": the last resort label of a field nobody mapped. */
function humanise(key: string): string {
  const text = key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function num(v: unknown, digits = 1): string {
  if (typeof v !== 'number' || !Number.isFinite(v)) return String(v);
  const rounded = Math.round(v * 10 ** digits) / 10 ** digits;
  return String(rounded);
}

/**
 * A line of speech, cut to what a chronicle can carry.
 *
 * The line itself is not edited — it is what somebody said — but a panel that
 * prints two hundred characters of dialogue per event turns the chronology into a
 * transcript. It is cut at a word and marked with an ellipsis: the whole line is
 * still in the record and in the facts underneath.
 */
function clip(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= 120) return clean;
  const cut = clean.slice(0, 120);
  const at = cut.lastIndexOf(' ');
  return `${(at > 70 ? cut.slice(0, at) : cut).replace(/[,;:.\s]+$/, '')}…`;
}

/** A value as it is read: a number, a word of the world, a list, a place. */
function valueText(lang: Lang, key: string, v: unknown): string {
  const table = T[lang];
  if (v == null) return (table.val as Record<string, string>).none;
  if (typeof v === 'boolean') return v ? table.yes : table.no;
  if (typeof v === 'number') return num(v, Math.abs(v) >= 100 ? 0 : 2);
  if (Array.isArray(v)) {
    // A list of members is a list of people: their names, not their ids.
    return v.map((entry) => (typeof entry === 'object' && entry && 'name' in (entry as Record<string, unknown>)
      ? String((entry as Record<string, unknown>).name)
      : valueText(lang, key, entry))).join(', ');
  }
  if (typeof v === 'object') {
    const obj = v as Record<string, unknown>;
    if ('x' in obj && 'y' in obj) {
      const where = `${num(obj.x)}, ${num(obj.y)}`;
      const biome = typeof obj.biome === 'string' ? ` · ${obj.biome}` : '';
      return where + biome;
    }
    return Object.entries(obj).map(([k, val]) => `${humanise(k)}: ${valueText(lang, k, val)}`).join(' · ');
  }
  const text = String(v);
  if (!text) return (table.val as Record<string, string>).none;
  // A need is a physical quantity of the world, and its key (`body.water`) is
  // the engine's. It is read here through the same table the Codex reads, so a
  // reader never sees `body.water` where the world means "Water".
  if (key === 'need') return factName(lang, text);
  return (table.val as Record<string, string>)[text] ?? text;
}

/** The label of a field, or the humanised key when nobody mapped it. */
function labelOf(lang: Lang, key: string): string {
  return (T[lang].lbl as Record<string, string>)[key] ?? humanise(key);
}

/**
 * Whether a field holds a person.
 *
 * A camel-case `…Id` is a body id (`bodyId`, `motherId`, `fatherId`), and the
 * handful of other names an event uses for one. A plain `id` is not: it is the
 * record's own key, and calling it a person would be a lie about the record.
 */
function isPersonKey(key: string): boolean {
  return /Id$/.test(key) || /^(from|by|giver|source|target|to|with|taker)$/.test(key);
}

/** Every field of the record, labelled: the details panel, never a JSON dump. */
function factsOf(lang: Lang, data: Record<string, unknown>, who: (id: string) => string): Fact[] {
  const out: Fact[] = [];
  // `clock` is the moment of the event and it is already in the headline. The
  // position is not a *fact of the record* in this panel: it is the door above
  // the sentence, where it is a place to go to. Listing `x: 98` under it printed
  // the same ground a second time, in the engine's own shape, which is exactly
  // what a reader cannot use. A field that happens to be a position (`at`,
  // `place`) is dropped only when it really is one, so a record whose `at` is
  // something else keeps it.
  // `spoken` is the exchange itself: the sentence above already quotes it, and
  // listing the lines again as `who a text …` would print the same words twice,
  // in the engine's own shape.
  const skip = new Set(['clock', 'x', 'y', 'spoken']);
  const isPlace = (v: unknown): boolean => {
    const o = v as { x?: unknown; y?: unknown } | undefined;
    return !!o && typeof o.x === 'number' && typeof o.y === 'number';
  };
  for (const [key, raw] of Object.entries(data)) {
    if (skip.has(key)) continue;
    if ((key === 'at' || key === 'place') && isPlace(raw)) continue;
    let value: unknown = raw;
    // A body is a person, so a field that holds one is shown as the name the
    // world gave — and as "someone unnamed" when the world has not named them
    // yet. The id is the engine's, and it is never what a reader is shown.
    if (typeof raw === 'string' && isPersonKey(key)) value = who(raw);
    if (key === 'signature' && typeof raw === 'string') {
      // A signature is a rule's fingerprint: it is shown short, never whole.
      out.push({ key, label: labelOf(lang, key), value: raw.slice(0, 28) });
      continue;
    }
    // A list of people is a list of names: `to` on a decision carried to others
    // holds body ids, and an id is the engine's word for a person, not a reader's.
    if (Array.isArray(raw) && raw.length && raw.every((entry) => typeof entry === 'string') && isPersonKey(key)) {
      out.push({ key, label: labelOf(lang, key), value: (raw as string[]).map(who).join(', ') });
      continue;
    }
    if (Array.isArray(raw) && raw.length && typeof raw[0] === 'object' && raw[0] !== null) {
      const list = raw.map((entry) => {
        const obj = entry as Record<string, unknown>;
        const id = typeof obj.bodyId === 'string' ? obj.bodyId : typeof obj.id === 'string' ? obj.id : null;
        if (id) return who(id);
        return Object.entries(obj).map(([k, v]) => `${humanise(k)} ${valueText(lang, k, v)}`).join(' ');
      });
      out.push({ key, label: labelOf(lang, key), value: list.join(', ') });
      continue;
    }
    const text = valueText(lang, key, value);
    if (!text) continue;
    out.push({ key, label: labelOf(lang, key), value: text });
  }
  return out;
}

/**
 * Where the record happened, when it says.
 *
 * The engine writes a position two ways — `x`/`y` at the top level for anything
 * that happens to a body, and `at` for the systems that have their own centre —
 * and this is the one place the two are read as one answer. A kind that carries
 * no place returns null, and the screen then offers no map button instead of a
 * button that goes nowhere.
 */
export function placeOf(data: Record<string, unknown>): { x: number; y: number } | null {
  const at = data.at as { x?: unknown; y?: unknown } | undefined;
  const place = data.place as { x?: unknown; y?: unknown } | undefined;
  for (const source of [data, at, place]) {
    if (!source) continue;
    if (typeof source.x === 'number' && typeof source.y === 'number'
      && Number.isFinite(source.x) && Number.isFinite(source.y)) {
      return { x: source.x, y: source.y };
    }
  }
  return null;
}

/**
 * What an event means, in the reader's language.
 *
 * The headline is the act, the lines are what turns it into a story — who did
 * it, of whom, where — and the facts are the record underneath. Fields the
 * sentences already used are still shown in the facts: a chronicle is for the
 * reader who wants the number too, and hiding it would be a second truth.
 */
export function describeEvent(lang: Lang, event: ChronicleEvent, names: NameOf): Story {
  const t = T[lang];
  const d = event.data as Record<string, unknown>;
  // The people of the record, once each, in the order the record names them:
  // the sheet knows a body by the name the world gave it, and a body the world
  // has not named yet is still somebody it can be said to have happened to.
  const cast: PersonRef[] = [];
  const seen = new Set<string>();
  const who = (key: string): string => {
    const id = d[key];
    if (typeof id !== 'string') return t.unnamed;
    return person(id);
  };
  /** The name the world gave, or null: registered in the cast either way. */
  const named = (id: string): string | null => {
    const name = names(id);
    if (id && !seen.has(id)) {
      seen.add(id);
      cast.push({ id, name });
    }
    return name;
  };
  const person = (id: string): string => named(id) ?? t.unnamed;
  const facts = factsOf(lang, d, person);
  const place = placeOf(d);
  const where = place ? `${num(place.x)}, ${num(place.y)}` : null;
  const story = (title: string, lines: Array<string | null>): Story => ({
    title,
    lines: lines.filter((l): l is string => !!l && l.length > 0),
    facts,
    place,
    cast: [...cast],
  });
  const state = typeof d.state === 'string' ? d.state : '';

  switch (event.kind) {
    case 'storm': {
      // A storm is a *system*: a place, a strength and a pace, whether the world
      // raised it or a hand did. `state` is what tells that apart from the sky
      // changing over the band, and it is the record's own field — nothing is
      // guessed from the kind here.
      if (state === 'formed') {
        const at = d.at as { x?: number; y?: number } | undefined;
        const place = at && typeof at.x === 'number' && typeof at.y === 'number'
          ? `${lang === 'it' ? 'a' : 'at'} ${num(at.x)}, ${num(at.y)}`
          : null;
        const wide = typeof d.radiusTiles === 'number'
          ? `${num(d.radiusTiles, 0)} ${lang === 'it' ? 'tessere' : 'tiles'}`
          : null;
        const pace = typeof d.driftTilesPerHour === 'number'
          ? `${num(d.driftTilesPerHour, 0)} ${lang === 'it' ? 'tessere/h' : 'tiles/h'}`
          : null;
        return story(t.stormFormed, [place, [wide, pace].filter(Boolean).join(' · ')]);
      }
      const began = (t.began as Record<string, string>).storm ?? '';
      const temp = typeof d.temperature === 'number' ? `${num(d.temperature)} °C` : null;
      const wind = typeof d.windSpeed === 'number' ? `${num(d.windSpeed)} m/s ${typeof d.windFrom === 'string' ? d.windFrom : ''}` : null;
      return story(kindLabel(lang, 'storm'), [began, [temp, wind].filter(Boolean).join(' · ')]);
    }
    case 'rain':
    case 'snow':
    case 'fog':
    case 'clear': {
      const began = (t.began as Record<string, string>)[event.kind] ?? '';
      const temp = typeof d.temperature === 'number' ? `${num(d.temperature)} °C` : null;
      const wind = typeof d.windSpeed === 'number' ? `${num(d.windSpeed)} m/s ${typeof d.windFrom === 'string' ? d.windFrom : ''}` : null;
      return story(kindLabel(lang, event.kind), [began, [temp, wind].filter(Boolean).join(' · ')]);
    }
    case 'frost':
    case 'heat':
    case 'drought':
    case 'wind':
    case 'flood': {
      const temp = typeof d.temperature === 'number' ? `${num(d.temperature)} °C` : null;
      const soil = typeof d.soil === 'number' ? `${lang === 'it' ? 'suolo' : 'soil'} ${Math.round(soil01(d.soil) * 100)}%` : null;
      const rain = typeof d.precipitation === 'number' ? `${num(d.precipitation)} mm/h` : null;
      const speed = typeof d.windSpeed === 'number' ? `${num(d.windSpeed)} m/s` : null;
      return story(kindLabel(lang, event.kind), [[temp, soil, rain, speed].filter(Boolean).join(' · ')]);
    }
    case 'fire': {
      const title = state === 'out' ? t.fireOut : t.fireBurning;
      const area = typeof d.tiles === 'number' ? `${num(d.tiles, 0)} ${lang === 'it' ? 'celle' : 'tiles'}` : null;
      return story(title, [area, where ? `${lang === 'it' ? 'a' : 'at'} ${where}` : null]);
    }
    case 'fall': {
      // A fall is matter that arrived: where it struck, what it brought and what
      // it did to the ground, the people and the fire it started.
      const at = d.at as { x?: number; y?: number } | undefined;
      const place = at && typeof at.x === 'number' && typeof at.y === 'number'
        ? `${lang === 'it' ? 'a' : 'at'} ${num(at.x)}, ${num(at.y)}`
        : null;
      const lines: Array<string | null> = [place];
      if (typeof d.radiusTiles === 'number') {
        lines.push(`${num(d.radiusTiles, 0)} ${lang === 'it' ? 'tessere' : 'tiles'}` +
          (typeof d.depthM === 'number' ? ` · ${num(d.depthM, 1)} m ${lang === 'it' ? 'di profondità' : 'deep'}` : ''));
      }
      if (typeof d.energyT === 'number') {
        lines.push(`${num(d.energyT, 0)} t TNT`);
      }
      if (typeof d.hurt === 'number' && d.hurt > 0) {
        lines.push(`${d.hurt} ${lang === 'it' ? 'persone colpite' : 'people hurt'}`);
      }
      if (typeof d.fires === 'number' && d.fires > 0) {
        lines.push(`${d.fires} ${lang === 'it' ? 'incendi' : 'fires'}`);
      }
      return story(t.fallStruck, lines);
    }
    case 'quake': {
      // A rupture is a line, and the chronicle says so in the words of the line:
      // where it broke, which way it ran, how far the ground slipped and how
      // many people it threw down.
      const at = d.at as { x?: number; y?: number } | undefined;
      const place = at && typeof at.x === 'number' && typeof at.y === 'number'
        ? `${lang === 'it' ? 'a' : 'at'} ${num(at.x)}, ${num(at.y)}`
        : null;
      const lines: Array<string | null> = [place];
      if (typeof d.lengthTiles === 'number') {
        lines.push(`${num(d.lengthTiles, 0)} ${lang === 'it' ? 'tessere' : 'tiles'}` +
          (typeof d.throwM === 'number' ? ` · ${num(d.throwM, 1)} m ${lang === 'it' ? 'di scivolamento' : 'of slip'}` : ''));
      }
      if (typeof d.bearingDeg === 'number') {
        lines.push(`${num(d.bearingDeg, 0)}°`);
      }
      if (typeof d.hurt === 'number' && d.hurt > 0) {
        lines.push(`${d.hurt} ${lang === 'it' ? 'persone gettate a terra' : 'people thrown down'}`);
      }
      return story(t.quakeStruck, lines);
    }
    case 'vent': {
      // A vent is matter that arrived: where it opened, what it built, what it
      // cut into its own top and what ran out — and the ledger, because this is
      // the one geometry of moved ground whose books are open to depth.
      const at = d.at as { x?: number; y?: number } | undefined;
      const place = at && typeof at.x === 'number' && typeof at.y === 'number'
        ? `${lang === 'it' ? 'a' : 'at'} ${num(at.x)}, ${num(at.y)}`
        : null;
      const lines: Array<string | null> = [place];
      if (typeof d.coneM === 'number') {
        lines.push(`${num(d.coneM, 0)} m ${lang === 'it' ? 'di cono' : 'of cone'}` +
          (typeof d.coneTiles === 'number' ? ` · ${num(d.coneTiles, 0)} ${lang === 'it' ? 'tessere' : 'tiles'}` : ''));
      }
      if (typeof d.craterM === 'number') {
        lines.push(`−${num(d.craterM, 0)} m ${lang === 'it' ? 'in cima' : 'at the summit'}`);
      }
      if (typeof d.liftedM3 === 'number') {
        lines.push(`${num(d.liftedM3 / 1_000, 0)}k m³ ${lang === 'it' ? 'saliti' : 'up'}`);
      }
      if (typeof d.hurt === 'number' && d.hurt > 0) {
        lines.push(`${d.hurt} ${lang === 'it' ? 'persone colpite' : 'people hurt'}`);
      }
      if (typeof d.fires === 'number' && d.fires > 0) {
        lines.push(`${d.fires} ${lang === 'it' ? 'incendi' : 'fires'}`);
      }
      return story(t.ventOpened, lines);
    }
    case 'ground': {
      // Which verb moved it is part of what happened: ground that was levelled,
      // filled or raked is not ground that was dug, and the chronicle is read by
      // people who were not there.
      const verb = d.mode === 'level' ? t.groundLevelled
        : d.mode === 'fill' ? t.groundFilled
          : d.mode === 'smooth' ? t.groundSmoothed
            : d.mode === 'raise' ? t.groundRaised
              : t.groundMoved;
      const lines: Array<string | null> = [where ? `${lang === 'it' ? 'a' : 'at'} ${where}` : null];
      if (typeof d.tiles === 'number') {
        lines.push(`${d.tiles} ${lang === 'it' ? 'tessere' : 'tiles'}`);
      }
      if (typeof d.volumeM3 === 'number') lines.push(`${num(d.volumeM3, 0)} m³`);
      // What the water did is part of what happened: a hollow that filled and a
      // lake that was taken away are both events of the world, and the chronicle
      // is the only place they are written down.
      const water = d.water as { kind?: string | null; floodedShare?: number; drainedShare?: number; maxDepthM?: number } | undefined;
      if (water && typeof water.floodedShare === 'number' && water.floodedShare > 0.005) {
        lines.push(t.groundWaterRose
          .replace('{depth}', `${num(water.maxDepthM ?? 0, 1)}`)
          .replace('{share}', `${Math.round(water.floodedShare * 100)}`));
      } else if (water && typeof water.drainedShare === 'number' && water.drainedShare > 0.005) {
        lines.push(t.groundWaterFell.replace('{share}', `${Math.round(water.drainedShare * 100)}`));
      }
      return story(verb, lines);
    }
    case 'camp': {
      // A place has no name until the world gives it one, so the line says what
      // happened to the ground: the band set out, the ground was taken, or the
      // place was left. The numbers are the world's own (tiles, people).
      const distance = typeof d.distance === 'number' ? `${num(d.distance)} ${lang === 'it' ? 'tessere' : 'tiles'}` : null;
      const holders = typeof d.holders === 'number' ? `${d.holders} ${lang === 'it' ? 'persone' : 'people'}` : null;
      if (d.phase === 'set-out') {
        const by = typeof d.by === 'string' ? person(d.by) : null;
        return story(t.campSetOut, [by, distance, holders]);
      }
      if (d.phase === 'taken') {
        // Who took the ground, why, and what the record says the place is: a
        // settlement is founded by a body with a reason, and the line says so.
        const author = typeof d.by === 'string' ? person(d.by) : null;
        const why = d.because === 'born' ? t.placeWhyBorn
          : d.because === 'whole' ? t.placeWhyWhole
            : d.because === 'hunger' ? t.placeWhyHunger
              : d.because === 'spent' ? t.placeWhySpent
                : d.because === 'small' ? t.placeWhySmall
                  : d.because === 'thin' ? t.placeWhyThin
                    : null;
        const fpr = d.footprint as { tiles?: unknown; lowLevel?: unknown; highLevel?: unknown } | undefined;
        let footprint: string | null = null;
        if (fpr && typeof fpr.tiles === 'number') {
          const lo = typeof fpr.lowLevel === 'number' ? fpr.lowLevel : null;
          const hi = typeof fpr.highLevel === 'number' ? fpr.highLevel : null;
          if (lo !== null && hi !== null) {
            footprint = (lo === hi ? t.placeFootprintOne : t.placeFootprint)
              .replace('{n}', String(fpr.tiles))
              .replace('{lo}', String(lo))
              .replace('{hi}', String(hi));
          }
        }
        return story(t.campTaken, [author, why, distance, holders, footprint]);
      }
      const held = typeof d.heldMinutes === 'number' && d.heldMinutes > 0
        ? `${Math.round(d.heldMinutes / 1440)} ${lang === 'it' ? 'giorni' : 'days'}`
        : null;
      return story(t.campLeft, [held]);
    }
    case 'people': {
      // A group of living bodies that stood apart (S6): a parting founds it,
      // and the same record closes when nobody living stands in it any more.
      // Nothing here is called a nation, a tribe or a culture.
      if (d.phase === 'split') {
        const leader = typeof d.by === 'string' ? person(d.by) : null;
        const why = d.cause === 'hunger' ? t.placeWhyHunger
          : d.cause === 'wrong' ? t.peopleWhyWrong : null;
        const movers = typeof d.movers === 'number' ? `${d.movers} ${lang === 'it' ? 'persone' : 'people'}` : null;
        const stayed = typeof d.stayed === 'number' && d.stayed > 0
          ? `${d.stayed} ${lang === 'it' ? 'rimaste' : 'stayed'}` : null;
        // A parting on hunger took another ground; a ground wronged after the
        // accord was laid down parts from its people and keeps its ground.
        return story(d.cause === 'wrong' ? t.peopleSchism : t.peopleSplit, [
          leader ? `${lang === 'it' ? 'guidati da' : 'led by'} ${leader}` : null,
          why, movers, stayed,
        ]);
      }
      const lasted = typeof d.lastedMinutes === 'number' && d.lastedMinutes > 0
        ? `${Math.max(1, Math.round(d.lastedMinutes / 1440))} ${lang === 'it' ? 'giorni' : 'days'}`
        : null;
      return story(t.peopleEnded, [lasted]);
    }
    case 'arrival': {
      // A band walks into a world that is already here: the size, the day it
      // happened and the place. It says nothing about who they are, because
      // nobody in this world has named them yet.
      const size = typeof d.size === 'number' ? `${d.size} ${lang === 'it' ? 'persone' : 'people'}` : null;
      const day = typeof d.day === 'number' ? `${lang === 'it' ? 'giorno' : 'day'} ${d.day}` : null;
      return story(t.bandArrived, [[size, day].filter(Boolean).join(' · '), where ? `${lang === 'it' ? 'a' : 'at'} ${where}` : null]);
    }
    case 'birth': {
      const childName = typeof d.bodyId === 'string' ? named(d.bodyId) : null;
      const mother = typeof d.motherId === 'string' ? named(d.motherId) : null;
      const father = typeof d.fatherId === 'string' ? named(d.fatherId) : null;
      const sex = d.sex === 'female' ? (lang === 'it' ? 'una bambina' : 'a girl') : (lang === 'it' ? 'un bambino' : 'a boy');
      const mass = typeof d.massKg === 'number' ? `${num(d.massKg)} kg` : null;
      return story(
        `${childName ?? t.unnamed} ${t.born}`,
        [
          mother ? `${t.bornOf} ${mother}${father ? ` ${lang === 'it' ? 'e' : 'and'} ${father}` : ''}` : null,
          [sex, mass].filter(Boolean).join(' · '),
        ],
      );
    }
    case 'death': {
      const cause = typeof d.cause === 'string' ? valueText(lang, 'cause', d.cause) : null;
      const age = typeof d.ageYears === 'number' ? `${num(d.ageYears, 0)} ${lang === 'it' ? 'anni' : 'years'}` : null;
      return story(`${who('bodyId')} ${t.died}`, [[cause, age].filter(Boolean).join(' · '), where ? `${lang === 'it' ? 'a' : 'at'} ${where}` : null]);
    }
    case 'mourn': {
      // The answer to a death: who went to stand by the one who died, and for
      // whom. The dead is named as the record names them, and the ones who came
      // later are not a list in the chronicle — they are people on the map.
      const of = typeof d.deadId === 'string' ? person(d.deadId) : null;
      const cause = typeof d.cause === 'string' ? valueText(lang, 'cause', d.cause) : null;
      const age = typeof d.ageYears === 'number' ? `${num(d.ageYears, 0)} ${lang === 'it' ? 'anni' : 'years'}` : null;
      return story(
        `${who('bodyId')} ${t.stoodBy}${of ? ` ${of}` : ''}`,
        [[cause, age].filter(Boolean).join(' · '), where ? `${lang === 'it' ? 'a' : 'at'} ${where}` : null],
      );
    }
    case 'injury': {
      // A bite and a charge are both a wound from an animal, and they are not the
      // same thing to read: the record says which (`data.bite`), because a body
      // that was bitten by a predator and one charged by a grazer it disturbed
      // are two different facts about the place.
      const bite = d.bite === true;
      const cause = typeof d.cause === 'string' ? valueText(lang, 'cause', d.cause) : (lang === 'it' ? 'una caduta' : 'a fall');
      const verb = bite ? t.wasBitten : t.wasHurt;
      return story(`${who('bodyId')} ${verb}`, [bite ? null : cause, where ? `${lang === 'it' ? 'a' : 'at'} ${where}` : null]);
    }
    case 'structure': {
      // A heap a body raised, told in the world's own quantities: who, how much
      // matter, how tall it stands, how wide its footprint, and where. The
      // record carries `kindId` — the id of the concept the world invented —
      // and the chronicle does not turn it into a noun of its own: what the
      // heap is *called* is a word the Codex holds, not one the panel supplies.
      //
      // The same kind also carries the *verdict* of a heap's trial
      // (`state: 'worth-the-hours' | 'not-worth-the-hours'`), which is not a
      // raising and must not be told as one: it is the warmth the lee returned
      // against the fuel the hours cost.
      if (state === 'worth-the-hours' || state === 'not-worth-the-hours') {
        const kcal = (value: unknown): string | null => (typeof value === 'number' ? `${num(value, 0)} kcal` : null);
        const days = typeof d.windowDays === 'number' ? `${num(d.windowDays, 0)} ${lang === 'it' ? 'giorni' : 'days'}` : null;
        return story(
          `${who('bodyId')} ${state === 'worth-the-hours' ? t.heapPaid : t.heapCostly}`,
          [[kcal(d.savedKcal), kcal(d.costKcal)].filter(Boolean).join(' / '), days, where ? `${lang === 'it' ? 'a' : 'at'} ${where}` : null],
        );
      }
      const kg = typeof d.matterKg === 'number' ? `${num(d.matterKg, 0)} kg` : null;
      const tall = typeof d.heightM === 'number' ? `${num(d.heightM, 1)} m` : null;
      const span = typeof d.spanTiles === 'number'
        ? `${d.spanTiles} ${lang === 'it' ? (d.spanTiles === 1 ? 'tessera' : 'tessere') : (d.spanTiles === 1 ? 'tile' : 'tiles')}`
        : null;
      const minutes = typeof d.minutes === 'number' && d.minutes > 0
        ? `${Math.round(d.minutes)} ${lang === 'it' ? 'minuti' : 'minutes'}`
        : null;
      return story(
        `${who('bodyId')} ${t.raisedMatter}`,
        [[kg, tall, span].filter(Boolean).join(' · '), minutes, where ? `${lang === 'it' ? 'a' : 'at'} ${where}` : null],
      );
    }
    case 'technique': {
      const word = typeof d.word === 'string' && d.word ? d.word : (typeof d.label === 'string' && d.label ? d.label : null);
      const verb = state === 'rediscovered' ? t.rediscovered
        : state === 'adopted' ? t.adopted
          : state === 'learned' ? t.learned
            : state === 'rejected' ? t.rejected
              : t.invented;
      return story(`${who('bodyId')} ${verb}`, [word ? (lang === 'it' ? `«${word}»` : `“${word}”`) : (lang === 'it' ? 'senza nome' : 'no name yet')]);
    }
    case 'word': {
      const word = typeof d.word === 'string' ? d.word : '';
      if (state === 'named') {
        return story(
          `${who('bodyId')} ${d.scope === 'place' ? t.namedPlace : d.scope === 'people' ? t.namedGroup : t.namedWord}`,
          [
            word ? (lang === 'it' ? `«${word}»` : `“${word}”`) : null,
            typeof d.holders === 'number' ? `${d.holders} ${lang === 'it' ? 'menti' : 'minds'}` : null,
          ],
        );
      }
      if (state === 'forgotten' || state === 'lost') {
        return story(`${who('bodyId')} ${state === 'lost' ? t.forgot : t.forgot}`, [word ? (lang === 'it' ? `«${word}»` : `“${word}”`) : null, t.wordLost]);
      }
      const from = typeof d.from === 'string' ? named(d.from) : null;
      return story(`${who('bodyId')} ${t.saidWord}`, [word ? (lang === 'it' ? `«${word}»` : `“${word}”`) : null, from ? `${lang === 'it' ? 'da' : 'from'} ${from}` : null]);
    }
    case 'name': {
      const names_ = Array.isArray(d.names) ? d.names : [];
      const list = names_.map((entry) => {
        const obj = entry as Record<string, unknown>;
        return typeof obj.name === 'string' ? obj.name : null;
      }).filter((n): n is string => !!n);
      return story(t.namedPeople, [list.length ? list.slice(0, 6).join(', ') : null]);
    }
    case 'talk': {
      // Two inhabitants stood and spoke. The record carries what was said, and it
      // is told exactly as it was delivered: a line written by a mind is quoted,
      // and a silence reported by the bodies is described — quoting "it points at
      // the water, wordless" would turn an observation into a sentence somebody
      // said out loud, which is the one thing this panel must never do.
      const other = typeof d.withId === 'string' ? named(d.withId) : null;
      const topic = typeof d.topic === 'string' ? valueText(lang, 'topic', d.topic) : null;
      const spoken = Array.isArray(d.spoken) ? d.spoken : [];
      const quoted = spoken
        .map((line) => {
          const obj = line as { who?: unknown; text?: unknown };
          if (typeof obj.text !== 'string' || !obj.text) return null;
          const speaker = obj.who === 'b' ? other : (typeof d.bodyId === 'string' ? named(d.bodyId) : null);
          return event.data.via === 'network'
            ? `${speaker ?? t.unnamed}: ${lang === 'it' ? `«${clip(obj.text)}»` : `“${clip(obj.text)}”`}`
            : obj.text;
        })
        .filter((line): line is string => !!line);
      return story(
        `${who('bodyId')} ${t.spokeWith} ${other ?? t.unnamed}`,
        [
          topic,
          ...quoted.slice(0, 2),
          d.first === true ? t.firstTalk : null,
          where ? `${lang === 'it' ? 'a' : 'at'} ${where}` : null,
        ],
      );
    }
    case 'collective': {
      // A decision that was taken by a few and then met by others. It is not a
      // decision *of* those others — they did not deliberate, they were standing
      // near somebody who had, and fell in with the plan — so it is told as what
      // it is: who carried it, how many joined, what it was about, and how far
      // the order had already travelled before reaching them.
      if (state === 'carried') {
        const told = Array.isArray(d.to) ? d.to.filter((id): id is string => typeof id === 'string') : [];
        const carrier = typeof d.by === 'string' ? who('by') : t.unnamed;
        const action = typeof d.action === 'string' ? valueText(lang, 'action', d.action) : null;
        const need = typeof d.need === 'string' && d.need ? factName(lang, d.need) : null;
        const hops = typeof d.hops === 'number' ? d.hops : 1;
        return story(
          `${told.length} ${t.joinedCarried}`,
          [
            `${lang === 'it' ? 'seguendo' : 'following'} ${carrier}`,
            action ? `${lang === 'it' ? 'sono andati a' : 'they went to'} ${action}` : null,
            need ? `${lang === 'it' ? 'perché mancava' : 'because they lacked'} ${need}` : null,
            hops > 1 ? t.atSecondHand : null,
            where ? `${lang === 'it' ? 'a' : 'at'} ${where}` : null,
          ],
        );
      }
      const size = typeof d.size === 'number' ? d.size : 0;
      const action = typeof d.action === 'string' ? valueText(lang, 'action', d.action) : null;
      const need = typeof d.need === 'string' ? d.need : null;
      const ledBy = typeof d.ledBy === 'string' ? who('ledBy') : null;
      const ledFollows = typeof d.ledFollows === 'number' && d.ledFollows > 0 ? d.ledFollows : null;
      const diverged = typeof d.diverged === 'number' && d.diverged > 0 ? `${d.diverged} ${lang === 'it' ? 'non erano d’accordo' : 'disagreed'}` : null;
      return story(`${size} ${t.decided}`, [
        // A decision that was one body's answer carried by the rest: the world's
        // own political form, named only by who was followed and by how many.
        ledBy ? `${t.following} ${ledBy}${ledFollows != null ? ` (${ledFollows})` : ''}` : null,
        action ? `${lang === 'it' ? 'hanno scelto' : 'they chose'} ${action}` : null,
        need, diverged, where ? `${lang === 'it' ? 'a' : 'at'} ${where}` : null,
      ]);
    }
    case 'share': {
      // Matter that changed hands between two adults: the handful was divided at
      // the patch it grew on. It is told as what happened — who gave, who ate,
      // how much — and never as generosity, because the world measured the need
      // of the one that ate, not the virtue of the one that gave. A meal that
      // settled an account is told as a payment: that is the other side of the
      // same act, and it is the only way a debt ever falls.
      const other = typeof d.otherId === 'string' ? named(d.otherId) : null;
      const kcal = typeof d.kcal === 'number' ? Math.round(d.kcal) : null;
      const repaid = typeof d.repaid === 'number' && d.repaid > 0 ? Math.round(d.repaid) : null;
      // Out of what it had kept, and not out of a handful or a hand: the third way
      // matter moves between two bodies, and the only one a surplus caused (S6).
      const kept = d.surplus === 1;
      return story(`${who('bodyId')} ${repaid != null ? t.gaveMealBack : kept ? t.gaveKept : t.gaveMeal} ${other ?? t.unnamed}`, [
        kcal != null ? `${kcal} kcal` : null,
        repaid != null ? t.repaidKcal.replace('{kcal}', String(repaid)) : null,
        where ? `${lang === 'it' ? 'a' : 'at'} ${where}` : null,
      ]);
    }
    case 'norm': {
      // A practice: the place a band goes back to for the same reason often
      // enough that going there is no longer a decision. It is told as a place
      // and a reason, never as a rule — nothing was written down and nothing was
      // imposed; the walking is what kept it, and the walking is what ends it.
      const need = typeof d.need === 'string' && d.need ? factName(lang, d.need) : null;
      const action = typeof d.action === 'string' ? valueText(lang, 'action', d.action) : null;
      const times = typeof d.times === 'number' ? d.times : null;
      if (state === 'letdown') {
        // An expectation missed: the one who came, the one it knows that shares
        // the practice and did not, the need, and how far away it stood. No
        // punishment, no announcement — a feeling, told as what it is.
        const other = typeof d.otherId === 'string' ? who('otherId') : null;
        const distance = typeof d.distance === 'number' ? d.distance : null;
        return story(`${who('bodyId')} ${t.practiceMissed}${other ? ` ${other}` : ''}`, [
          action ? `${lang === 'it' ? 'andava a' : 'went to'} ${action}` : null,
          need ? `${lang === 'it' ? 'perché mancava' : 'because they lacked'} ${need}` : null,
          distance != null ? `${lang === 'it' ? 'a' : 'at'} ${num(distance, 1)} ${lang === 'it' ? 'tessere di distanza' : 'tiles away'}` : null,
          where ? `${lang === 'it' ? 'a' : 'at'} ${where}` : null,
        ]);
      }
      if (state === 'together') {
        // Two people who know each other kept the same place for the same need
        // in the same hour: the expectation was met, and the bond grew.
        const other = typeof d.otherId === 'string' ? who('otherId') : null;
        return story(`${who('bodyId')} ${t.keptTogether}${other ? ` ${other}` : ''}`, [
          action ? `${lang === 'it' ? 'a' : 'to'} ${action}` : null,
          need ? `${lang === 'it' ? 'perché mancava' : 'because they lacked'} ${need}` : null,
          where ? `${lang === 'it' ? 'a' : 'at'} ${where}` : null,
        ]);
      }
      if (state === 'forgotten') {
        const kept = typeof d.keptFor === 'number' ? d.keptFor : null;
        return story(`${who('bodyId')} ${t.practiceGone}`, [
          action ? `${lang === 'it' ? 'andava a' : 'used to go to'} ${action}` : null,
          need ? `${lang === 'it' ? 'perché mancava' : 'because they lacked'} ${need}` : null,
          kept != null ? `${lang === 'it' ? 'tenuta per' : 'kept for'} ${num(kept, 1)} ${lang === 'it' ? 'giorni' : 'days'}` : null,
          where ? `${lang === 'it' ? 'a' : 'at'} ${where}` : null,
        ]);
      }
      return story(`${who('bodyId')} ${t.keptPractice}`, [
        action ? `${lang === 'it' ? 'si va a' : 'they go to'} ${action}` : null,
        need ? `${lang === 'it' ? 'perché manca' : 'because they lack'} ${need}` : null,
        times != null ? (lang === 'it' ? `per la ${times}ª volta` : `${times} times running`) : null,
        where ? `${lang === 'it' ? 'a' : 'at'} ${where}` : null,
      ]);
    }
    case 'conflict': {
      // A grievance between two places over ground both answer for. The cause
      // is the take (who, how many calories), the ground is the overlap (where,
      // how many tiles), and how it ended is the world's own reason: the
      // overlap picked out, the grievance gone quiet, or one place leaving.
      // Nobody is called an enemy and nothing is called a war: the record only
      // holds what the world measured.
      const a = d.a as { x?: unknown; y?: unknown } | undefined;
      const b = d.b as { x?: unknown; y?: unknown } | undefined;
      const sides = a && b && typeof a.x === 'number' && typeof a.y === 'number'
        && typeof b.x === 'number' && typeof b.y === 'number'
        ? `${num(a.x)}, ${num(a.y)} ↔ ${num(b.x)}, ${num(b.y)}`
        : null;
      const tiles = typeof d.tiles === 'number' ? t.conflictShared.replace('{n}', String(d.tiles)) : null;
      // Two places held by two different peoples: the record names both sides.
      const twoPeoples = typeof d.peopleA === 'string' && typeof d.peopleB === 'string' && d.peopleA !== d.peopleB
        ? t.conflictPeoples : null;
      if (d.phase === 'grievance') {
        const taker = typeof d.by === 'string' ? person(d.by) : null;
        const kcal = typeof d.kcal === 'number' ? `${num(d.kcal, 0)} kcal` : null;
        return story(t.conflictGrievance, [[taker, kcal].filter(Boolean).join(' · '), twoPeoples, tiles, sides]);
      }
      const how = d.how === 'exhausted' ? t.conflictExhausted
        : d.how === 'yielded' ? t.conflictYielded
          : t.conflictQuiet;
      const loss = typeof d.lossA === 'number' && typeof d.lossB === 'number'
        ? t.conflictLoss.replace('{a}', String(d.lossA)).replace('{b}', String(d.lossB))
        : null;
      const presses = typeof d.pressesA === 'number' && typeof d.pressesB === 'number'
        ? t.conflictPresses.replace('{a}', String(d.pressesA)).replace('{b}', String(d.pressesB))
        : null;
      const days = typeof d.duration === 'number' && d.duration > 0
        ? `${Math.max(1, Math.round(d.duration / 1440))} ${lang === 'it' ? 'giorni' : 'days'}`
        : null;
      const stays = d.how === 'yielded' ? t.conflictStays : null;
      return story(how, [[loss, presses, days].filter(Boolean).join(' · '), stays, twoPeoples, tiles, sides]);
    }
    case 'people-conflict': {
      // Wrongs between two peoples that outlive any one overlap between places
      // (S6, #27). Nothing here is called a nation, a war or a treaty: the
      // record holds the takes, calories, places and occasions the world
      // measured, and says when it opened, widened or closed.
      const kcal = typeof d.kcal === 'number' ? `${num(d.kcal, 0)} kcal` : null;
      const grievances = typeof d.grievances === 'number'
        ? `${d.grievances} ${lang === 'it'
          ? (d.grievances === 1 ? 'contesa' : 'contese')
          : (d.grievances === 1 ? 'grievance' : 'grievances')}`
        : null;
      const places = typeof d.camps === 'number'
        ? `${d.camps} ${lang === 'it'
          ? (d.camps === 1 ? 'luogo' : 'luoghi')
          : (d.camps === 1 ? 'place' : 'places')}`
        : null;
      if (d.phase === 'open' || d.phase === 'spread') {
        const taker = typeof d.by === 'string' ? person(d.by) : null;
        const title = d.phase === 'open' ? t.peopleConflictOpen : t.peopleConflictSpread;
        return story(title, [[taker, kcal].filter(Boolean).join(' · '), grievances, places]);
      }
      if (d.phase === 'carried') {
        // The wronged ground parted from its people and the people was left
        // with nobody (`cause: 'wrong'`): the group that keeps the ground
        // carries the wrongs on, the same grievances and places counted.
        const leader = typeof d.by === 'string' ? person(d.by) : null;
        return story(t.peopleConflictCarried, [leader, grievances, places]);
      }
      const how = d.how === 'ended' ? t.peopleConflictEnded : t.peopleConflictQuiet;
      const losses = typeof d.lossA === 'number' && typeof d.lossB === 'number'
        ? `${num(d.lossA + d.lossB, 0)} kcal`
        : null;
      const takes = typeof d.pressesA === 'number' && typeof d.pressesB === 'number'
        ? `${d.pressesA + d.pressesB} ${lang === 'it'
          ? (d.pressesA + d.pressesB === 1 ? 'presa' : 'prese')
          : (d.pressesA + d.pressesB === 1 ? 'take' : 'takes')}`
        : null;
      const days = typeof d.duration === 'number' && d.duration > 0
        ? `${Math.max(1, Math.round(d.duration / 1440))} ${lang === 'it' ? 'giorni' : 'days'}`
        : null;
      return story(how, [[losses, takes, days].filter(Boolean).join(' · '), grievances, places]);
    }
    case 'accord': {
      // An accord between two peoples (S6, #27): two groups laid their wrongs
      // down, it held or a take broke it, or it ended with one group gone.
      // Nothing here is called a nation, a war or a treaty in the engine.
      const pair = [
        typeof d.by === 'string' ? person(d.by) : null,
        typeof d.with === 'string' ? person(d.with) : null,
      ].filter(Boolean).join(' ↔ ') || null;
      const kcal = typeof d.kcal === 'number' ? `${num(d.kcal, 0)} kcal` : null;
      const loss = typeof d.loss === 'number' ? `${num(d.loss, 0)} kcal` : null;
      const takes = typeof d.takes === 'number'
        ? `${d.takes} ${lang === 'it'
          ? (d.takes === 1 ? 'presa' : 'prese')
          : (d.takes === 1 ? 'take' : 'takes')}`
        : null;
      const grievances = typeof d.grievances === 'number'
        ? `${d.grievances} ${lang === 'it'
          ? (d.grievances === 1 ? 'contesa' : 'contese')
          : (d.grievances === 1 ? 'grievance' : 'grievances')}`
        : null;
      const days = typeof d.duration === 'number' && d.duration > 0
        ? `${Math.max(1, Math.round(d.duration / 1440))} ${lang === 'it' ? 'giorni' : 'days'}`
        : null;
      if (d.phase === 'made') {
        return story(t.accordMade, [[pair, loss, takes].filter(Boolean).join(' · '), grievances]);
      }
      if (d.phase === 'kept') return story(t.accordKept, [days, pair]);
      if (d.phase === 'ended') return story(t.accordEnded, [days]);
      if (d.phase === 'broken') {
        const taker = typeof d.taker === 'string' ? person(d.taker) : null;
        return story(t.accordBroken, [[taker, kcal].filter(Boolean).join(' · '), days]);
      }
      return story(t.accord, [pair]);
    }
    default:
      // A kind this file has never seen: the headline is the kind, read as words,
      // and the record is the labelled list underneath it. The facts are not
      // repeated in the lines — the panel shows them already, and saying them
      // twice makes a record look like a record.
      return story(kindLabel(lang, event.kind), []);
  }
}

function soil01(v: number): number {
  return Math.max(0, Math.min(1, v));
}
