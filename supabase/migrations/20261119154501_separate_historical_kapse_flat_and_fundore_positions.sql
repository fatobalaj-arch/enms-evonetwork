
update public.evo_gpon_report_items
set position_name='KAPSE FLAT', category='Kapse'
where id in (
 '3fc2c110-e9eb-4178-9bb6-338d52d1cc67',
 'c9ee637e-3edc-4beb-82d9-ece8c71b3a2c',
 '2bdcb52e-579e-4bd6-a707-67288c621710',
 '0f057626-12e3-4832-a4f8-37d2557d52e7',
 '5c0f6dd8-6090-4cad-9c67-9c9312c566ff',
 '62c7f97a-981b-4d05-8def-16129d6d874d',
 '03d2827b-6163-4fef-b571-9382801659ec',
 '31578a0f-7ac6-4fc3-a72a-a9338338fad4',
 '2128875f-19a2-4a8f-ae2a-499ff1cfda70'
) and note ilike '%Kapse FLAT%'
;
update public.evo_gpon_report_items
set position_name='FUNDORE', category='Fundore'
where id in (
 '479dc180-2cba-45f4-8d54-bec4cda442b9',
 '86dac568-d39f-4204-8bcf-47970334de00'
) and note ilike '%fundore%';

