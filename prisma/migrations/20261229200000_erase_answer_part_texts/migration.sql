-- The texts of an answer's parts can be erased on a controller's written instruction (FR-REV-08), as its reason can. Expand only
-- (NFR-REL-07): both functions keep their signature, owner and grants (CREATE OR REPLACE), and what they did before they still do.
--
-- Both bodies are those in force, with one pair added: record_refuse_change of 20261030000100, erase_text_field of 20261105210000.
-- The texts of one answer are one stored value, so they go together, with the salt of their fingerprint. The codes are not free
-- text and are never erased: the operator role has no grant on them.
SET lock_timeout = '5s';

CREATE OR REPLACE FUNCTION record_refuse_change() RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  pairs text[];
  has_digest boolean;
  o jsonb;
  n jsonb;
  k text;
  p text[];
  ot jsonb;
  nt jsonb;
  oe jsonb;
  ne jsonb;
  i int;
  ok boolean;
BEGIN
  IF current_user = 'makrai_operator_fn' AND TG_LEVEL = 'ROW' AND TG_OP IN ('UPDATE', 'DELETE') THEN
    IF TG_OP = 'DELETE' AND TG_TABLE_NAME = 'evidence_blobs' THEN
      RETURN OLD;
    END IF;

    -- The eleven retry-keyed tables (lib/data/idempotency.ts, IdempotentTable).
    has_digest := TG_TABLE_NAME IN ('decision_versions', 'evidence', 'findings', 'finding_events',
      'mitigation_versions', 'accepted_risks', 'stage_reviews', 'seals', 'issued_documents', 'document_events',
      'request_receipts');

    -- Each erasable column with the salt that is nulled with it ({col, col} when the
    -- column has no salt).
    pairs := CASE TG_TABLE_NAME
      WHEN 'decision_versions'   THEN ARRAY[['reason', 'reasonSalt'], ['partTexts', 'partTextsSalt']]
      WHEN 'evidence'            THEN ARRAY[['filename', 'filenameSalt'], ['url', 'urlSalt'], ['label', 'labelSalt']]
      WHEN 'findings'            THEN ARRAY[['title', 'titleSalt'], ['description', 'descriptionSalt']]
      WHEN 'finding_events'      THEN ARRAY[['reason', 'reasonSalt']]
      WHEN 'mitigation_versions' THEN ARRAY[['what', 'whatSalt'], ['changeNote', 'changeNoteSalt'],
                                            ['closureNote', 'closureNoteSalt'], ['cancelReason', 'cancelReasonSalt']]
      WHEN 'accepted_risks'      THEN ARRAY[['reason', 'reasonSalt'], ['lookAgainNote', 'lookAgainNoteSalt']]
      WHEN 'stage_reviews'       THEN ARRAY[['preparedFor', 'preparedForSalt']]
      WHEN 'issued_documents'    THEN ARRAY[['pdf', 'pdf'], ['plainText', 'plainText']]
      WHEN 'consent_records'     THEN ARRAY[['ipAddress', 'ipAddress']]
    END;

    IF TG_OP = 'UPDATE' AND (pairs IS NOT NULL OR has_digest) THEN
      o := to_jsonb(OLD);
      n := to_jsonb(NEW);
      ok := true;

      -- Every changed column must be an erasable one, changed to null; typedFields may
      -- change only element by element, as below; "requestDigest" only to 'erased'.
      FOR k IN SELECT jsonb_object_keys(o) LOOP
        CONTINUE WHEN (o -> k) IS NOT DISTINCT FROM (n -> k);
        IF k = 'requestDigest' AND has_digest THEN
          IF jsonb_typeof(n -> k) IS DISTINCT FROM 'string' OR (n ->> k) <> 'erased' THEN
            ok := false;
          END IF;
        ELSIF k = 'typedFields' AND TG_TABLE_NAME = 'issued_documents' THEN
          ot := o -> k;
          nt := n -> k;
          IF jsonb_typeof(ot) <> 'array' OR jsonb_typeof(nt) <> 'array'
             OR jsonb_array_length(ot) <> jsonb_array_length(nt) THEN
            ok := false;
          ELSE
            FOR i IN 0 .. jsonb_array_length(ot) - 1 LOOP
              oe := ot -> i;
              ne := nt -> i;
              CONTINUE WHEN oe IS NOT DISTINCT FROM ne;
              -- Only "value" and "salt" may change, both to null, and both keys stay.
              IF jsonb_typeof(oe) <> 'object' OR jsonb_typeof(ne) <> 'object'
                 OR (oe - 'value' - 'salt') IS DISTINCT FROM (ne - 'value' - 'salt')
                 OR NOT (ne ? 'value' AND ne ? 'salt')
                 OR jsonb_typeof(ne -> 'value') <> 'null' OR jsonb_typeof(ne -> 'salt') <> 'null' THEN
                ok := false;
              END IF;
            END LOOP;
          END IF;
        ELSIF NOT EXISTS (SELECT 1 FROM unnest(pairs) AS c WHERE c = k)
              OR jsonb_typeof(n -> k) <> 'null' THEN
          ok := false;
        END IF;
        EXIT WHEN NOT ok;
      END LOOP;

      -- A text and its salt are erased together (SRS line 1306).
      IF ok AND pairs IS NOT NULL THEN
        FOREACH p SLICE 1 IN ARRAY pairs LOOP
          IF ((o -> p[1]) IS DISTINCT FROM (n -> p[1]) OR (o -> p[2]) IS DISTINCT FROM (n -> p[2]))
             AND (jsonb_typeof(n -> p[1]) <> 'null' OR jsonb_typeof(n -> p[2]) <> 'null') THEN
            ok := false;
          END IF;
        END LOOP;
      END IF;

      IF ok THEN RETURN NEW; END IF;
    END IF;
  END IF;

  RAISE EXCEPTION '% is append-only: % refused', TG_TABLE_NAME, TG_OP;
END
$$;

CREATE OR REPLACE FUNCTION erase_text_field(org_id text, target_table text, target_id text, field text,
                                 erasure_code text, instruction_reference text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  text_col  text;
  salt_col  text;
  n         bigint;
  v_text    text;
  v_salt    bytea;
  v_digest  text;
  t         text;
  prior_org text := current_setting('app.current_org_id', true);
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('makrai.erasure:' || org_id::text, 0));
  IF org_id IS NULL OR btrim(org_id) = '' THEN
    RAISE EXCEPTION 'erase_text_field: an organisation id is required';
  END IF;
  IF erasure_code IS NULL OR btrim(erasure_code) = '' OR instruction_reference IS NULL OR btrim(instruction_reference) = '' THEN
    RAISE EXCEPTION 'erase_text_field: an erasure code and an instruction reference are required';
  END IF;

  SELECT c.text_col, c.salt_col INTO text_col, salt_col
  FROM (VALUES
    ('decision_versions',   'reason',        'reason',        'reasonSalt'),
    ('decision_versions',   'partTexts',     'partTexts',     'partTextsSalt'),
    ('evidence',            'fileName',      'filename',      'filenameSalt'),
    ('evidence',            'url',           'url',           'urlSalt'),
    ('evidence',            'label',         'label',         'labelSalt'),
    ('findings',            'title',         'title',         'titleSalt'),
    ('findings',            'description',   'description',   'descriptionSalt'),
    ('finding_events',      'reason',        'reason',        'reasonSalt'),
    ('mitigation_versions', 'what',          'what',          'whatSalt'),
    ('mitigation_versions', 'changeNote',    'changeNote',    'changeNoteSalt'),
    ('mitigation_versions', 'closureNote',   'closureNote',   'closureNoteSalt'),
    ('mitigation_versions', 'cancelReason',  'cancelReason',  'cancelReasonSalt'),
    ('accepted_risks',      'reason',        'reason',        'reasonSalt'),
    ('accepted_risks',      'lookAgainNote', 'lookAgainNote', 'lookAgainNoteSalt'),
    ('stage_reviews',       'preparedFor',   'preparedFor',   'preparedForSalt')
  ) AS c(tbl, key, text_col, salt_col)
  WHERE c.tbl = target_table AND c.key = field;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'erase_text_field: % is not an erasable field of %', field, target_table;
  END IF;

  PERFORM set_config('app.current_org_id', org_id, true);

  EXECUTE format('SELECT count(*) FROM public.%I WHERE "orgId" = $1 AND "id" = $2', target_table)
    INTO n USING org_id, target_id;
  IF n <> 1 THEN
    RAISE EXCEPTION 'erase_text_field: % rows of % match % in organisation %; exactly one is required',
      n, target_table, target_id, org_id;
  END IF;

  EXECUTE format('SELECT %I, %I, "requestDigest" FROM public.%I WHERE "orgId" = $1 AND "id" = $2 FOR UPDATE',
                 text_col, salt_col, target_table)
    INTO v_text, v_salt, v_digest USING org_id, target_id;
  IF v_text IS NULL THEN
    RAISE EXCEPTION 'erase_text_field: %.% of % is already erased or was never written', target_table, field, target_id;
  END IF;
  IF v_salt IS NULL THEN
    RAISE EXCEPTION 'erase_text_field: %.% of % has no salt to digest with', target_table, field, target_id;
  END IF;

  EXECUTE format('UPDATE public.%I SET %I = NULL, %I = NULL WHERE "orgId" = $1 AND "id" = $2',
                 target_table, text_col, salt_col)
    USING org_id, target_id;

  INSERT INTO public."tombstones" ("id", "orgId", "targetTable", "targetId", "field", "digest", "erasureCode", "instructionReference")
  VALUES (gen_random_uuid()::text, org_id, target_table, target_id, field,
          encode(sha256(v_salt || '\x00'::bytea || convert_to(field, 'UTF8') || '\x00'::bytea
                        || convert_to(normalize(v_text, NFC), 'UTF8')), 'hex'),
          erasure_code, instruction_reference);

  UPDATE public."issued_documents" d SET "pdf" = NULL, "plainText" = NULL
  WHERE d."orgId" = org_id
    AND (d."pdf" IS NOT NULL OR d."plainText" IS NOT NULL)
    AND d."id" IN (SELECT s."documentId" FROM public."issued_document_sources" s
                   WHERE s."orgId" = org_id AND s."sourceTable" = target_table AND s."sourceId" = target_id
                     AND s."field" IN (erase_text_field.field, text_col));

  -- The request digest of every row of the same request in this organisation (rows made under
  -- derived request ids carry the same digest), replaced by 'erased'.
  IF v_digest IS NOT NULL AND v_digest <> 'erased' THEN
    FOREACH t IN ARRAY ARRAY['decision_versions', 'evidence', 'findings', 'finding_events', 'mitigation_versions',
                             'accepted_risks', 'stage_reviews', 'seals', 'issued_documents', 'document_events',
                             'request_receipts'] LOOP
      EXECUTE format('UPDATE public.%I SET "requestDigest" = ''erased'' WHERE "orgId" = $1 AND "requestDigest" = $2', t)
        USING org_id, v_digest;
    END LOOP;
  END IF;

  PERFORM set_config('app.current_org_id', coalesce(prior_org, ''), true);
END
$$;

GRANT UPDATE ("partTexts", "partTextsSalt") ON "decision_versions" TO makrai_operator_fn;

-- The lock bound above is for this file only: Prisma runs later migrations of the same deploy on this session.
RESET lock_timeout;
