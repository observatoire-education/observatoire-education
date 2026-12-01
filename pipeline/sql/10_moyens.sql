-- 10 : indicateurs d'encadrement H/E et E/S de la DEPP (moyens_public, moyens_prive), une ligne par UAI, niveau de
-- formation et rentrée. Les valeurs sont lues en texte puis converties par `nombre` : vide donne null, jamais 0 ;
-- « ns » donne null avec le statut « non_significatif ». Les lignes « Total Département … » (libellé du total dans toutes
-- les colonnes) servent au seul contrôle ; les lignes « Total Académie … » sont ignorées.

create or replace table moyens_brut as
select 'moyens_public' as source, 'public' as secteur, * from src_moyens_public
union all by name
select 'moyens_prive' as source, 'prive_sous_contrat' as secteur, * from src_moyens_prive;

create or replace table moyens_lignes as
with l as (
  select source, secteur, year(try_cast(annee as date))::integer as rentree, upper(trim(uai)) as uai,
    trim(libelle_departement) as dep_libelle, trim(niveau) as libelle_niveau,
    case trim(niveau)
      when 'Collège' then 'college'
      when 'Segpa' then 'segpa'
      when 'Lycée général et technologique' then 'lgt'
      when 'Lycée professionnel' then 'lp'
      when 'Prépa seconde' then 'prepa_seconde'
      when 'STS' then 'sts'
      when 'CPGE' then 'cpge'
      when 'Établissement régional d''enseignement adapté' then 'erea'
    end as niveau,
    nombre(numerateur_h_e_nb_heures_enseignement_hebdo_devant_eleves) as heures,
    nombre(denominateur_h_e_somme_eleves_en_division) as eleves,
    nombre(h_e) as h_e,
    nombre(numerateur_e_s_nb_eleves_structure_pondere_nb_heures_enseignement_structure) as eleves_ponderes,
    nombre(denominateur_e_s_nb_heures_enseignement_hebdo_devant_eleves) as heures_structures,
    nombre(e_s) as e_s,
    lower(trim(h_e)) = 'ns' as ns_h_e,
    lower(trim(e_s)) = 'ns' as ns_e_s
  from moyens_brut
  where not starts_with(trim(niveau), 'Total')
)
select source, secteur, rentree, uai, dep_libelle,
  case when niveau is null then error('niveau de formation inconnu : ' || libelle_niveau) else niveau end as niveau,
  case when ns_h_e then null else heures end as heures,
  case when ns_h_e then null else eleves end as eleves,
  h_e,
  case when ns_e_s then null else eleves_ponderes end as eleves_ponderes,
  case when ns_e_s then null else heures_structures end as heures_structures,
  e_s,
  case when ns_h_e then 'non_significatif' when h_e is null then 'non_publie' else 'ok' end as statut_h_e,
  case when ns_e_s then 'non_significatif' when e_s is null then 'non_publie' else 'ok' end as statut_e_s
from l;

-- Lignes des établissements qui ont une fiche.
create or replace table moyens as
select * from moyens_lignes where uai in (select uai from fiches_etab);

-- Totaux départementaux publiés par la DEPP, tous niveaux confondus (contrôle).
create or replace table moyens_totaux_depp as
select secteur, year(try_cast(annee as date))::integer as rentree,
  trim(replace(trim(niveau), 'Total Département', '')) as dep_libelle, nombre(h_e) as h_e, nombre(e_s) as e_s
from moyens_brut
where starts_with(trim(niveau), 'Total Département');

-- Sommes par niveau de formation, secteur, territoire et rentrée (moyennes Σ / Σ). H/E : lignes « ok » d'élèves > 0 ;
-- E/S : lignes « ok » d'heures de structure > 0. Territoire : département, académie (codes de fiches_etab) ou France.
create or replace table sommes_moyens as
with m as (
  select m.*, f.dep, f.aca,
    statut_h_e = 'ok' and eleves > 0 and heures is not null as pour_h_e,
    statut_e_s = 'ok' and heures_structures > 0 and eleves_ponderes is not null as pour_e_s
  from moyens m join fiches_etab f using (uai)
),
t as (
  select *, 'departement' as niveau_territoire, dep as territoire from m
  union all select *, 'academie', aca from m
  union all select *, 'france', 'FR' from m
)
select niveau as niveau_formation, secteur, niveau_territoire as niveau, territoire, rentree,
  sum(heures) filter (where pour_h_e) as heures,
  sum(eleves) filter (where pour_h_e) as eleves,
  sum(eleves_ponderes) filter (where pour_e_s) as eleves_ponderes,
  sum(heures_structures) filter (where pour_e_s) as heures_structures,
  count(*) filter (where pour_h_e)::integer as n_h_e,
  count(*) filter (where pour_e_s)::integer as n_e_s
from t
group by all;

-- Contrôle : Σ / Σ recalculés sur toutes les lignes d'établissement (UAI sans fiche comprises, périmètre de la DEPP),
-- tous niveaux, par secteur, rentrée et département, à comparer aux totaux publiés.
create or replace table moyens_totaux_calcules as
select secteur, rentree, dep_libelle,
  sum(heures) filter (where statut_h_e = 'ok' and eleves > 0) / nullif(sum(eleves) filter (where statut_h_e = 'ok' and eleves > 0), 0) as h_e,
  sum(eleves_ponderes) filter (where statut_e_s = 'ok' and heures_structures > 0)
    / nullif(sum(heures_structures) filter (where statut_e_s = 'ok' and heures_structures > 0), 0) as e_s
from moyens_lignes
group by all;
