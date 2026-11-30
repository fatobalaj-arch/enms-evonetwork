INSERT INTO public.evo_teams(name,description,is_active) VALUES
 ('Ekipi 1','Shtrirje e kabllos ajrore dhe punime të rrjetit',true),
 ('Ekipi 2','Instalime te klientët dhe punë shtëpiake',true),
 ('Ekipi 3','FDB, xhunte dhe spajsim i fibrës optike',true)
ON CONFLICT(name) DO NOTHING;
