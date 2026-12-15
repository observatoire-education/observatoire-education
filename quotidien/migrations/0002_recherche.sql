-- Index de recherche par mots : un mot (normalisé) par établissement, pour la recherche par préfixe.
-- Rempli par le script du référentiel (sqlReferentiel), qui le vide puis le reconstruit.
create table mots_recherche (
  mot text not null,
  uai text not null,
  primary key (mot, uai)
) without rowid;
