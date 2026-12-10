export const ALLOWED_STREAM_HOSTS: readonly string[] = [
  "video.twimg.com",
  "serve.octastream.online",
  "video.sexwave.net",
  "cdn.veporn.com"
];

export const NO_REFERRER_HOSTS: readonly string[] = ["video.twimg.com", "cdn.veporn.com"];

// Button gradient [from, to] per stream host; hosts not listed keep the default violet from index.css.
export const HOST_THEMES: Readonly<Record<string, readonly [string, string]>> = {
  "video.twimg.com": ["#60a5fa", "#2563eb"],
  "serve.octastream.online": ["#34d399", "#059669"],
  "video.sexwave.net": ["#fb7185", "#e11d48"],
  "cdn.veporn.com": ["#fd5c63", "#d94950"]
};
