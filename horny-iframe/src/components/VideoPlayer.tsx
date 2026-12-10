import { useEffect, useInsertionEffect, useRef } from "react";
import { NO_REFERRER_HOSTS, PLAY_AD_URL } from "../config";
import { isHlsPlaylist } from "../lib/decodeVideoUrl";
import "../player.css";

// Port of the horny69.com "ptape" player: same markup, CSS classes and behaviour.
const SVG = {
  fill: "fill-current",
  play: "M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z",
  back: "M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8M3 3v5h5",
  fwd: "M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8m0-5v5h-5",
  vol: "M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z",
  max: "M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2v-3",
  min: "M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3",
};

function Icon({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const PlayIcon = ({ className = "" }) => (
  <Icon className={`${className} ${SVG.fill}`.trim()}>
    <path d={SVG.play} />
  </Icon>
);

const PauseIcon = ({ className }: { className: string }) => (
  <Icon className={`${className} ${SVG.fill}`}>
    <rect x="14" y="3" width="5" height="18" rx="1" />
    <rect x="5" y="3" width="5" height="18" rx="1" />
  </Icon>
);

const RestartIcon = () => (
  <Icon className="h-4 w-4 shrink-0">
    <path d={SVG.back} />
  </Icon>
);

function formatTime(value: number): string {
  const t = Math.max(0, Math.floor(Number(value) || 0));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = String(t % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

export function VideoPlayer({ url, poster, title }: { url: string; poster?: string; title?: string }) {
  const videoUrl = new URL(url);
  const noReferrer = NO_REFERRER_HOSTS.includes(videoUrl.hostname);
  const hls = isHlsPlaylist(videoUrl);
  const rootRef = useRef<HTMLDivElement>(null);

  // Insertion effects run before the first fetch, so the request already omits the referrer.
  useInsertionEffect(() => {
    if (!noReferrer) return;
    const meta = document.createElement("meta");
    meta.name = "referrer";
    meta.content = "no-referrer";
    document.head.appendChild(meta);
    return () => meta.remove();
  }, [noReferrer]);

  useEffect(() => {
    const root = rootRef.current!;
    const ac = new AbortController();
    const { signal } = ac;
    const $ = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
    const video = $<HTMLVideoElement>("video");
    const seek = $<HTMLInputElement>(".ptape-player__seek");
    const vol = $<HTMLInputElement>(".ptape-player__vol");
    const tip = $(".ptape-player__tip");
    const hint = $(".ptape-player__hint");
    const speed = $(".ptape-player__speed");
    const time = $(".ptape-player__time");
    const storeKey = `ptape:pos:${url}`;
    let store: Storage | Record<string, string> = {};
    try {
      store = localStorage;
    } catch {
      /* storage blocked in this frame; resume stays off */
    }
    let resumeAt = Number(store[storeKey]) || 0;
    let idleTimer = 0;
    let tapTimer = 0;
    let lastTap = 0;
    let seekAcc = 0;
    let hlsInstance: { destroy(): void } | undefined;

    const fail = () => root.classList.add("is-error");
    let adOpened = false;
    const openPlayAd = () => {
      if (adOpened) return;
      adOpened = true;
      window.open(PLAY_AD_URL, "_blank");
    };
    const toggle = () => {
      if (!video.paused) return video.pause();
      openPlayAd();
      return video.play().catch(() => {});
    };
    const wake = () => {
      root.classList.remove("is-idle");
      clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => root.classList.toggle("is-idle", !video.paused), 2500);
    };
    const skip = (delta: number, shown = delta) => {
      if (!video.readyState) return;
      video.currentTime = Math.min(Math.max(video.currentTime + delta, 0), video.duration);
      hint.textContent = shown < 0 ? `« ${-shown}s` : `${shown}s »`;
      hint.dataset.side = shown < 0 ? "l" : "r";
      hint.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 700, easing: "ease-in" });
    };

    const actions: Record<string, () => unknown> = {
      play: toggle,
      back: () => skip(-5),
      fwd: () => skip(5),
      mute: () => {
        video.muted = !video.muted;
        if (!video.volume) video.volume = 1;
      },
      speed: () => (video.playbackRate = video.playbackRate >= 2 ? 0.5 : video.playbackRate + 0.25),
      fs: () =>
        document.fullscreenElement
          ? document.exitFullscreen()
          : root.requestFullscreen
            ? root
                .requestFullscreen()
                .then(() => {
                  if (video.videoWidth > video.videoHeight) void screen.orientation?.lock?.("landscape");
                })
                .catch(() => {})
            : (video as HTMLVideoElement & { webkitEnterFullscreen?: () => void }).webkitEnterFullscreen?.(),
      restart: () => {
        resumeAt = 0;
        toggle();
      },
      retry: () => location.reload(),
    };
    const keys: Record<string, string> = {
      " ": "play",
      k: "play",
      ArrowLeft: "back",
      ArrowRight: "fwd",
      m: "mute",
      f: "fs",
    };

    const syncProgress = () => {
      const d = video.duration || 0;
      const b = video.buffered;
      seek.max = String(d);
      seek.valueAsNumber = video.currentTime;
      seek.style.cssText = `--p:${(video.currentTime / d) * 100 || 0}%;--b:${((b.length && b.end(b.length - 1) / d) * 100) || 0}%`;
      time.textContent = `${formatTime(video.currentTime)} / ${formatTime(d)}`;
    };
    const syncState = () => {
      if (!video.paused) root.classList.add("is-started");
      root.classList.toggle("is-playing", !video.paused);
      root.classList.toggle("is-waiting", !video.paused && video.readyState < 3);
      root.classList.toggle("is-muted", video.muted || !video.volume);
      vol.valueAsNumber = video.muted ? 0 : video.volume;
      vol.style.cssText = `--p:${vol.valueAsNumber * 100}%`;
      speed.textContent = `${video.playbackRate}x`;
      wake();
    };

    root.classList.toggle("has-resume", resumeAt > 0);
    $("[data-at]").textContent = formatTime(resumeAt);

    const on = <K extends keyof HTMLVideoElementEventMap>(type: K, fn: () => void, once = false) =>
      video.addEventListener(type, fn, { once, signal });
    on("loadedmetadata", () => {
      if (resumeAt < video.duration - 10) video.currentTime = resumeAt;
    }, true);
    on("timeupdate", () => {
      store[storeKey] = String(video.currentTime | 0);
      syncProgress();
    });
    on("ended", () => delete store[storeKey]);
    on("progress", syncProgress);
    on("durationchange", syncProgress);
    on("error", fail);
    for (const e of ["play", "pause", "playing", "waiting", "volumechange", "ratechange"] as const) on(e, syncState);

    seek.addEventListener("input", () => {
      video.currentTime = seek.valueAsNumber;
      wake();
    }, { signal });
    seek.addEventListener("pointermove", (e) => {
      const r = seek.getBoundingClientRect();
      const f = Math.min(Math.max((e.clientX - r.left) / r.width, 0), 1);
      tip.style.left = `${f * 100}%`;
      tip.textContent = formatTime(f * video.duration);
    }, { signal });
    vol.addEventListener("input", () => {
      video.volume = vol.valueAsNumber;
      video.muted = !video.volume;
    }, { signal });
    document.addEventListener("fullscreenchange", () => root.classList.toggle("is-fs", document.fullscreenElement === root), { signal });

    // Source: the iframe payload gives one URL; HLS goes through hls.js unless Safari plays it natively.
    if (hls && video.canPlayType("application/vnd.apple.mpegurl")) video.src = url;
    else if (hls) {
      video.addEventListener("play", () => {
        import("hls.js/dist/hls.light.mjs").then(({ default: Hls }) => {
          if (signal.aborted) return;
          if (!Hls.isSupported()) return fail();
          const h = new Hls();
          hlsInstance = h;
          h.on(Hls.Events.ERROR, (_e, d) => d.fatal && fail());
          h.loadSource(url);
          h.attachMedia(video);
        }, fail);
      }, { once: true, signal });
    } else video.src = url;

    root.addEventListener("pointermove", (e) => e.pointerType === "mouse" && wake(), { signal });
    root.addEventListener("keydown", (e) => {
      const act = actions[keys[e.key]];
      const target = e.target as HTMLElement;
      if (!act || e.ctrlKey || e.metaKey || target === vol || (e.key === " " && target.tagName === "BUTTON")) return;
      e.preventDefault();
      wake();
      act();
    }, { signal });
    root.addEventListener("click", (e) => {
      const target = e.target as HTMLElement;
      const act = target.closest<HTMLElement>("[data-act]")?.dataset.act;
      if (act || target.closest(".ptape-player__bar, .ptape-player__error")) {
        wake();
        if (act) actions[act]();
        return;
      }
      const double = e.timeStamp - lastTap < 350;
      lastTap = e.timeStamp;
      if (!root.classList.contains("is-started")) return toggle();
      clearTimeout(tapTimer);
      if (double) {
        const d = e.clientX - root.getBoundingClientRect().left < root.clientWidth / 2 ? -5 : 5;
        seekAcc = Math.sign(seekAcc) === Math.sign(d) ? seekAcc + d : d;
        return skip(d, seekAcc);
      }
      seekAcc = 0;
      tapTimer = window.setTimeout(
        e.pointerType === "mouse" ? toggle : () => (video.paused || root.classList.contains("is-idle") ? wake() : root.classList.add("is-idle")),
        350,
      );
    }, { signal });

    return () => {
      ac.abort();
      clearTimeout(idleTimer);
      clearTimeout(tapTimer);
      hlsInstance?.destroy();
      video.removeAttribute("src");
      video.load();
    };
  }, [url, hls]);

  return (
    <div ref={rootRef} className="ptape-player" tabIndex={0} role="region" aria-label={title ?? "Video player"}>
      <video poster={poster} preload="none" playsInline />
      <span className="ptape-player__spinner" aria-hidden="true" />
      <span className="ptape-player__hint" aria-hidden="true" />
      <div className="ptape-player__center">
        <button type="button" data-act="back" aria-label="Back 5 seconds">
          <Icon className="h-4 w-4 shrink-0">
            <path d={SVG.back} />
          </Icon>
          <b>5</b>
        </button>
        <button type="button" data-act="play" aria-label="Play / Pause">
          <PlayIcon className="i-play" />
          <PauseIcon className="i-pause" />
        </button>
        <button type="button" data-act="fwd" aria-label="Forward 5 seconds">
          <Icon className="h-4 w-4 shrink-0">
            <path d={SVG.fwd} />
          </Icon>
          <b>5</b>
        </button>
      </div>
      <div className="ptape-player__resume">
        <button type="button" className="ptape-player__pill is-brand" data-act="play">
          <PlayIcon />
          Resume <span data-at />
        </button>
        <button type="button" className="ptape-player__pill" data-act="restart">
          <RestartIcon />
          Start over
        </button>
      </div>
      <div className="ptape-player__bar">
        <div className="ptape-player__progress">
          <input type="range" className="ptape-player__seek" min="0" max="0" step="0.1" defaultValue="0" aria-label="Seek" />
          <span className="ptape-player__tip" aria-hidden="true" />
        </div>
        <button type="button" data-act="play" aria-label="Play / Pause">
          <PlayIcon className="i-play" />
          <PauseIcon className="i-pause" />
        </button>
        <div className="ptape-player__volume">
          <button type="button" data-act="mute" aria-label="Mute / Unmute">
            <Icon className="i-vol">
              <path d={SVG.vol} />
              <path d="M16 9a5 5 0 0 1 0 6M19.364 18.364a9 9 0 0 0 0-12.728" />
            </Icon>
            <Icon className="i-muted">
              <path d={SVG.vol} />
              <path d="m22 9-6 6m0-6 6 6" />
            </Icon>
          </button>
          <input type="range" className="ptape-player__vol" min="0" max="1" step="0.05" defaultValue="1" aria-label="Volume" />
        </div>
        <span className="ptape-player__time">0:00 / 0:00</span>
        <button type="button" className="ptape-player__speed" data-act="speed" aria-label="Playback speed">
          1x
        </button>
        <button type="button" data-act="fs" aria-label="Fullscreen">
          <Icon className="i-max">
            <path d={SVG.max} />
          </Icon>
          <Icon className="i-min">
            <path d={SVG.min} />
          </Icon>
        </button>
      </div>
      <div className="ptape-player__error" role="alert">
        <p>This video can’t be played right now.</p>
        <button type="button" className="ptape-player__pill is-brand" data-act="retry">
          Try again
        </button>
      </div>
    </div>
  );
}
