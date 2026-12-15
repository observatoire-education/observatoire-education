create table etablissements (
  uai text primary key, nom text not null, nom_recherche text not null, commune text not null, code_commune text,
  dep text not null, academie text not null, degre text not null check (degre in ('premier','second')),
  famille text not null, secteur text not null, internat integer not null, nb_classes integer, territoire text not null, actif integer not null default 1, vu_le text
);
create index etablissements_recherche on etablissements (nom_recherche);
create table vacances (academie text not null, debut text not null, fin_exclue text not null, libelle text not null);
create index vacances_academie on vacances (academie);
create table constats (
  id text primary key, uai text not null references etablissements (uai), type text not null,
  degre text not null, classe text, matiere text, motif text, cree_le text not null
);
create index constats_uai on constats (uai);
create table declarations (
  constat_id text not null references constats (id), compte text not null, personnel integer not null,
  cases text not null, quantite real, cree_le text not null, modifie_le text not null,
  primary key (constat_id, compte)
);
