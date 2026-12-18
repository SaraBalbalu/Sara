// Liens et réglages modifiables sans toucher au reste du code.
export const LINKS = {
  youtube: "https://www.youtube.com/@LadySara01",
  tiktok: "https://www.tiktok.com/@balbalusara",
  // pseudo Ko-fi, depuis l'URL https://ko-fi.com/<pseudo>
  // (mettre null pour masquer la section « Soutiens-moi »)
  kofi: "balbalu",
  // code de l'invitation Discord permanente (https://discord.gg/<code>)
  // (mettre null pour masquer la section Discord)
  discord: "9bs4E7KrEn",
};

export const discordUrl = () => (LINKS.discord ? `https://discord.gg/${LINKS.discord}` : null);

export const kofiUrl = () => (LINKS.kofi ? `https://ko-fi.com/${LINKS.kofi}` : null);
