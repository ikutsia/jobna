// Builds a Word (.docx) file for a job lead, with no libraries.
// An identical copy lives in the Jobna web app (src/utils/leadDocx.js):
// change both together so the layout stays the same everywhere.

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let crc = i;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
    }
    table[i] = crc >>> 0;
  }
  return table;
})();

function crc32(data) {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i += 1) {
    crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function concatBytes(parts) {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function u16(value) {
  const bytes = new Uint8Array(2);
  new DataView(bytes.buffer).setUint16(0, value, true);
  return bytes;
}

function u32(value) {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value, true);
  return bytes;
}

function zipStore(files) {
  const encoder = new TextEncoder();
  const locals = [];
  const centrals = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const data =
      typeof file.data === "string" ? encoder.encode(file.data) : file.data;
    const checksum = crc32(data);

    const localHeader = concatBytes([
      u32(0x04034b50),
      u16(20),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(checksum),
      u32(data.length),
      u32(data.length),
      u16(nameBytes.length),
      u16(0),
      nameBytes,
      data,
    ]);

    const centralHeader = concatBytes([
      u32(0x02014b50),
      u16(20),
      u16(20),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(checksum),
      u32(data.length),
      u32(data.length),
      u16(nameBytes.length),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(0),
      u32(offset),
      nameBytes,
    ]);

    locals.push(localHeader);
    centrals.push(centralHeader);
    offset += localHeader.length;
  }

  const localSection = concatBytes(locals);
  const centralSection = concatBytes(centrals);
  const endOfCentral = concatBytes([
    u32(0x06054b50),
    u16(0),
    u16(0),
    u16(files.length),
    u16(files.length),
    u32(centralSection.length),
    u32(localSection.length),
    u16(0),
  ]);

  return concatBytes([localSection, centralSection, endOfCentral]);
}

function escapeXml(value) {
  return (
    String(value ?? "")
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
  );
}

function wordParagraph(text, { heading = false } = {}) {
  const size = heading ? "32" : "22";
  const bold = heading ? "<w:b/>" : "";
  return `<w:p><w:pPr><w:spacing w:after="160"/></w:pPr><w:r><w:rPr>${bold}<w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr><w:t xml:space="preserve">${escapeXml(
    text
  )}</w:t></w:r></w:p>`;
}

// JOB-008 style label, same as the Jobna web app.
export function leadTicketLabel(ticketNumber) {
  const n = Number(ticketNumber);
  return Number.isInteger(n) && n > 0 ? `JOB-${String(n).padStart(3, "0")}` : "";
}

// "13 December 2026"; accepts an ISO string, a Date or a Firestore Timestamp.
export function formatLeadDocxDate(value) {
  const date =
    value && typeof value.toDate === "function"
      ? value.toDate()
      : new Date(value || Date.now());
  if (Number.isNaN(date.getTime())) return String(value || "");
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function sanitizeLeadFilename(title) {
  const cleaned = String(title || "Job Lead")
    // eslint-disable-next-line no-control-regex
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return cleaned || "Job Lead";
}

// "JOB-008 Senior Program Manager.docx"
export function leadDocxFilename(lead) {
  const ticket = leadTicketLabel(lead?.ticketNumber);
  const title = sanitizeLeadFilename(lead?.title);
  return `${ticket ? `${ticket} ` : ""}${title}.docx`;
}

// Layout: job title, Ticket, Company, Saved, Source, then the job description.
export function buildLeadDocx(lead) {
  const title = lead.title || "Untitled job lead";
  const ticket = leadTicketLabel(lead.ticketNumber);
  const company = lead.company || "";
  const saved = formatLeadDocxDate(lead.createdAt);
  const sourceUrl = lead.sourceUrl || "";
  const description = lead.description || "No description available.";

  const body = [
    wordParagraph(title, { heading: true }),
    ticket ? wordParagraph(`Ticket: ${ticket}`) : "",
    company ? wordParagraph(`Company: ${company}`) : "",
    wordParagraph(`Saved: ${saved}`),
    sourceUrl ? wordParagraph(`Source: ${sourceUrl}`) : "",
    wordParagraph(""),
    ...String(description)
      .split(/\r?\n/)
      .map((line) => wordParagraph(line)),
  ].join("");

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${body}<w:sectPr/></w:body>
</w:document>`;

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const documentRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>`;

  return zipStore([
    { name: "[Content_Types].xml", data: contentTypes },
    { name: "_rels/.rels", data: rels },
    { name: "word/document.xml", data: documentXml },
    { name: "word/_rels/document.xml.rels", data: documentRels },
  ]);
}
