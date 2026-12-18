import { useI18n, formatDate } from "../i18n.jsx";

// Petit Planet n'a pas d'API publique de profil (contrairement à Genshin via
// Enka) : la section montre donc les vidéos de Sara sur le jeu, repérées par
// leur titre dans scripts/fetch-data.mjs.
const PETIT_PLANET = /petit\s*planet/i;

function ppVideos(youtube) {
  const list = [
    ...(youtube.petitPlanet ?? []),
    // tant que l'Action n'a pas encore généré « petitPlanet » : repli sur les listes générales
    ...(youtube.videos ?? []).map((v) => ({ ...v, short: false })),
    ...(youtube.shorts ?? []).map((v) => ({ ...v, short: true })),
  ].filter((v) => PETIT_PLANET.test(v.title));
  const seen = new Set();
  return list
    .filter((v) => !seen.has(v.id) && seen.add(v.id))
    .sort((a, b) => b.published.localeCompare(a.published))
    .slice(0, 6);
}

const Sprout = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
    <path d="M12 21v-9" strokeLinecap="round" />
    <path d="M12 12c0-4 2.6-6.5 7-6.5 0 4.2-2.8 6.5-7 6.5z" strokeLinejoin="round" />
    <path d="M12 14.5c0-3.3-2.2-5.4-6-5.4 0 3.5 2.4 5.4 6 5.4z" strokeLinejoin="round" />
  </svg>
);

export default function PetitPlanet({ youtube }) {
  const { t, lang } = useI18n();
  if (!youtube) return null;
  const videos = ppVideos(youtube);
  if (videos.length === 0) return null;

  return (
    <section id="petit-planet" className="section petit-planet">
      <h2 className="section-title">{t("pp.title")}</h2>
      <p className="section-subtitle">{t("pp.subtitle")}</p>
      <p className="pp-intro">
        <Sprout /> {t("pp.intro")}
      </p>

      <div className="video-grid">
        {videos.map((v) => (
          <a
            key={v.id}
            className="video-card"
            href={v.short ? `https://www.youtube.com/shorts/${v.id}` : `https://www.youtube.com/watch?v=${v.id}`}
            target="_blank"
            rel="noreferrer"
          >
            <div className="video-thumb">
              <img src={`https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`} alt="" loading="lazy" />
              <span className="play-badge" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor">
                  <path d="M8 5.5v13l11-6.5z" />
                </svg>
              </span>
              {v.short && <span className="pp-short-tag">Short</span>}
            </div>
            <div className="video-meta">
              <h3>{v.title}</h3>
              <time dateTime={v.published}>{formatDate(v.published, lang)}</time>
            </div>
          </a>
        ))}
      </div>
    </section>
  );
}
