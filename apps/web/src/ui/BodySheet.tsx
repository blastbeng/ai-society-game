import { useEffect, useState, type ComponentProps } from 'react';
import type { TechniqueView } from '@ais/world';
import type { BodyView } from '../types';
import { api } from '../api';
import { dict, type Lang } from '../i18n';
import { CloseIcon, TargetIcon } from './Icons';
import { TechniqueCard } from './Technique';
import { factName } from './technique';
import { Memories } from './Memories';

/**
 * The inhabitant sheet: what a body *is*, not what it decides.
 *
 * Needs, temperature, wounds, and the one action it is carrying out. No goal is
 * written here, nothing is asked of the player: this is a window on a living
 * body, and the only action it offers is to keep the camera on it.
 */
export function actionLabel(lang: Lang, action: string): string {
  const t = dict(lang);
  const map: Record<string, string> = {
    idle: t.actionIdle,
    wander: t.actionWander,
    drink: t.actionDrink,
    forage: t.actionForage,
    sleep: t.actionSleep,
    shelter: t.actionShelter,
    nurse: t.actionNurse,
    mourn: t.actionMourn,
    settle: t.actionSettle,
    share: t.actionShare,
    repay: t.actionRepay,
  };
  return map[action] ?? action;
}

/** How a body was doing, in the words the sheet uses for it. */
export function postureLabel(lang: Lang, posture: string): string {
  const t = dict(lang);
  const map: Record<string, string> = {
    standing: t.postureStanding,
    walking: t.postureWalking,
    lying: t.postureLying,
    dead: t.postureDead,
  };
  return map[posture] ?? posture;
}

export function causeLabel(lang: Lang, cause: string | null): string {
  const t = dict(lang);
  if (!cause) return '';
  const map: Record<string, string> = {
    dehydration: t.causeDehydration,
    starvation: t.causeStarvation,
    hypothermia: t.causeHypothermia,
    hyperthermia: t.causeHyperthermia,
    injury: t.causeInjury,
    age: t.causeAge,
  };
  return map[cause] ?? cause;
}

/**
 * What one person owes another, read from *that* person's bond.
 *
 * A bond is directed: what this body owes somebody is on its own record, and
 * what it is owed is on theirs. The sheet shows both sides of the same account,
 * because a debt that can only be seen from one end is half a debt.
 */
function bondCredit(bodies: BodyView[] | undefined, otherId: string, selfId: string): number {
  const other = bodies?.find((b) => b.id === otherId);
  const back = other?.bonds.find((bond) => bond.id === selfId);
  return back ? Math.max(0, back.debtKcal) : 0;
}

function Bar({ label, value, tone }: { label: string; value: number; tone: 'good' | 'warn' | 'bad' }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <div className={`need-row tone-${tone}`}>
      <span className="need-label">{label}</span>
      <span className="need-track" role="meter" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        <span className="need-fill" style={{ width: `${pct}%` }} />
      </span>
      <span className="need-value">{pct}%</span>
    </div>
  );
}

function tone(value: number): 'good' | 'warn' | 'bad' {
  return value < 0.25 ? 'bad' : value < 0.55 ? 'warn' : 'good';
}

/**
 * A body named in a list: the name the world gave, as a door to that body.
 *
 * The bond list and the perceived list are lists of *people*, and they used to
 * print `#98x735-0` where a person goes — the same defect the Codex had, in the
 * one panel a reader opens after clicking a name in the chronicle. A body the
 * world has not named yet is said to be unnamed, never numbered.
 */
function Who({
  id, names, onPick, unnamed,
}: {
  id: string;
  names?: (id: string) => string | null;
  onPick?: (id: string) => void;
  /** What this language says about a body the world has not named. */
  unnamed: string;
}) {
  const name = names?.(id) ?? null;
  if (!name) return <span className="unnamed">{unnamed}</span>;
  if (!onPick) return <span className="who">{name}</span>;
  return (
    <button className="who person-link" onClick={() => onPick(id)}>
      {name}
    </button>
  );
}

/** A bond quantity as a percentage: it is a fraction of the most it can be. */
function pct(value: number): string {
  return `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`;
}

/**
 * What this body has worked out, read from the server when the sheet opens.
 *
 * The live feed carries the count and never the list (a mind holds hundreds of
 * records, and only one sheet is open), so this section fetches the sheet's own
 * body once and again whenever the count moves — a record learned or forgotten
 * while the panel is open. Nothing is invented here: an empty list is the
 * world's answer, not a placeholder, and a failed request says so by leaving
 * the count as the only fact it has.
 */
function Invented({
  records, count, lang, names, onPick, onLocate,
}: {
  records: TechniqueView[] | null;
  count: number;
  lang: Lang;
  names?: (id: string) => string | null;
  onPick?: (id: string) => void;
  onLocate?: (place: { x: number; y: number }) => void;
}) {
  const t = dict(lang);
  const shown = records ?? [];
  return (
    <>
      <div className="section-title">
        {t.invented}
        {count > 0 ? <span className="section-count">{count}</span> : null}
      </div>
      {records != null && shown.length === 0 ? (
        <p className="sheet-empty">{t.inventedNone}</p>
      ) : (
        <ul className="technique-list">
          {shown.map((record) => (
            <TechniqueCard
              key={record.id}
              lang={lang}
              view={record}
              names={names}
              onPick={onPick}
              onLocate={onLocate}
            />
          ))}
        </ul>
      )}
      <p className="sheet-hint">{t.inventedHint}</p>
    </>
  );
}

export function BodySheet({
  lang, body, following, onFollow, onClose, onTalk, talking = false, names, onPick, onLocate, bodies, techniques,
}: {
  lang: Lang;
  body: BodyView;
  /**
   * What this body has worked out, read from its sheet (`GET
   * /api/world/body/:id/sheet`): null while it is being fetched, `[]` when the
   * world has given it nothing. It is a prop and not a fetch inside the panel so
   * that the sheet is a pure window on the world — the container asks, the sheet
   * draws — and so that the whole panel can be rendered and read in a test.
   */
  techniques: TechniqueView[] | null;
  /**
   * The band, when the caller has it: a debt is an account with two sides, and
   * what somebody owes *this* body lives on the other body's bond. Without the
   * list the sheet shows only what this body owes — the state it carries itself.
   */
  bodies?: BodyView[];
  following: boolean;
  onFollow: () => void;
  onClose: () => void;
  /** Words and matter live in their own window: this opens it on this body. */
  onTalk?: () => void;
  /** Whether the chat window is already open on this body. */
  talking?: boolean;
  /** The names the world gave, so a kin is a person and not an engine key. */
  names?: (id: string) => string | null;
  /** Where a kin is pressed: their own sheet. */
  onPick?: (id: string) => void;
  /** Where a record's place is pressed: the map, centred on it. */
  onLocate?: (place: { x: number; y: number }) => void;
}) {
  const t = dict(lang);
  /** How much of this person the ground has taken back: 0 for the living, and
   *  absent in a state written by a build that had no decay — hence the `?? 0`. */
  const taken = body.alive ? 0 : (body.decay ?? 0);
  return (
    // The panel is named by the name the world gave, never by the engine's key:
    // a screen reader announcing "body 98x735-13" is the same defect as printing
    // it, only quieter.
    <aside className="body-sheet" aria-label={`${t.person}: ${body.name ?? t.unnamedPerson}`}>
      <div className="sheet-head">
        <div>
          <div className="eyebrow">{body.alive ? t.aliveNow : t.deadNow}</div>
          {/* Who this is: the name the world gave it, and under it the body
              that carries that name — the age itself, because "Adults" is a life
              phase and a panel that answers "adults" to the question "who?"
              answers nothing. */}
          <div className="sheet-title">
            {body.name ?? <span className="unnamed">{t.unnamedPerson}</span>}
          </div>
          <div className="sheet-sub">
            {body.sex === 'female' ? t.female : t.male} · {Math.floor(body.ageYears)} {t.years}
          </div>
          {/* The engine's key for this body is not a name and is not read: it
              stays in the panel's `aria-label`'s place nowhere. Search still
              finds a body by its id. */}
        </div>
        <button className="icon-btn ghost" onClick={onClose} aria-label={t.close} title={t.close}>
          <CloseIcon />
        </button>
      </div>

      {/* Two doors, never the conversation itself: the camera, and the window
          where words and matter are exchanged. The sheet stays what the body
          is — needs, wounds, bonds — so a long transcript cannot bury it. */}
      <div className="sheet-actions two">
        {onTalk ? (
          <button className={`wide-btn ${talking ? 'active' : ''}`} onClick={onTalk}>
            <span>{t.talk}</span>
          </button>
        ) : null}
        <button className={`wide-btn ${following ? 'active' : ''}`} onClick={onFollow}>
          <TargetIcon />
          <span>{following ? t.releaseFollow : t.follow}</span>
        </button>
      </div>

      <div className="stat-grid two mono">
        <div className="stat"><div className="stat-label">{t.age}</div><div className="stat-value">{Math.floor(body.ageYears)} {t.years}</div></div>
        <div className="stat"><div className="stat-label">{t.height}</div><div className="stat-value">{body.heightM.toFixed(2)} m</div></div>
        <div className="stat"><div className="stat-label">{t.mass}</div><div className="stat-value">{body.massKg.toFixed(0)} kg</div></div>
        <div className="stat">
          <div className="stat-label">{t.action}</div>
          <div className="stat-value">
            {/* A body that is speaking is standing, and saying only "standing"
                would hide the one thing happening to it. The sheet names the
                person it is speaking with, and that name is a door to them. */}
            {body.talkWith ? (
              <>
                {t.actionTalk}
                {' '}
                {names?.(body.talkWith) ?? t.unnamedPerson}
              </>
            ) : body.mournsFor ? (
              // Standing by one of its own dead, and the dead is a person with a
              // name: the panel says for whom, and that name is a door to them.
              <>
                {t.actionMourn}
                {' · '}
                {onPick && names?.(body.mournsFor) ? (
                  <button className="person-link" onClick={() => onPick(body.mournsFor!)}>
                    {names(body.mournsFor)}
                  </button>
                ) : (
                  names?.(body.mournsFor) ?? <span className="unnamed">{t.unnamedPerson}</span>
                )}
              </>
            ) : !body.alive ? (
              // The world clears the action at death: a corpse has none to
              // report, and the sheet says what killed it instead of repeating
              // the last thing the person did while alive.
              <>
                {t.deadNow}
                {body.cause ? ` · ${causeLabel(lang, body.cause)}` : ''}
              </>
            ) : body.action ? (
              actionLabel(lang, body.action)
            ) : (
              t.actionIdle
            )}
          </div>
        </div>
        <div className="stat"><div className="stat-label">{t.coreTemp}</div><div className="stat-value">{body.coreC.toFixed(1)} °C</div></div>
        <div className="stat"><div className="stat-label">{t.livedFor}</div><div className="stat-value">{Math.floor(body.livedMinutes / 1440)} d</div></div>
        {body.handKcal != null && body.handKcal >= 1 ? (
          <div className="stat"><div className="stat-label">{t.inHand}</div><div className="stat-value">{Math.round(body.handKcal)} kcal</div></div>
        ) : null}
        {body.storeKcal != null && body.storeKcal >= 1 ? (
          // What the body keeps beside itself, in kcal (S6): the surplus a good
          // day left, and what the air has already taken of it — the price of
          // keeping, printed so a player can see why a bundle in the heat is a
          // bundle that will not be there.
          <div className="stat">
            <div className="stat-label">{t.kept}</div>
            <div className="stat-value">
              {Math.round(body.storeKcal)} kcal
              {body.storeSpoiledKcal != null && body.storeSpoiledKcal >= 1
                ? ` · ${Math.round(body.storeSpoiledKcal)} ${t.keptSpoiled.toLowerCase()}`
                : ''}
            </div>
          </div>
        ) : null}
        {body.windKcal != null && body.windKcal >= 1 ? (
          <div className="stat">
            <div className="stat-label">{t.windCost}</div>
            <div className="stat-value">{Math.round(body.windKcal)} kcal / {t.day}</div>
          </div>
        ) : null}
        {(body.skills ?? []).map((skill) => (
          // What repetition has taught this body (S6): the act it has practised
          // and the yield that practice buys it, in the sheet's own words for
          // the act — no trade is named, only what the body does.
          <div className="stat" key={skill.task}>
            <div className="stat-label">{t.practice}</div>
            <div className="stat-value">
              {actionLabel(lang, skill.task)} · +{Math.round(skill.bonus * 100)}%
            </div>
          </div>
        ))}
        {body.pregnancyDays != null ? (
          <div className="stat"><div className="stat-label">{t.pregnancy}</div><div className="stat-value">{Math.round(body.pregnancyDays)} / {body.gestationDays} {t.days}</div></div>
        ) : null}
        {body.motherId ? (
          <div className="stat">
            <div className="stat-label">{t.nursedBy}</div>
            <div className="stat-value">
              {onPick && names?.(body.motherId) ? (
                <button className="person-link" onClick={() => onPick(body.motherId!)}>
                  {names(body.motherId)}
                </button>
              ) : (
                names?.(body.motherId) ?? <span className="unnamed">{t.unnamedPerson}</span>
              )}
            </div>
          </div>
        ) : null}
      </div>

      {body.pregnancyDays != null && body.gestationDays > 0 ? (
        <Bar label={t.pregnancy} value={body.pregnancyDays / body.gestationDays} tone="good" />
      ) : null}

      <div className="section-title">{t.needs}</div>
      <Bar label={t.energy} value={body.energy} tone={tone(body.energy)} />
      <Bar label={t.reserve} value={body.reserve} tone="good" />
      <Bar label={t.bodyWater} value={body.water} tone={tone(body.water)} />
      <Bar label={t.warmth} value={body.warmth} tone={tone(body.warmth)} />
      <Bar label={t.health} value={body.health} tone={tone(body.health)} />
      <Bar label={t.fatigue} value={1 - body.fatigue} tone="good" />
      {body.injury > 0.02 ? <Bar label={t.injury} value={1 - body.injury} tone={tone(1 - body.injury)} /> : null}

      <div className="section-title">{t.will}</div>
      {body.intent ? (
        <p className="sheet-will">
          <span className="will-action">{actionLabel(lang, body.intent.action)}</span>
          {/* A share is the one order with a person in it: a mind named somebody
              failing, and the body is carrying the meal to that person (S4,
              session 115). The name is a door to them, like a mourned person's. */}
          {body.intent.action === 'share' && body.shareOf ? (
            <span className="will-because">
              {' — '}
              {t.willFor}{' '}
              {onPick && names?.(body.shareOf) ? (
                <button className="person-link" onClick={() => onPick(body.shareOf!)}>{names(body.shareOf)}</button>
              ) : (
                names?.(body.shareOf) ?? <span className="unnamed">{t.unnamedPerson}</span>
              )}
            </span>
          ) : null}
          {body.intent.because ? <span className="will-because"> — {t.willBecause} {body.intent.because}</span> : null}
          {body.intent.sharedBy > 1
            ? <span className="will-because"> — {t.willTakenWith} {body.intent.sharedBy}</span>
            : null}
          { (body.intent.hops ?? 0) > 0 ? <span className="will-because"> — {t.willCarried}</span> : null}
        </p>
      ) : (
        <p className="sheet-empty">{t.willNone}</p>
      )}

      <div className="section-title">{t.feels}</div>
      <Bar label={t.distress} value={1 - body.distress} tone={tone(1 - body.distress)} />
      <Bar label={t.fearAffect} value={1 - body.fear} tone={tone(1 - body.fear)} />

      <div className="section-title">{t.learned}</div>
      {body.learning ? (
        <>
          <p className="sheet-will">
            <span className="will-action">{body.learning.demonstrated ? t.learningYes : t.learningNot}</span>
            <span className="will-because">
              {' '}— {body.learning.acts} {t.learningActs}, {body.learning.samples} {t.learningSamples}
            </span>
          </p>
          <p className="sheet-hint">{t.learningHint}</p>
        </>
      ) : (
        <p className="sheet-empty">{t.learnedNone}</p>
      )}

      <div className="section-title">
        {t.knows}
        {body.knows > 0 ? <span className="section-count">{body.knows} {t.knowsCount}</span> : null}
      </div>
      {body.bonds.length === 0 ? (
        <p className="sheet-empty">{t.knowsNone}</p>
      ) : (
        <ul className="bond-list">
          {body.bonds.map((bond) => (
            <li key={bond.id} className={`bond-row${bond.dead ? ' bond-dead' : ''}`}>
              <Who id={bond.id} names={names} onPick={onPick} unnamed={t.unnamedPerson} />
              <span className="bond-chips">
                <span className="bond-chip tone-trust">{t.bondTrust} {pct(bond.trust)}</span>
                <span className="bond-chip tone-affection">{t.bondAffection} {pct(bond.affection)}</span>
                {bond.fear > 0.02 ? <span className="bond-chip tone-fear">{t.bondFear} {pct(bond.fear)}</span> : null}
                {bond.resentment > 0.02 ? <span className="bond-chip tone-grudge">{t.bondResentment} {pct(bond.resentment)}</span> : null}
              </span>
              <span className="mono bond-note">
                {bond.dead ? t.bondDead : (
                  <>
                    {bond.debtKcal >= 1 ? `${Math.round(bond.debtKcal)} ${t.bondDebt}` : ''}
                    {bondCredit(bodies, bond.id, body.id) >= 1
                      ? `${bond.debtKcal >= 1 ? ' · ' : ''}${Math.round(bondCredit(bodies, bond.id, body.id))} ${t.bondCredit}`
                      : ''}
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="sheet-hint">{t.bondHint}</p>

      <Invented records={techniques} count={body.techniqueCount} lang={lang} names={names} onPick={onPick} onLocate={onLocate} />

      {/* The places this body goes back to with its people (S4). A practice is a
          place it walked to with the band often enough to remember — not a rule
          anybody gave it — so the row says where and how many times, and pressing
          the row shows the ground. Nothing here can be imposed or punished.
          A practice is something a body *does*: the dead have none, and offering
          them a place to walk back to would describe a body that is not there. */}
      {body.alive ? (
        <>
          <div className="section-title">
            {t.practices}
            {(body.practices?.length ?? 0) > 0 ? <span className="section-count">{body.practices!.length}</span> : null}
          </div>
          {(body.practices?.length ?? 0) === 0 ? (
            <p className="sheet-empty">{t.practicesNone}</p>
          ) : (
            <ul className="practice-list">
              {body.practices!.map((p) => (
                <li key={`${p.need}:${p.action}:${p.x},${p.y}`} className="practice-row">
                  <span className="practice-act">{actionLabel(lang, p.action)}</span>
                  <span className="practice-need">{factName(lang, p.need)}</span>
                  <span className="mono practice-times">{p.times} {t.practiceTimes}</span>
                  {onLocate ? (
                    <button
                      className="icon-btn ghost"
                      onClick={() => onLocate({ x: p.x, y: p.y })}
                      title={t.practiceWhere}
                      aria-label={t.practiceWhere}
                    >
                      <TargetIcon />
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          <p className="sheet-hint">{t.practicesHint}</p>
        </>
      ) : null}

      {/* What this body lived, from its own store: the past of one person, not
          the world's chronicle. It reads itself from the server so the sheet
          stays a window and never invents a memory. */}
      <Memories bodyId={body.id} lang={lang} />

      <div className="section-title">{t.perceives}</div>
      {body.aware.length === 0 ? (
        <p className="sheet-empty">{t.perceivesNone}</p>
      ) : (
        <ul className="aware-list">
          {body.aware.map((seen) => (
            <li key={seen.id} className="aware-row">
              <Who id={seen.id} names={names} onPick={onPick} unnamed={t.unnamedPerson} />
              <span className={`aware-posture posture-${seen.posture}`}>
                {seen.cry > 0.15 ? `${t.crying}` : postureLabel(lang, seen.posture)}
              </span>
              <span className="aware-note">
                {seen.kin === 'child' ? t.kinChild : seen.kin === 'mother' ? t.kinMother : ''}
                {seen.heard ? ` · ${t.heardNotSeen}` : ''}
              </span>
              <span className="mono aware-distance">{seen.distance.toFixed(0)} {t.tiles}</span>
            </li>
          ))}
        </ul>
      )}

      {!body.alive && body.cause ? (
        <p className="sheet-cause">
          {t.deadNow}: {causeLabel(lang, body.cause)}
          {/* What the air has taken back of it. It is the state of the ground,
              not a countdown: the sheet says how far it has gone. */}
          {taken > 0.02 ? <span className="sheet-decay"> · {Math.round(taken * 100)}% {t.decayTaken}</span> : null}
        </p>
      ) : null}
      <p className="sheet-hint">{t.bodySheetHint}</p>
    </aside>
  );
}

/**
 * One body's records, read when its sheet is opened and again when the count
 * moves: a record can be learned or forgotten while the panel is open, and a
 * section that kept the list it was born with would be telling yesterday's
 * world. The state is the server's answer — `null` while the request is in
 * flight, `[]` when the world has given this body nothing — never an invented
 * placeholder.
 */
function useTechniques(bodyId: string, count: number): TechniqueView[] | null {
  const [records, setRecords] = useState<TechniqueView[] | null>(null);
  useEffect(() => {
    if (count === 0) {
      setRecords([]);
      return;
    }
    let alive = true;
    setRecords(null);
    api.sheet(bodyId)
      .then((r) => { if (alive) setRecords(r.body.techniques); })
      .catch(() => { if (alive) setRecords([]); });
    return () => { alive = false; };
  }, [bodyId, count]);
  return records;
}

/**
 * The sheet as the map and the inhabitants drawer use it: the same panel with
 * its records fetched for the body in front of the reader.
 */
export function BodySheetLive({ body, ...rest }: Omit<ComponentProps<typeof BodySheet>, 'techniques'>) {
  const techniques = useTechniques(body.id, body.techniqueCount);
  return <BodySheet {...rest} body={body} techniques={techniques} />;
}
