ALTER TABLE statement_rows
  ADD COLUMN source_record text,
  ADD COLUMN source_filename text,
  ADD COLUMN import_order bigint GENERATED ALWAYS AS IDENTITY;
