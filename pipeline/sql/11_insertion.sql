-- 11 : insertion des sortants (Inserjeunes, lycées professionnels et agricoles), une ligne par UAI, cumul de deux années
-- et public. Les taux sont lus en texte puis convertis par `nombre` : vide donne null (valeur secrète), jamais 0.
-- Aucune moyenne n'est calculée : Inserjeunes ne publie que des taux.

create or replace table insertion_brut as
select 'inserjeunes_pro' as source, * from src_inserjeunes_pro
union all by name
select 'inserjeunes_agri' as source, * from src_inserjeunes_agri;

create or replace table insertion_lignes as
with l as (
  select source, upper(trim(uai)) as uai, regexp_extract(annee, '[0-9]{4}-[0-9]{4}') as cumul,
    trim(dont_apprentis_eple) as libelle_public,
    case trim(dont_apprentis_eple)
      when 'ensemble' then 'ensemble'
      when 'dont élèves en voie pro sco' then 'scolaires'
      when 'dont élèves en voie pro sco agri' then 'scolaires'
      when 'dont apprentis' then 'apprentis'
    end as public,
    nombre(part_en_poursuite_d_etudes) as part_poursuite,
    nombre(part_en_emploi_6_mois_apres_la_sortie) as part_emploi_6,
    nombre(part_des_autres_situations) as part_autres,
    nombre(taux_poursuite_etudes) as poursuite,
    nombre(taux_emploi_6_mois) as emploi_6,
    nombre(taux_emploi_6_mois_attendu) as emploi_6_attendu,
    nombre(va_emploi_6_mois) as va_emploi_6,
    nombre(taux_emploi_12_mois) as emploi_12,
    nombre(taux_emploi_18_mois) as emploi_18,
    nombre(taux_emploi_24_mois) as emploi_24
  from insertion_brut
)
select source, uai, left(cumul, 4)::integer as millesime, cumul,
  case when public is null then error('public Inserjeunes inconnu : ' || libelle_public) else public end as public,
  part_poursuite, part_emploi_6, part_autres, poursuite, emploi_6, emploi_6_attendu, va_emploi_6, emploi_12, emploi_18, emploi_24
from l;
