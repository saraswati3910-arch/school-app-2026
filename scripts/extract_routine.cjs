const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const preeti = require("preeti");

const source = "/home/ubuntu/upload/routine2083New(5).docx";
const output = "/tmp/class-routine-preeti-converted.json";
const xml = execFileSync("unzip", ["-p", source, "word/document.xml"], { encoding: "utf8" });

function decodeXml(value) {
  return value
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'");
}

function textFromCell(cellXml) {
  const text = [...cellXml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)]
    .map((match) => decodeXml(match[1]))
    .join("");
  return text.trim();
}

const tableXml = [...xml.matchAll(/<w:tbl[\s\S]*?<\/w:tbl>/g)][0]?.[0] ?? "";
const rawRows = [...tableXml.matchAll(/<w:tr[\s\S]*?<\/w:tr>/g)].map((rowMatch) =>
  [...rowMatch[0].matchAll(/<w:tc[\s\S]*?<\/w:tc>/g)].map((cellMatch) => textFromCell(cellMatch[0])),
);

const convertedRows = rawRows.map((row) =>
  row.map((cell) => ({ raw: cell, unicode: cell ? preeti(cell) : "" })),
);

fs.writeFileSync(output, JSON.stringify(convertedRows, null, 2), "utf8");
console.log(`Extracted ${convertedRows.length} routine rows to ${output}`);
for (const [index, row] of convertedRows.entries()) {
  console.log(index, row.map((cell) => cell.unicode));
}
