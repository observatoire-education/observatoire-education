-- Comptes, liens de connexion et sessions. Aucune adresse en clair : `adresse` est chiffrée (AES-GCM).
-- `empreinte` : HMAC de formeConnexion (identité de connexion) ; `empreinte_canonique` : HMAC de formeCanonique (anti-doublon, quotas).
create table comptes (
  id text primary key,
  empreinte text not null unique,
  empreinte_canonique text not null unique,
  adresse text not null,
  academie text,
  profil text check (profil in ('parent','eleve','personnel')),
  relances integer not null default 1,
  lettre integer not null default 0,
  cree_le text not null,
  vu_le text not null
);
create table liens_connexion (
  jeton_hache text primary key,
  empreinte text not null,
  empreinte_canonique text not null,
  adresse text not null,
  retour text,
  cree_le text not null,
  expire_le text not null,
  utilise_le text
);
-- Les quotas de demandes se comptent par empreinte canonique.
create index liens_connexion_quota on liens_connexion (empreinte_canonique, cree_le);
create index liens_connexion_expiration on liens_connexion (expire_le);
create table sessions (
  jeton_hache text primary key,
  compte text not null references comptes (id),
  cree_le text not null,
  expire_le text not null
);
