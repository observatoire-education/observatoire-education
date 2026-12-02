-- 01 : tables canoniques à partir des vues src_* (une par source).
-- Idempotent (create or replace). Les valeurs sont relues en texte puis converties par les macros
-- (nombre, rentree, dep_canonique…) : un changement de type dans une source ne fausse rien.

-- Annuaire : une ligne par site.
create or replace table annuaire_n as
select
  upper(trim(identifiant_de_l_etablissement)) as uai,
  trim(nom_etablissement) as nom,
  trim(type_etablissement) as type_etablissement,
  upper(trim(libelle_nature)) as nature,
  secteur(statut_public_prive, type_contrat_prive) as secteur_brut,
  trim(type_contrat_prive) as contrat_brut,
  trim(adresse_1) as adresse,
  adresse_normalisee(adresse_1) as adresse_n,
  try_cast(left(trim(date_ouverture::varchar), 10) as date) as date_ouverture,
  trim(code_postal::varchar) as code_postal,
  trim(code_commune::varchar) as code_commune,
  trim(nom_commune) as commune,
  -- Saint-Barthélemy (977) et Saint-Martin (978) : rattachées à la Guadeloupe, comme dans les données de la DEPP
  case when dep_canonique(code_departement) in ('977', '978') then '971' else dep_canonique(code_departement) end as dep,
  case when dep_canonique(code_departement) in ('977', '978') then 'Guadeloupe' else libelle_territoire(libelle_departement) end as dep_libelle,
  trim(code_academie::varchar) as aca,
  libelle_territoire(libelle_academie) as aca_libelle,
  nombre(latitude) as lat,
  nombre(longitude) as lon,
  case when trim(appartenance_education_prioritaire) in ('REP+', 'REP')
       then trim(appartenance_education_prioritaire) end as ep,
  vrai(segpa) as segpa,
  vrai(ulis) as ulis,
  vrai(hebergement) as internat,
  famille_ecole(ecole_maternelle, ecole_elementaire) as famille_ecole,
  -- UAI de la tête du PIAL (collège, lycée, école ou circonscription) et nom de la circonscription
  nullif(upper(trim(pial)), '') as pial,
  nullif(trim(nom_circonscription), '') as circonscription,
  -- Regroupement pédagogique intercommunal : dispersé (classes réparties entre les écoles des communes) ou concentré
  case when vrai(rpi_disperse) then 'disperse' when vrai(rpi_concentre) then 'concentre' end as rpi,
  trim(etat) as etat
from src_annuaire
where identifiant_de_l_etablissement is not null;

-- Sites d'une même UAI : le principal n'est pas une annexe, puis n'est pas un site d'enseignement
-- supérieur, puis a le nom le plus court, puis vient le premier dans l'ordre du nom et de l'adresse
-- (règle publiée sur /methode/).
create or replace table annuaire_rang as
select *,
  row_number() over (
    partition by uai
    order by nom ilike 'annexe%',
             regexp_matches(lower(nom), '\bsup\b|sup[eé]rieur|\bpr[eé]pas?\b|\bsts\b'),
             length(nom), nom, adresse
  )::integer as rang,
  count(*) over (partition by uai)::integer as nb_sites
from annuaire_n;

create or replace table sites as
select uai, rang, nom, adresse, code_postal, commune, rang = 1 as principal
from annuaire_rang
where nb_sites > 1
order by uai, rang;

-- Type de lycée de la rentrée la plus récente de l'IPS : il l'emporte sur la nature de l'annuaire.
create or replace table type_lycee as
select upper(trim(uai)) as uai, arg_max(upper(trim(type_de_lycee)), rentree(rentree_scolaire)) as type_lycee
from src_ips_lycees
group by 1;

-- Un motif d'exclusion par UAI (le premier qui s'applique), ou null si l'UAI est dans le périmètre.
create or replace table classement as
select *,
  case
    -- l'UAI sert à nommer des fichiers et des URL : format strict, 7 chiffres et une lettre
    when not regexp_matches(uai, '^[0-9]{7}[A-Z]$') then 'uai_invalide'
    when etat is distinct from 'OUVERT' then 'ferme'
    when dep like '98%' then 'hors_perimetre_geographique'
    when type_etablissement not in ('Collège', 'Lycée', 'EREA', 'Ecole') then 'type_hors_perimetre'
    when type_etablissement = 'Ecole' and nature_ecole_hors_perimetre(nature) then 'nature_ecole_hors_perimetre'
    when secteur_brut = 'prive_hors_contrat' then 'prive_hors_contrat'
    when secteur_brut is null then 'secteur_inconnu'
    when famille is null then 'famille_inconnue'
  end as motif
from (
  -- écoles : famille d'après les indicateurs maternelle et élémentaire de l'annuaire, pas d'après la nature
  select a.*,
    case when a.type_etablissement = 'Ecole' then a.famille_ecole
         else famille(a.nature, case when a.type_etablissement = 'Lycée' then t.type_lycee end) end as famille
  from annuaire_rang a
  left join type_lycee t using (uai)
  where a.rang = 1
);

-- RefEA (enseignement agricole) : une ligne par UAI Éducation nationale. Coordonnées lues dans le texte « POINT (lon lat) »,
-- sans extension spatiale ; code postal : les cinq premiers chiffres de la ligne « code postal et commune ».
create or replace table refea_n as
select * from (
  select
    upper(trim(uai_code_educnationale)) as uai,
    nullif(trim(uai_libelle_communication), '') as libelle_communication,
    nullif(trim(uai_libelle_administratif), '') as libelle_administratif,
    upper(trim(uai_nature)) as nature,
    nullif(trim(uaiprive_orgaffiliation), '') as reseau,
    nullif(trim(uai_fin_validite::varchar), '') as fin_validite,
    trim(uai_eleve) = 'Oui' as eleves,
    trim(uai_apprenti) = 'Oui' as apprentis,
    trim(uai_adulte) = 'Oui' as adultes,
    trim(uai_code_commune::varchar) as code_commune,
    nullif(trim(uai_commune), '') as commune,
    dep_canonique(uai_code_departement) as dep,
    nullif(trim(adressegeographique_ligne4), '') as adresse,
    nullif(regexp_extract(trim(adressegeographique_ligne6), '^([0-9]{5})', 1), '') as code_postal,
    coalesce(trim(internat) = 'Oui', false) as internat,
    try_cast(regexp_extract(coordonnees_geo_::varchar, 'POINT \(([-0-9.]+) ([-0-9.]+)\)', 1) as double) as lon,
    try_cast(regexp_extract(coordonnees_geo_::varchar, 'POINT \(([-0-9.]+) ([-0-9.]+)\)', 2) as double) as lat
  from src_refea
  where uai_code_educnationale is not null
)
qualify row_number() over (partition by uai order by fin_validite nulls first, libelle_communication) = 1;

-- Département d'après les trois premiers caractères de l'UAI : « 0NN » → « NN », « 620 » → « 2A », « 720 » → « 2B »,
-- 971 à 976 tels quels ; Saint-Barthélemy (977) et Saint-Martin (978) rattachées à la Guadeloupe, comme pour l'Annuaire.
create or replace macro dep_de_uai(u) as (
  case
    when left(upper(trim(u)), 3) = '620' then '2A'
    when left(upper(trim(u)), 3) = '720' then '2B'
    when left(upper(trim(u)), 3) in ('977', '978') then '971'
    when starts_with(upper(trim(u)), '0') then substr(upper(trim(u)), 2, 2)
    else left(upper(trim(u)), 3)
  end);

-- Académie et libellés de chaque département : ceux des établissements de l'Annuaire du même département
-- (maisons familiales rurales et centres de formation d'apprentis, que leur source ne situe pas dans une académie).
create or replace table departements_annuaire as
select dep, arg_min(aca, uai) as aca, arg_min(aca_libelle, uai) as aca_libelle, arg_min(dep_libelle, uai) as dep_libelle
from classement where motif is null group by dep;

-- Maisons familiales rurales et IREO : UAI absente de l'Annuaire, ouverte, hors 98x. Elles relèvent de l'Agriculture
-- (privé sous contrat agricole) ; les champs propres à l'Éducation nationale (EP, SEGPA, ULIS, PIAL…) sont vides.
create or replace table mfr_n as
with
  -- nom : libellé Inserjeunes agricole du cumul le plus récent de l'UAI (lu ici : 11_insertion vient après)
  noms_inserjeunes as (
    select upper(trim(uai)) as uai, arg_max(nullif(trim(libelle), ''), regexp_extract(annee, '[0-9]{4}-[0-9]{4}')) as nom
    from src_inserjeunes_agri
    where uai is not null and nullif(trim(libelle), '') is not null
    group by 1
  ),
  communes_cog as (
    select trim(com::varchar) as code_commune, min(trim(libelle)) as commune
    from src_cog_communes where trim(typecom) = 'COM' group by 1
  ),
  r as (
    select *,
      -- Saint-Barthélemy (977) et Saint-Martin (978) : rattachées à la Guadeloupe, comme pour l'Annuaire
      case when dep in ('977', '978') then '971' else dep end as dep_site
    from refea_n
    where nature in ('MFREO', 'IREO')
      and fin_validite is null
      and dep not like '98%'
      and regexp_matches(uai, '^[0-9]{7}[A-Z]$')
      and uai not in (select uai from annuaire_n)
  )
select
  r.uai, coalesce(n.nom, r.libelle_communication, r.libelle_administratif) as nom,
  'mfr' as famille, 'prive_sous_contrat' as secteur, 'SOUS CONTRAT ETABLISSEMENT AGRICOLE' as contrat,
  r.adresse, adresse_normalisee(r.adresse) as adresse_n, null::date as date_ouverture, r.code_postal, r.code_commune,
  coalesce(c.commune, r.commune) as commune, r.dep_site as dep, d.dep_libelle, d.aca, d.aca_libelle,
  r.lat, r.lon, null::varchar as ep, false as segpa, false as ulis, r.internat,
  null::varchar as pial, null::varchar as circonscription, null::varchar as rpi,
  r.reseau, r.eleves, r.apprentis, r.adultes
from r
left join noms_inserjeunes n using (uai)
left join communes_cog c on c.code_commune = r.code_commune
left join departements_annuaire d on d.dep = r.dep_site;

-- Centres de formation d'apprentis : UAI du dernier cumul d'Inserjeunes CFA (format strict, hors 98x) sans fiche de
-- l'Annuaire ni de maison familiale rurale. Identité de RefEA si l'UAI y figure (ouverte, hors MFREO / IREO), sinon
-- Inserjeunes seul : nom, département et académie déduits de l'UAI ; commune, adresse, coordonnées, secteur, contrat et
-- tutelle absents (null), rien n'est deviné. Les champs propres à l'Éducation nationale sont vides, comme pour les MFR.
create or replace table cfa_n as
with
  cumuls as (
    select upper(trim(uai)) as uai, nullif(trim(libelle), '') as libelle, regexp_extract(annee, '[0-9]{4}-[0-9]{4}') as cumul
    from src_inserjeunes_cfa
    where uai is not null
  ),
  i as (
    select uai, min(libelle) as libelle
    from cumuls
    where cumul = (select max(cumul) from cumuls)
    group by uai
  ),
  communes_cog as (
    select trim(com::varchar) as code_commune, min(trim(libelle)) as commune
    from src_cog_communes where trim(typecom) = 'COM' group by 1
  ),
  r as (
    select *, case when dep in ('977', '978') then '971' else dep end as dep_site
    from refea_n
    where coalesce(nature, '') not in ('MFREO', 'IREO') and fin_validite is null
  ),
  c as (
    select i.uai, i.libelle, r.uai is not null as refea, r.libelle_communication, r.libelle_administratif, r.adresse,
      r.code_postal, r.code_commune, r.commune, r.lat, r.lon, r.internat, coalesce(r.dep_site, dep_de_uai(i.uai)) as dep
    from i left join r using (uai)
    where regexp_matches(i.uai, '^[0-9]{7}[A-Z]$')
      and i.uai not in (select uai from annuaire_n)
      and i.uai not in (select uai from mfr_n)
      -- sans nom, la fiche n'a pas d'identité : pas de fiche (l'UAI reste comptée dans insertion_ignores)
      and coalesce(i.libelle, r.libelle_communication, r.libelle_administratif) is not null
  )
select
  c.uai, coalesce(c.libelle, c.libelle_communication, c.libelle_administratif) as nom,
  'cfa' as famille, null::varchar as secteur, null::varchar as contrat,
  case when c.refea then 'agriculture' end as tutelle,
  c.adresse, adresse_normalisee(c.adresse) as adresse_n, null::date as date_ouverture, c.code_postal, c.code_commune,
  coalesce(cc.commune, c.commune) as commune, c.dep, d.dep_libelle, d.aca, d.aca_libelle,
  c.lat, c.lon, null::varchar as ep, false as segpa, false as ulis, coalesce(c.internat, false) as internat,
  null::varchar as pial, null::varchar as circonscription, null::varchar as rpi
from c
left join communes_cog cc on cc.code_commune = c.code_commune
left join departements_annuaire d on d.dep = c.dep
where c.dep not like '98%'
  and d.dep is not null; -- département inconnu de l'Annuaire : ni libellé ni académie, pas de fiche

-- Tutelle : Agriculture pour un lycée agricole (nature de l'Annuaire), un établissement privé sous contrat agricole
-- et une maison familiale rurale ; Éducation nationale sinon. Centre de formation d'apprentis : Agriculture s'il figure dans
-- RefEA, sinon absente (null).
create or replace table etablissements as
select
  uai, nom, famille, secteur_brut as secteur,
  case when secteur_brut = 'prive_sous_contrat' then contrat_brut end as contrat,
  case when nature = 'LYCEE ENS GENERAL TECHNO PROF AGRICOLE' or contrat_brut = 'SOUS CONTRAT ETABLISSEMENT AGRICOLE'
       then 'agriculture' else 'education' end as tutelle,
  adresse, adresse_n, date_ouverture, code_postal, code_commune, commune, dep, dep_libelle, aca, aca_libelle,
  lat, lon, ep, segpa, ulis, internat, pial, circonscription, rpi
from classement
where motif is null
union all
select
  uai, nom, famille, secteur, contrat, 'agriculture' as tutelle,
  adresse, adresse_n, date_ouverture, code_postal, code_commune, commune, dep, dep_libelle, aca, aca_libelle,
  lat, lon, ep, segpa, ulis, internat, pial, circonscription, rpi
from mfr_n
union all
select
  uai, nom, famille, secteur, contrat, tutelle,
  adresse, adresse_n, date_ouverture, code_postal, code_commune, commune, dep, dep_libelle, aca, aca_libelle,
  lat, lon, ep, segpa, ulis, internat, pial, circonscription, rpi
from cfa_n
order by uai;

-- Réseau d'affiliation et publics accueillis des maisons familiales rurales (fiche).
create or replace table mfr_details as
select uai, reseau, eleves, apprentis, adultes from mfr_n order by uai;

create or replace table exclus as
select uai, motif from classement where motif is not null order by uai;
