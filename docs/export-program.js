const encoder = new TextEncoder();
const spreadsheetType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const relationships = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const spreadsheet = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';

function xml(value) {
  return String(value ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .slice(0, 32767)
    .replace(/[&<>]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[char]);
}

function fileName(title) {
  let name = String(title ?? '').replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, '-').trim()
    .slice(0, 150);
  while (encoder.encode(name).length > 250) name = name.slice(0, -1);
  name = name.replace(/[\ud800-\udbff. ]+$/, '');
  if (!name) name = 'Игровая программа';
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)) name = `Программа ${name}`;
  return `${name}.xlsx`;
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function zip(files) {
  const chunks = [];
  const directory = [];
  let offset = 0;
  for (const [path, content] of Object.entries(files)) {
    const name = encoder.encode(path);
    const data = encoder.encode(`<?xml version="1.0" encoding="UTF-8"?>${content}`);
    const checksum = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(12, 33, true);
    local.setUint32(14, checksum, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true);
    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    entry.setUint16(6, 20, true);
    entry.setUint16(14, 33, true);
    entry.setUint32(16, checksum, true);
    entry.setUint32(20, data.length, true);
    entry.setUint32(24, data.length, true);
    entry.setUint16(28, name.length, true);
    entry.setUint32(42, offset, true);
    chunks.push(local.buffer, name, data);
    directory.push(entry.buffer, name);
    offset += local.byteLength + name.length + data.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, directory.length / 2, true);
  end.setUint16(10, directory.length / 2, true);
  end.setUint32(12, directory.reduce((sum, chunk) => sum + chunk.byteLength, 0), true);
  end.setUint32(16, offset, true);
  return new Blob([...chunks, ...directory, end.buffer], { type: spreadsheetType });
}

function worksheet({ title, summary = [], games, cautions = [] }) {
  const columns = ['№', 'Игра', 'Описание', 'Возраст от', 'Возраст до', 'Участников от', 'Участников до', 'Площадка', 'Активность', 'Тактильность', 'Вокал'];
  const spaces = { small: 'Малая', medium: 'Средняя', large: 'Большая' };
  const vocal = { none: 'Без вокала', low: 'Немного вокала', high: 'Выраженный вокал' };
  const rows = [[title], ...summary.map(line => [line]), [], columns, ...games.map((game, index) => [
    index + 1, game.name, [cautions[index] && `Учтите: ${cautions[index]}`, game.summary].filter(Boolean).join('\n'),
    game.age, game.maxAge, game.minPlayers, game.maxPlayers,
    spaces[game.space], game.activity, game.contact, vocal[game.vocal],
  ])];
  const headerIndex = summary.length + 2;
  const rowXml = rows.map((row, index) => {
    const style = index === 0 ? 1 : index === headerIndex ? 2 : 0;
    const widths = row.length === 1 ? [140] : [6, 35, 66, 18, 18, 18, 18, 18, 18, 18, 18];
    const lines = Math.max(1, ...row.map((value, column) => String(value ?? '').split('\n')
      .reduce((count, line) => count + Math.max(1, Math.ceil(line.length / widths[column])), 0)));
    const height = Math.min(409, Math.max(index === 0 ? 30 : 24, lines * 16 + 8));
    return `<row r="${index + 1}" ht="${height}" customHeight="1">${row.map((value, col) => {
      if (value == null) return '';
      const ref = `${String.fromCharCode(65 + col)}${index + 1}`;
      return typeof value === 'number' && Number.isFinite(value) ? `<c r="${ref}" s="${style}"><v>${value}</v></c>`
        : `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
    }).join('')}</row>`;
  }).join('');
  const merges = [0, ...summary.map((_, index) => index + 1)].map(index =>
    `<mergeCell ref="A${index + 1}:K${index + 1}"/>`).join('');
  return `<worksheet xmlns="${spreadsheet}">
    <sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
    <sheetViews><sheetView workbookViewId="0"><pane ySplit="${headerIndex + 1}" topLeftCell="A${headerIndex + 2}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
    <cols><col min="1" max="1" width="6" customWidth="1"/><col min="2" max="2" width="35" customWidth="1"/><col min="3" max="3" width="66" customWidth="1"/><col min="4" max="11" width="18" customWidth="1"/></cols>
    <sheetData>${rowXml}</sheetData><mergeCells count="${summary.length + 1}">${merges}</mergeCells>
    <pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/>
  </worksheet>`;
}

export function programWorkbook(program) {
  const rels = 'http://schemas.openxmlformats.org/package/2006/relationships';
  return zip({
    '[Content_Types].xml': `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    '_rels/.rels': `<Relationships xmlns="${rels}"><Relationship Id="rId1" Type="${relationships}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<workbook xmlns="${spreadsheet}" xmlns:r="${relationships}"><sheets><sheet name="Игровая программа" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="${rels}"><Relationship Id="rId1" Type="${relationships}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${relationships}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `<styleSheet xmlns="${spreadsheet}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="12"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDFEDDF"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    'xl/worksheets/sheet1.xml': worksheet(program),
  });
}

export function downloadProgram(program) {
  const fileUrl = URL.createObjectURL(programWorkbook(program));
  const link = document.createElement('a');
  try {
    link.href = fileUrl;
    link.download = fileName(program.title);
    document.body.append(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(fileUrl), 1000);
  }
}
