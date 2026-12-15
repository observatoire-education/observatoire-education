-- Rattachements d'un compte à ses établissements (5 actifs au plus, 2 marqués « personnel » au plus).
-- Un rattachement retiré reste en base : `retire_le` renseigné, `retrait_compte` = 1 si le retrait compte
-- dans la limite d'un retrait par 365 jours (0 pour une erreur de saisie retirée dans les 24 heures).
create table rattachements (
  compte text not null references comptes (id),
  uai text not null references etablissements (uai),
  personnel integer not null,
  ajoute_le text not null,
  retire_le text,
  retrait_compte integer not null default 0
);
-- Un seul rattachement actif par établissement ; sert aussi d'index par compte.
create unique index rattachements_actifs on rattachements (compte, uai) where retire_le is null;
create index rattachements_retraits on rattachements (compte, retrait_compte, retire_le);
