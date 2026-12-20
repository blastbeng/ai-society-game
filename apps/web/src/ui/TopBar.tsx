import { weatherCategory, windCompass } from '@ais/world';
import type { FrameInfo, SessionUser } from '../types';
import { WeatherIcon, weatherKey } from './WeatherIcon';
import { SpeedMenu } from './SpeedMenu';
import { LogoMark, MoonIcon, PauseIcon, PlayIcon, SettingsIcon, SunIcon, UserIcon } from './Icons';
import { dict, type Lang } from '../i18n';

interface Props {
  frame: FrameInfo | null;
  worldName: string;
  user: SessionUser | null;
  preview: boolean;
  lang: Lang;
  paused: boolean;
  speed: number;
  live: boolean;
  /** Living bodies in the simulated state. Never a cap, never an estimate. */
  population: number;
  /** Only a site administrator may move time: everybody else reads it. */
  canSpeed: boolean;
  onToggleLang: () => void;
  onPause: () => void;
  onSpeed: (speed: number) => void;
  onSettings: () => void;
  onLogout: () => void;
  onOpenUser: () => void;
}

/** The sky's four phases, as the dictionary spells them. */
const PHASE_LABEL = { dawn: 'dawn', day: 'daylight', dusk: 'dusk', night: 'night' } as const;

export function TopBar(props: Props) {
  const t = dict(props.lang);
  const f = props.frame;
  const weather = f?.weather;
  const category = weather ? weatherCategory(weather) : 'clear';
  const clock = f?.clock;
  const season = clock ? t[clock.season] : '—';
  /*
    The phase is the sky's, not a table of hours: the map is lit by `FrameInfo.phase`,
    which the renderer takes from the same ephemeris that draws the sun, the shadows
    and the compass. Two tables (one here, one there) drifted apart at high latitudes
    and, once the speed was raised, said "night" over a world that the exposure was
    lighting with a whole day. At warp the phase is the day's, and the tooltip says so.
  */
  const phase = f ? t[PHASE_LABEL[f.phase]] : '—';
  const hh = clock ? String(clock.hour).padStart(2, '0') : '--';
  const mm = clock ? String(clock.minute).padStart(2, '0') : '--';

  return (
    <header className="topbar">
      <div className="brand">
        <LogoMark size={34} />
        <div className="brand-text">
          <div className="brand-title">A SOCIETY</div>
          <div className="brand-sub">{t.about}</div>
        </div>
      </div>

      <div className="world-chip" title={`${t.worldName}: ${props.worldName}`}>
        <span className="world-chip-dot" />
        <span>{props.worldName}</span>
        <span className={`live-dot ${props.live ? 'on' : ''}`} title={props.live ? t.live : t.serverUnreachable} />
      </div>

      <div className="time-weather">
        {/* The full date is always in the title, and the bar itself keeps the
            year and the day at every width (on a phone stacked above the
            season): the World drawer repeats them beside the climate. */}
        <div
          className="clock-block"
          title={clock
            ? `${t.year} ${clock.year} · ${t.today} ${clock.dayOfYear} · ${season} · ${phase}${f && f.warp > 0 ? ` (${t.warpLight})` : ''}`
            : undefined}
        >
          <div className="clock-time">{hh}:{mm}</div>
          <div className="clock-date">
            <span className="date-year">{clock ? `${t.year} ${clock.year} · ${t.today} ${clock.dayOfYear}` : '—'}</span>
            <span className="sep">·</span>
            <span className="season">{season}</span>
            <span className="sep">·</span>
            <span className="phase">{phase}</span>
          </div>
        </div>
        <div className="weather-block">
          <span className="weather-icon"><WeatherIcon kind={category} size={26} /></span>
          <div>
            <div className="weather-line">
              <strong>{weather ? Math.round(weather.temperature) : '—'}°C</strong>
              <span>{t[weatherKey(category)]}</span>
            </div>
            <div className="weather-sub">
              {weather ? `${t.wind} ${windCompass(weather.windDir)} ${weather.windSpeed.toFixed(0)} m/s` : '—'}
              {weather ? <span className="sep">·</span> : null}
              {weather ? `${t.clouds} ${Math.round(weather.cloud * 100)}%` : ''}
            </div>
          </div>
        </div>
      </div>

      <div className="top-actions">
        <div className="pop-pill" title={t.population}>
          <span className="pop-number">{props.population}</span>
          <span className="pop-label">{t.population}</span>
        </div>
        {/*
          Pause and resume stand on their own and are never hidden: they are the
          one control that has to be reachable at every width, in every drawer,
          by a thumb. The speed is one dropdown next to them (the ladder up to
          the fastest rung the host can live, `maxLiveSpeedFor`), and for a
          visitor who may not move time it is a readable chip — the button is
          still there, and says why it refuses.
        */}
        <div className="time-controls">
          <button
            className={`icon-btn time-btn ${props.paused ? 'paused' : ''} ${props.canSpeed ? '' : 'locked'}`}
            onClick={props.onPause}
            title={props.canSpeed ? (props.paused ? t.play : t.pause) : t.speedAdminOnly}
            aria-label={props.paused ? t.play : t.pause}
            aria-disabled={props.canSpeed ? undefined : true}
          >
            {props.paused ? <PlayIcon /> : <PauseIcon />}
          </button>
          {props.canSpeed ? (
            <SpeedMenu speed={props.speed} paused={props.paused} label={t.speed} onChange={props.onSpeed} />
          ) : (
            <span className="speed-chip" title={t.speedAdminOnly}>{props.paused ? t.paused : `${props.speed}×`}</span>
          )}
        </div>
        <div className="sun-moon-pill" title={`${t.sun} / ${t.moon}`}>
          <span className={f && f.sun.altitude > 0 ? 'lum on' : 'lum'}><SunIcon width={15} height={15} /></span>
          <span className={f && f.moon.altitude > 0 ? 'lum on' : 'lum'}><MoonIcon width={15} height={15} /></span>
        </div>
        <button className="lang-btn" onClick={props.onToggleLang} title={t.language} aria-label={t.language}>
          {props.lang.toUpperCase()}
        </button>
        <button className="icon-btn" onClick={props.onSettings} title={t.settings} aria-label={t.settings}>
          <SettingsIcon />
        </button>
        <button className="user-btn" onClick={props.onOpenUser} title={props.user?.displayName ?? t.login} aria-label={t.login}>
          <UserIcon width={17} height={17} />
          <span className="user-name">{props.user?.displayName ?? (props.preview ? 'preview' : '—')}</span>
        </button>
      </div>
    </header>
  );
}
