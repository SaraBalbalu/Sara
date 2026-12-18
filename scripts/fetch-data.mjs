// Récupère les données affichées sur le site (vitrine Genshin via Enka.Network
// + dernières vidéos YouTube via le flux RSS) et les écrit dans data/*.json.
// Lancé par GitHub Actions sur planning (voir .github/workflows/update-data.yml)
// ou à la main : node scripts/fetch-data.mjs
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const UID = "701046437";
const YT_CHANNEL_ID = "UCk1RTSRukrwZ4yp9howY21A";
const YT_HANDLE = "LadySara01";
// les vidéos dont le titre correspond vont aussi dans la section Petit Planet
const PETIT_PLANET = /petit\s*planet/i;
// via jsDelivr plutôt que raw.githubusercontent.com : CDN mis en cache, pas de rate limit
// (store/gi/ : l'ancien store/ à la racine n'est plus mis à jour)
const ENKA_STORE = "https://cdn.jsdelivr.net/gh/EnkaNetwork/API-docs@master/store/gi";
const UA = { "User-Agent": "sara-fansite/1.0 (github.com/SaraBalbalu/Sara)" };
// aucune requête ne doit pouvoir bloquer l'Action indéfiniment
const TIMEOUT_MS = 20_000;
const timeout = () => AbortSignal.timeout(TIMEOUT_MS);

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = join(root, "public", "data");

const ELEMENTS = {
  Water: "hydro", Electric: "electro", Grass: "dendro", Fire: "pyro",
  Ice: "cryo", Wind: "anemo", Rock: "geo",
};

// le store gi/ donne des chemins "/ui/UI_xxx.png" : on garde juste "UI_xxx"
const uiName = (path) => path?.replace(/^\/ui\//, "").replace(/\.png$/, "") ?? null;

// une seule nouvelle tentative : suffit pour absorber un timeout ou un 5xx passager
async function getJson(url, retry = true) {
  try {
    const res = await fetch(url, { headers: UA, signal: timeout() });
    if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    if (!retry) throw err;
    console.warn(`Nouvelle tentative : ${err.message}`);
    return getJson(url, false);
  }
}

function decodeEntities(s) {
  return s
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
}

// fightPropMap : identifiants des stats finales côté Enka
const FIGHT_PROPS = { hp: "2000", atk: "2001", def: "2002", em: "28", critRate: "20", critDmg: "22", er: "23" };
// bonus de dégâts élémentaire correspondant à l'élément du personnage
const ELEM_BONUS_PROP = {
  pyro: "40", electro: "41", hydro: "42", dendro: "43", anemo: "44", geo: "45", cryo: "46",
};

function extractDetails(info, element, name) {
  if (!info?.fightPropMap) return null;
  const fp = info.fightPropMap;
  const pct = (v) => Math.round((v ?? 0) * 1000) / 10;
  const weaponEquip = (info.equipList ?? []).find((e) => e.flat?.itemType === "ITEM_WEAPON");
  let weapon = null;
  if (weaponEquip) {
    weapon = {
      icon: weaponEquip.flat.icon,
      rarity: weaponEquip.flat.rankLevel,
      level: weaponEquip.weapon?.level ?? null,
      refinement: Object.values(weaponEquip.weapon?.affixMap ?? {})[0] + 1 || null,
      name: name(weaponEquip.flat.nameTextMapHash),
    };
  }
  return {
    stats: {
      hp: Math.round(fp[FIGHT_PROPS.hp] ?? 0),
      atk: Math.round(fp[FIGHT_PROPS.atk] ?? 0),
      def: Math.round(fp[FIGHT_PROPS.def] ?? 0),
      em: Math.round(fp[FIGHT_PROPS.em] ?? 0),
      critRate: pct(fp[FIGHT_PROPS.critRate]),
      critDmg: pct(fp[FIGHT_PROPS.critDmg]),
      er: pct(fp[FIGHT_PROPS.er]),
      elemBonus: element ? pct(fp[ELEM_BONUS_PROP[element]]) : 0,
    },
    constellations: (info.talentIdList ?? []).length,
    friendship: info.fetterInfo?.expLevel ?? null,
    weapon,
  };
}

async function fetchGenshin() {
  const [enka, chars, loc, pfps] = await Promise.all([
    getJson(`https://enka.network/api/uid/${UID}`),
    getJson(`${ENKA_STORE}/avatars.json`),
    getJson(`${ENKA_STORE}/locs.json`),
    getJson(`${ENKA_STORE}/pfps.json`),
  ]);

  const p = enka.playerInfo;
  const detailByAvatar = new Map(
    (enka.avatarInfoList ?? []).map((a) => [a.avatarId, a]),
  );
  const name = (hash) => ({
    en: loc.en?.[hash] ?? null,
    es: loc.es?.[hash] ?? null,
    fr: loc.fr?.[hash] ?? null,
  });

  const showcase = p.showAvatarInfoList ?? [];

  // Les personnages sortis très récemment manquent parfois dans le store Enka :
  // on complète avec l'API de gi.yatta.moe (Project Amber)
  let yatta = null;
  if (showcase.some((a) => !chars[String(a.avatarId)]?.SideIconName)) {
    const [en, es, fr] = await Promise.all(
      ["en", "es", "fr"].map((l) => getJson(`https://gi.yatta.moe/api/v2/${l}/avatar`)),
    );
    yatta = { en: en.data.items, es: es.data.items, fr: fr.data.items };
  }

  const characters = showcase.map((a) => {
    const id = String(a.avatarId);
    const c = chars[id];
    let base;
    if (!c || !c.SideIconName) {
      const y = yatta?.en[id];
      base = y
        ? {
            id: a.avatarId,
            level: a.level,
            element: ELEMENTS[y.element] ?? null,
            icon: y.icon,
            rarity: y.rank,
            name: {
              en: y.name,
              es: yatta.es[id]?.name ?? y.name,
              fr: yatta.fr[id]?.name ?? y.name,
            },
          }
        : { id: a.avatarId, level: a.level, element: null, icon: null, rarity: 5, name: null };
    } else {
      base = {
        id: a.avatarId,
        level: a.level,
        element: ELEMENTS[c.Element] ?? null,
        icon: uiName(c.SideIconName).replace("_Side", ""),
        rarity: c.QualityType?.startsWith("QUALITY_ORANGE") ? 5 : 4,
        name: name(c.NameTextMapHash),
      };
    }
    // stats détaillées, si Sara a activé « afficher les détails » pour ce perso
    base.details = extractDetails(detailByAvatar.get(a.avatarId), base.element, name);
    return base;
  });

  // pas d'UID ni de région dans le JSON publié : l'UID ne doit pas être affiché
  return {
    updatedAt: new Date().toISOString(),
    player: {
      nickname: p.nickname,
      signature: p.signature ?? "",
      level: p.level,
      worldLevel: p.worldLevel,
      achievements: p.finishAchievementNum,
      towerFloor: p.towerFloorIndex,
      towerLevel: p.towerLevelIndex,
      towerStars: p.towerStarIndex ?? null,
      theaterAct: p.theaterActIndex ?? null,
      theaterStars: p.theaterStarIndex ?? null,
      fetterCount: p.fetterCount ?? null,
      profilePicture: uiName(pfps[String(p.profilePicture?.id)]?.IconPath),
    },
    characters,
  };
}

// true = Short, false = vidéo classique, null = impossible à déterminer
async function isShort(videoId) {
  try {
    const res = await fetch(`https://www.youtube.com/shorts/${videoId}`, {
      method: "HEAD", redirect: "manual",
      // le cookie SOCS évite la redirection RGPD vers consent.youtube.com (UE)
      headers: { ...UA, Cookie: "SOCS=CAI" },
      signal: timeout(),
    });
    if (res.status === 200) return true;
    if (res.status >= 300 && res.status < 400) return false; // redirigé vers /watch
    return null; // 429, 5xx… : on ne devine pas
  } catch {
    return null;
  }
}

async function fetchYouTube() {
  const res = await fetch(
    `https://www.youtube.com/feeds/videos.xml?channel_id=${YT_CHANNEL_ID}`,
    { headers: UA, signal: timeout() },
  );
  if (!res.ok) throw new Error(`YouTube RSS -> HTTP ${res.status}`);
  const xml = await res.text();

  const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => ({
    id: e.match(/<yt:videoId>([^<]+)<\/yt:videoId>/)?.[1],
    title: decodeEntities(e.match(/<title>([^<]*)<\/title>/)?.[1] ?? ""),
    published: e.match(/<published>([^<]+)<\/published>/)?.[1],
  })).filter((e) => e.id && e.published);

  // Si YouTube ne répond pas pour une vidéo, on ne la classe pas au hasard :
  // comme on fusionne avec le fichier précédent, une erreur de classement
  // resterait sinon figée. Elle sera reprise au prochain passage.
  const videos = [];
  const shorts = [];
  for (const entry of entries) {
    const short = await isShort(entry.id);
    if (short === null) console.warn(`Type inconnu pour ${entry.id}, ignorée ce tour-ci`);
    else (short ? shorts : videos).push(entry);
  }

  // Le flux RSS ne contient que les 15 derniers uploads : comme Sara poste
  // surtout des Shorts, les vidéos longues en sortent vite. On fusionne donc
  // avec le fichier précédent pour les garder.
  // Si le fichier local est illisible (ex. marqueurs de conflit git oubliés),
  // on repart de la dernière version commitée pour ne pas perdre l'historique.
  const previous = await readFile(join(dataDir, "youtube.json"), "utf8")
    .then(JSON.parse)
    .catch(async () => {
      try {
        const { execFileSync } = await import("node:child_process");
        return JSON.parse(execFileSync("git", ["show", "HEAD:public/data/youtube.json"], { cwd: root, encoding: "utf8" }));
      } catch {
        return {};
      }
    });
  const merge = (fresh, old = []) => {
    const seen = new Set(fresh.map((v) => v.id));
    return [...fresh, ...old.filter((v) => !seen.has(v.id))]
      .sort((a, b) => b.published.localeCompare(a.published));
  };

  return {
    updatedAt: new Date().toISOString(),
    channel: {
      id: YT_CHANNEL_ID,
      handle: YT_HANDLE,
      url: `https://www.youtube.com/@${YT_HANDLE}`,
    },
    videos: merge(videos, previous.videos).slice(0, 6),
    shorts: merge(shorts, previous.shorts).slice(0, 8),
    // liste à part pour la section Petit Planet : sans elle, ces vidéos
    // sortiraient des 6 dernières dès que Sara publie autre chose
    petitPlanet: merge(
      [
        ...videos.map((v) => ({ ...v, short: false })),
        ...shorts.map((v) => ({ ...v, short: true })),
      ].filter((v) => PETIT_PLANET.test(v.title)),
      [
        ...(previous.petitPlanet ?? []),
        ...(previous.videos ?? []).map((v) => ({ ...v, short: false })),
        ...(previous.shorts ?? []).map((v) => ({ ...v, short: true })),
      ].filter((v, i, all) => PETIT_PLANET.test(v.title) && all.findIndex((x) => x.id === v.id) === i),
    ).slice(0, 6),
  };
}

await mkdir(dataDir, { recursive: true });

const results = await Promise.allSettled([fetchGenshin(), fetchYouTube()]);
const [genshin, youtube] = results;

// En cas d'échec d'une source, on garde l'ancien fichier plutôt que de casser le site
if (genshin.status === "fulfilled") {
  await writeFile(join(dataDir, "genshin.json"), JSON.stringify(genshin.value, null, 2));
  console.log(`genshin.json : ${genshin.value.characters.length} personnages`);
} else {
  console.error("Echec Enka :", genshin.reason?.message ?? genshin.reason);
}
if (youtube.status === "fulfilled") {
  await writeFile(join(dataDir, "youtube.json"), JSON.stringify(youtube.value, null, 2));
  console.log(`youtube.json : ${youtube.value.videos.length} vidéos, ${youtube.value.shorts.length} shorts`);
} else {
  console.error("Echec YouTube :", youtube.reason?.message ?? youtube.reason);
}
if (results.every((r) => r.status === "rejected")) process.exit(1);
