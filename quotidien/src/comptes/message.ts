// Message qui porte le lien de connexion (texte et HTML).

const echapper = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export function messageConnexion(lien: string): { sujet: string; texte: string; html: string } {
  const sujet = "Votre lien de connexion à Quotidien";
  const texte = [
    "Bonjour,",
    "",
    "Pour vous connecter à Quotidien, ouvrez ce lien :",
    lien,
    "",
    "Il est valable 15 minutes et ne sert qu'une fois.",
    "",
    "Si vous n'avez rien demandé, ignorez ce message.",
  ].join("\n");
  const l = echapper(lien);
  const html = [
    "<p>Bonjour,</p>",
    `<p>Pour vous connecter à Quotidien, ouvrez ce lien :<br><a href="${l}">${l}</a></p>`,
    "<p>Il est valable 15 minutes et ne sert qu'une fois.</p>",
    "<p>Si vous n'avez rien demandé, ignorez ce message.</p>",
  ].join("\n");
  return { sujet, texte, html };
}
