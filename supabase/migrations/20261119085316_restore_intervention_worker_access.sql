GRANT SELECT, INSERT ON TABLE public.evo_interventions TO authenticated;
GRANT UPDATE (status, work_done, claimed_by, claimed_at, closed_by, closed_at) ON TABLE public.evo_interventions TO authenticated;
CREATE POLICY evo_interventions_authenticated_read ON public.evo_interventions FOR SELECT TO authenticated USING (true);
CREATE POLICY evo_interventions_admin_insert ON public.evo_interventions FOR INSERT TO authenticated WITH CHECK ((SELECT private.is_admin()));
CREATE POLICY evo_interventions_worker_update ON public.evo_interventions FOR UPDATE TO authenticated USING (true) WITH CHECK ((SELECT private.is_admin()) OR (claimed_by IS NULL OR claimed_by = (SELECT auth.uid())) AND (closed_by IS NULL OR closed_by = (SELECT auth.uid())));
GRANT SELECT, INSERT ON TABLE public.evo_intervention_events TO authenticated;
CREATE POLICY evo_intervention_events_authenticated_read ON public.evo_intervention_events FOR SELECT TO authenticated USING (true);
CREATE POLICY evo_intervention_events_actor_insert ON public.evo_intervention_events FOR INSERT TO authenticated WITH CHECK (actor_id = (SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.evo_interventions i WHERE i.id = ticket_id));
