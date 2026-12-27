-- 006: faster reads. Idempotent. Apply after 005.
--
-- Changes speed only. Who can see what stays exactly the same.

-- 1. Read rules asked "who is this user?" again for every row. Wrapped in a
--    SELECT, Postgres asks once per query. Each rule is rewritten in place from
--    its own current text, so nothing else about it can change.
DO $$
DECLARE
  rule record;
  faster text;
BEGIN
  FOR rule IN
    SELECT tablename, policyname, qual FROM pg_policies
    WHERE schemaname = 'public' AND cmd = 'SELECT'
      AND qual ~ '(auth\.uid|private\.get_user_role|private\.get_user_org_id)\(\)'
      AND qual !~* 'select (auth\.uid|private\.get_user_role|private\.get_user_org_id)\(\)'  -- already done
  LOOP
    faster := regexp_replace(rule.qual,
      '(auth\.uid|private\.get_user_role|private\.get_user_org_id)\(\)', '(SELECT \1())', 'g');
    EXECUTE format('ALTER POLICY %I ON public.%I USING (%s)', rule.policyname, rule.tablename, faster);
  END LOOP;
END $$;

-- 2. Links between tables had no index, so following one, or deleting the row
--    it points to, read the whole table.
CREATE INDEX IF NOT EXISTS idx_accidents_vehicle         ON public.accidents(vehicle_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor          ON public.audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_org            ON public.audit_logs(org_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_performed_by   ON public.audit_logs(performed_by);
CREATE INDEX IF NOT EXISTS idx_claims_accident           ON public.claims(accident_id);
CREATE INDEX IF NOT EXISTS idx_claims_created_by         ON public.claims(created_by);
CREATE INDEX IF NOT EXISTS idx_consents_requesting_org   ON public.consents(requesting_org_id);
CREATE INDEX IF NOT EXISTS idx_documents_uploaded_by     ON public.documents(uploaded_by);
CREATE INDEX IF NOT EXISTS idx_documents_uploader        ON public.documents(uploaded_by_profile_id);
CREATE INDEX IF NOT EXISTS idx_ledger_org                ON public.ledger_references(org_id);
CREATE INDEX IF NOT EXISTS idx_ml_predictions_claim      ON public.ml_predictions(claim_id);
CREATE INDEX IF NOT EXISTS idx_ownership_owner           ON public.ownership_history(owner_profile_id);
CREATE INDEX IF NOT EXISTS idx_ownership_vehicle         ON public.ownership_history(vehicle_id);
CREATE INDEX IF NOT EXISTS idx_policies_organization     ON public.policies(organization_id);
CREATE INDEX IF NOT EXISTS idx_policy_addons_policy      ON public.policy_addons(policy_id);
CREATE INDEX IF NOT EXISTS idx_profiles_organization     ON public.profiles(organization_id);
CREATE INDEX IF NOT EXISTS idx_repair_items_repair       ON public.repair_items(repair_id);
CREATE INDEX IF NOT EXISTS idx_repairs_claim             ON public.repairs(claim_id);
CREATE INDEX IF NOT EXISTS idx_repairs_garage            ON public.repairs(garage_org_id);
CREATE INDEX IF NOT EXISTS idx_service_events_garage     ON public.service_events(garage_org_id);
CREATE INDEX IF NOT EXISTS idx_service_events_vehicle    ON public.service_events(vehicle_id);
