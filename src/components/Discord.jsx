import { useEffect, useState } from "react";
import { useI18n } from "../i18n.jsx";
import { LINKS, discordUrl } from "../config.js";

export const DiscordIcon = ({ size = 22 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
    <path d="M20.3 4.4A19.6 19.6 0 0 0 15.4 3l-.6 1.3a18.2 18.2 0 0 0-5.6 0L8.6 3a19.6 19.6 0 0 0-4.9 1.5C.6 9.1-.3 13.7.1 18.2a19.8 19.8 0 0 0 6 3l1.3-2.1a12.8 12.8 0 0 1-2-1l.5-.4a14.1 14.1 0 0 0 12.2 0l.5.4c-.6.4-1.3.7-2 1l1.3 2.1a19.7 19.7 0 0 0 6-3c.5-5.2-.9-9.8-3.6-13.8zM8 15.4c-1.2 0-2.2-1.1-2.2-2.4S6.8 10.6 8 10.6s2.2 1.1 2.2 2.4-1 2.4-2.2 2.4zm8 0c-1.2 0-2.2-1.1-2.2-2.4s1-2.4 2.2-2.4 2.2 1.1 2.2 2.4-1 2.4-2.2 2.4z" />
  </svg>
);

// L'API publique des invitations accepte les requêtes du navigateur (CORS) :
// nom, icône et compteurs à jour sans passer par l'Action GitHub.
// Si elle échoue (hors ligne, rate limit), la carte s'affiche quand même
// avec le nom par défaut et le bouton d'invitation.
const FALLBACK_NAME = "El rincón de Sara";

function useDiscordInvite(code) {
  const [info, setInfo] = useState(null);
  useEffect(() => {
    if (!code) return;
    const ctrl = new AbortController();
    fetch(`https://discord.com/api/v10/invites/${code}?with_counts=true`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!j?.guild) return;
        setInfo({
          name: j.guild.name,
          icon: j.guild.icon
            ? `https://cdn.discordapp.com/icons/${j.guild.id}/${j.guild.icon}.png?size=128`
            : null,
          members: j.approximate_member_count ?? null,
          online: j.approximate_presence_count ?? null,
        });
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, [code]);
  return info;
}

export default function Discord() {
  const { t, lang } = useI18n();
  const url = discordUrl();
  const info = useDiscordInvite(LINKS.discord);
  const [iconFailed, setIconFailed] = useState(false);
  if (!url) return null;

  const num = (v) => new Intl.NumberFormat(lang).format(v);

  return (
    <section id="discord" className="section">
      <h2 className="section-title">{t("discord.title")}</h2>
      <p className="section-subtitle">{t("discord.subtitle")}</p>

      <div className="discord-card">
        <div className="discord-head">
          <div className="discord-icon">
            {info?.icon && !iconFailed ? (
              <img src={info.icon} alt="" width="72" height="72" onError={() => setIconFailed(true)} />
            ) : (
              <DiscordIcon size={34} />
            )}
          </div>
          <div>
            <p className="discord-name">{info?.name ?? FALLBACK_NAME}</p>
            {info?.members != null && (
              <p className="discord-counts">
                {info.online != null && (
                  <span>
                    <span className="discord-dot" aria-hidden="true" />
                    {num(info.online)} {t("discord.online")}
                  </span>
                )}
                <span>
                  {num(info.members)} {t("discord.members")}
                </span>
              </p>
            )}
          </div>
        </div>

        <p className="discord-text">{t("discord.text")}</p>

        <a className="btn btn-discord" href={url} target="_blank" rel="noreferrer">
          <DiscordIcon />
          <span>{t("discord.cta")}</span>
        </a>
      </div>
    </section>
  );
}
