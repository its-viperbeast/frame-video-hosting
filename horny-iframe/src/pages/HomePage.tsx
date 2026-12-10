import { useEffect, useState, type FormEvent } from "react";
import { ALLOWED_STREAM_HOSTS } from "../config";
import { encodeVideoPayload } from "../lib/decodeVideoUrl";
import "../home.css";

type Result = { url: string; code: string } | { error: string };

function embedCode(url: string, title: string) {
  const safeTitle = title.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
  return `<iframe
  src="${url}"
  style="position:absolute;inset:0;width:100%;height:100%;border:0;"
  sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
  allow="fullscreen; encrypted-media"
  title="${safeTitle || "Video Player"}"
  loading="lazy"
  allowfullscreen>
</iframe>`;
}

export function HomePage() {
  const [result, setResult] = useState<Result | null>(null);
  const [copied, setCopied] = useState("");

  useEffect(() => {
    document.title = "Iframe Manager";
  }, []);

  function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const title = String(data.get("title") ?? "").trim();
    try {
      const payload = encodeVideoPayload({
        url: String(data.get("video") ?? ""),
        thumbnail: String(data.get("thumbnail") ?? ""),
        title,
      });
      const url = `${window.location.origin}/video/${payload}`;
      setCopied("");
      setResult({ url, code: embedCode(url, title) });
    } catch (error) {
      setResult({ error: error instanceof Error ? error.message : "Could not create the embed." });
    }
  }

  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(`${label} copied`);
    } catch {
      setCopied("Clipboard unavailable. Select the text and copy it.");
    }
  }

  const embed = result && "url" in result ? result : null;

  return (
    <div className="home">
      <header className="home-bar">
        <a className="home-mark" href="#top">
          <span className="home-mark__dot" aria-hidden="true" />
          Iframe Manager
        </a>
        <nav className="home-nav" aria-label="Page">
          <a href="#features">Features</a>
          <a href="#create">Create embed</a>
        </nav>
      </header>

      <main id="top">
        <section className="home-hero">
          <div className="home-hero__copy">
            <h1>Put a player on any page.</h1>
            <p>
              Iframe Manager turns a video URL into an embed. Paste the code on a site and the player
              handles playback, resume, and fullscreen.
            </p>
            <a className="home-cta" href="#create">
              Create an embed
            </a>
          </div>
          <div className="home-stage" aria-hidden="true">
            <div className="home-stage__screen">
              <span className="home-stage__play">
                <svg viewBox="0 0 24 24" focusable="false">
                  <path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z" />
                </svg>
              </span>
              <span className="home-stage__bar">
                <span className="home-stage__progress" />
              </span>
            </div>
          </div>
        </section>

        <section className="home-features" id="features">
          <h2>What the embed does</h2>
          <ul>
            <li>
              <strong>MP4 and HLS</strong>
              <span>Plays direct files and playlists from the allowed stream hosts.</span>
            </li>
            <li>
              <strong>Resume</strong>
              <span>Remembers the last position and offers resume or start over.</span>
            </li>
            <li>
              <strong>Controls</strong>
              <span>Keyboard play, seek, mute, and fullscreen, including phones.</span>
            </li>
          </ul>
        </section>

        <section className="home-create" id="create">
          <div className="home-create__intro">
            <h2>Create an embed</h2>
            <p>Video URL is required. Thumbnail and title are optional.</p>
          </div>
          <form className="home-form" onSubmit={generate} onChange={() => setResult(null)}>
            <label>
              Video URL
              <input name="video" type="url" required placeholder="https://" autoComplete="off" />
            </label>
            <label>
              Thumbnail URL
              <input name="thumbnail" type="url" placeholder="https://" autoComplete="off" />
            </label>
            <label>
              Title
              <input name="title" type="text" autoComplete="off" />
            </label>
            {result && "error" in result && (
              <p className="home-error" role="alert">
                {result.error}
              </p>
            )}
            <button type="submit">Create embed</button>
          </form>

          {embed && (
            <div className="home-result">
              <div className="home-preview">
                <iframe
                  src={embed.url}
                  title="Embed preview"
                  sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
                  allow="fullscreen; encrypted-media"
                  allowFullScreen
                />
              </div>
              <label htmlFor="embed-link">Embed link</label>
              <input id="embed-link" readOnly value={embed.url} />
              <label htmlFor="embed-code">Iframe code</label>
              <textarea id="embed-code" readOnly rows={8} value={embed.code} spellCheck={false} />
              <div className="home-result__actions">
                <button type="button" onClick={() => copy(embed.code, "Iframe code")}>
                  Copy iframe
                </button>
                <button type="button" className="home-ghost" onClick={() => copy(embed.url, "Link")}>
                  Copy link
                </button>
              </div>
              <p className="home-status" role="status">
                {copied || "Embed ready."}
              </p>
            </div>
          )}
        </section>
      </main>

      <footer className="home-foot">
        <p>Streams play from {ALLOWED_STREAM_HOSTS.join(", ")}.</p>
      </footer>
    </div>
  );
}
