import assert from "node:assert/strict";
import { test } from "node:test";
import { IMPORT_MAX_ROWS, ImportFileError, matchDivision, parseCsv, readImportCsv, sampleImportCsv } from "./csv.ts";

test("parses quotes, escaped quotes, newlines in cells, CRLF and a BOM", () => {
  const rows = parseCsv('\uFEFFName,Address\r\n"Rahim ""Bhai""","House 1,\nRoad 2"\r\nNusrat,Dhaka\r\n\r\n');
  assert.deepEqual(rows, [["Name", "Address"], ['Rahim "Bhai"', "House 1,\nRoad 2"], ["Nusrat", "Dhaka"]]);
});

test("reads semicolon and tab separated files", () => {
  assert.deepEqual(parseCsv("Name;Phone\nA;01711234567"), [["Name", "Phone"], ["A", "01711234567"]]);
  assert.deepEqual(parseCsv("Name\tPhone\nA\t01711234567"), [["Name", "Phone"], ["A", "01711234567"]]);
});

test("matches columns loosely and in any order; ignores unknown columns", () => {
  const rows = readImportCsv("ID,Mobile Number,Customer Name,E-mail,Zilla,Priority\nC-1001,01711234567, Rahim  Uddin ,r@x.com,Dhaka,VIP\n");
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0], { line: 2, name: "Rahim Uddin", phone: "01711234567", email: "r@x.com", division: "", district: "Dhaka", address: "", priority: "VIP" });
});

test("the sample file reads back into two customers", () => {
  const rows = readImportCsv(sampleImportCsv(["Regular", "Priority"]));
  assert.equal(rows.length, 2);
  assert.equal(rows[0].address, "House 12, Road 5, Dhanmondi");
  assert.equal(rows[1].priority, "Priority");
  assert.equal(rows[1].email, "");
});

test("refuses files without a phone or email column, empty files and huge files", () => {
  assert.throws(() => readImportCsv("Name,Address\nA,B"), ImportFileError);
  assert.throws(() => readImportCsv(""), ImportFileError);
  assert.throws(() => readImportCsv("Phone\n"), ImportFileError);
  assert.throws(() => readImportCsv("Phone\n" + "01711234567\n".repeat(IMPORT_MAX_ROWS + 1)), ImportFileError);
});

test("division names and old spellings", () => {
  assert.equal(matchDivision(" chittagong "), "Chattogram");
  assert.equal(matchDivision("BARISAL"), "Barishal");
  assert.equal(matchDivision("Dhaka Division"), "Dhaka");
  assert.equal(matchDivision("Gazipur"), null);
});
