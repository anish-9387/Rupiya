/**
 * Reads an uploaded bank or UPI statement. The file is untrusted input: the
 * header row, the row count and every cell are validated, and a file that
 * fails any check is rejected whole rather than partially imported.
 */
import { parse } from "csv-parse/sync";
import { z } from "zod";
import type { Statement } from "../../shared/contracts";
import { parseMoney } from "../../shared/money";
import { Problem } from "../problem";

const HEADERS = "date,amount,reference,customer";
const MAX_ROWS = 500;

const rowSchema = z
  .object({
    date: z.string().date(),
    amount: z.string().max(12),
    reference: z.string().max(100),
    customer: z.string().max(100),
  })
  .strict();

export type ImportedRow = {
  original: Statement;
  /** The line exactly as it appeared in the file. */
  raw: string;
};

export function readCsv(input: string): ImportedRow[] {
  try {
    const rows: { record: unknown; raw: string }[] = parse(input, {
      raw: true,
      bom: true,
      columns: (headers: string[]) => {
        if (headers.join(",") !== HEADERS) throw Error("Unexpected headers");
        return headers;
      },
      trim: true,
      skip_empty_lines: true,
    });
    if (!rows.length || rows.length > MAX_ROWS) throw Error("Row count");
    return rows.map(({ record, raw }) => {
      const original = rowSchema.parse(record);
      parseMoney(original.amount);
      return { original, raw };
    });
  } catch {
    throw new Problem(
      400,
      `Use ${HEADERS} headers and 1–${MAX_ROWS} valid INR rows. Dates use YYYY-MM-DD.`,
    );
  }
}
