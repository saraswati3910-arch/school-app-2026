import { readFileSync, writeFileSync } from "node:fs";

const input = "/home/ubuntu/school-class-admin/assets/images/school-logo.jpg";
const output = "/home/ubuntu/school-class-admin/lib/school-logo-base64.ts";
const base64 = readFileSync(input).toString("base64");
writeFileSync(output, `export const SCHOOL_LOGO_JPEG_BASE64 = "${base64}";\n`);
