-- Keep installation claims bound to the caller's JWT while allowing the
-- narrowly-scoped RPC to update the protected installation row atomically.
alter function public.evo_claim_installation(uuid, uuid) security definer;
alter function public.evo_claim_installation(uuid, uuid) set search_path = '';
