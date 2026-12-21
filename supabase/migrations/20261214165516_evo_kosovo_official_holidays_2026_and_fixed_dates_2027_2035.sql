INSERT INTO public.evo_annual_leave_holidays (holiday_date,title,is_variable)
VALUES
 ('2026-01-07','Krishtlindjet Ortodokse',false),
 ('2026-03-20','Bajrami i Madh – dita e parë',true),
 ('2026-04-06','Pashkët Katolike – e hëna',true),
 ('2026-04-09','Dita e Kushtetutës',false),
 ('2026-04-13','Pashkët Ortodokse – e hëna',true),
 ('2026-05-01','Dita Ndërkombëtare e Punës',false),
 ('2026-05-11','Dita e Evropës – dita e pushimit zëvendësuese',false),
 ('2026-05-27','Bajrami i Vogël – dita e parë',true)
ON CONFLICT (holiday_date) DO UPDATE
SET title=EXCLUDED.title,is_variable=EXCLUDED.is_variable;

INSERT INTO public.evo_annual_leave_holidays (holiday_date,title,is_variable)
SELECT make_date(y,m,d),title,false
FROM generate_series(2027,2035) AS years(y)
CROSS JOIN (VALUES
 (1,1,'Viti i Ri'),
 (1,2,'Viti i Ri'),
 (1,7,'Krishtlindjet Ortodokse'),
 (2,17,'Dita e Pavarësisë'),
 (4,9,'Dita e Kushtetutës'),
 (5,1,'Dita Ndërkombëtare e Punës'),
 (5,9,'Dita e Evropës'),
 (12,25,'Krishtlindjet Katolike')
) AS fixed(m,d,title)
ON CONFLICT (holiday_date) DO NOTHING;