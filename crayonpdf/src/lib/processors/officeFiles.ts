import JSZip from 'jszip';
import type { Run } from './pageLayout';
import type { OfficePage } from './pdfToOffice';

// The smallest Word and PowerPoint files that open cleanly, written by hand.
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS = 'http://schemas.openxmlformats.org/';
const REL = `${NS}officeDocument/2006/relationships`;
const MAIN = `xmlns:a="${NS}drawingml/2006/main" xmlns:r="${REL}"`;
const EMU = 12_700;
const emu = (points: number) => Math.round(points * EMU);
const twips = (points: number) => Math.round(points * 20);
/** Escape text for XML, without the control characters it can't hold. */
const esc = (s: string) => [...s].filter((c) => (c >= ' ' || c === '\t') && c !== '\ufffe' && c !== '\uffff').join('').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Replacement fonts are rarely the exact same width, so leave a little room before a line wraps. */
const roomy = (w: number) => w * 1.03 + 4;

const types = (parts: [path: string, type: string][]) =>
  `${XML}<Types xmlns="${NS}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/>${
    parts.map(([path, type]) => `<Override PartName="/${path}" ContentType="application/vnd.openxmlformats-officedocument.${type}+xml"/>`).join('')}</Types>`;
const relations = (list: [id: string, type: string, target: string][]) =>
  `${XML}<Relationships xmlns="${NS}package/2006/relationships">${list.map(([id, type, target]) => `<Relationship Id="${id}" Type="${REL}/${type}" Target="${target}"/>`).join('')}</Relationships>`;
const picture = (id: number, rel: string, w: number, h: number, x = 0, y = 0) => ({
  props: `id="${id}" name="Page background"`,
  fill: `<a:blip r:embed="${rel}"/><a:stretch><a:fillRect/></a:stretch>`,
  shape: `<a:xfrm><a:off x="${emu(x)}" y="${emu(y)}"/><a:ext cx="${emu(w)}" cy="${emu(h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>`,
});
const zipped = (zip: JSZip, mimeType: string) => zip.generateAsync({ type: 'blob', mimeType, compression: 'DEFLATE' });

export function makeDocx(pages: OfficePage[]): Promise<Blob> {
  const zip = new JSZip();
  const rels: [string, string, string][] = [];
  const run = (r: Run) => {
    const size = Math.max(2, Math.round(r.size * 2));
    const font = esc(r.font);
    return `<w:r><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}" w:eastAsia="${font}"/>${r.bold ? '<w:b/><w:bCs/>' : ''}${r.italic ? '<w:i/><w:iCs/>' : ''}<w:color w:val="${r.color.slice(1)}"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr><w:t xml:space="preserve">${esc(r.text)}</w:t></w:r>`;
  };
  const body = pages.map((page, i) => {
    const { width, height } = page;
    let start = '';
    if (page.picture) {
      const rel = `pic${i + 1}`;
      zip.file(`word/media/page${i + 1}.jpeg`, page.picture);
      rels.push([rel, 'image', `media/page${i + 1}.jpeg`]);
      const p = picture(i + 1, rel, width, height);
      start = `<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="${i + 1}" behindDoc="1" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionV><wp:extent cx="${emu(width)}" cy="${emu(height)}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr ${p.props}/><wp:cNvGraphicFramePr/><a:graphic><a:graphicData uri="${NS}drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr ${p.props}/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill>${p.fill}</pic:blipFill><pic:spPr>${p.shape}</pic:spPr></pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>`;
    }
    // A frame is an ordinary paragraph with a place on the page, so apps that ignore frames still show the text in order.
    const text = page.boxes.map((b) =>
      `<w:p><w:pPr><w:framePr w:w="${twips(roomy(b.w))}" w:wrap="around" w:vAnchor="page" w:hAnchor="page" w:x="${Math.max(1, twips(b.x))}" w:y="${Math.max(1, twips(b.y))}"/><w:spacing w:before="0" w:after="0" w:line="${Math.max(20, twips(b.pitch))}" w:lineRule="exact"/></w:pPr>${b.runs.map(run).join('')}</w:p>`).join('');
    const size = `<w:sectPr><w:pgSz w:w="${twips(width)}" w:h="${twips(height)}"${width > height ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="0" w:right="0" w:bottom="0" w:left="0" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>`;
    // Each page is a section of its own, because pages can differ in size. The last section belongs to the document.
    const last = i === pages.length - 1;
    return `${text}<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/>${last ? '' : size}</w:pPr>${start}</w:p>${last ? size : ''}`;
  }).join('');
  zip.file('[Content_Types].xml', types([['word/document.xml', 'wordprocessingml.document.main']]));
  zip.file('_rels/.rels', relations([['r1', 'officeDocument', 'word/document.xml']]));
  zip.file('word/_rels/document.xml.rels', relations(rels));
  zip.file('word/document.xml', `${XML}<w:document xmlns:w="${NS}wordprocessingml/2006/main" xmlns:wp="${NS}drawingml/2006/wordprocessingDrawing" xmlns:pic="${NS}drawingml/2006/picture" ${MAIN}><w:body>${body}</w:body></w:document>`);
  return zipped(zip, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
}

export function makePptx(pages: OfficePage[]): Promise<Blob> {
  const zip = new JSZip();
  const slideNs = `${MAIN} xmlns:p="${NS}presentationml/2006/main"`;
  // Every slide has to be the same size, so pages of other sizes are fitted into the first one's.
  const [W, H] = fitSlide(pages[0]!);
  const group = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
  pages.forEach((page, i) => {
    const n = i + 1;
    const k = Math.min(W / page.width, H / page.height);
    const [left, top] = [(W - page.width * k) / 2, (H - page.height * k) / 2];
    const rels: [string, string, string][] = [['r1', 'slideLayout', '../slideLayouts/slideLayout1.xml']];
    let shapes = '';
    if (page.picture) {
      zip.file(`ppt/media/page${n}.jpeg`, page.picture);
      rels.push(['r2', 'image', `../media/page${n}.jpeg`]);
      const p = picture(2, 'r2', page.width * k, page.height * k, left, top);
      shapes += `<p:pic><p:nvPicPr><p:cNvPr ${p.props}/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill>${p.fill}</p:blipFill><p:spPr>${p.shape}</p:spPr></p:pic>`;
    }
    page.boxes.forEach((b, j) => {
      const runs = b.runs.map((r) => {
        const font = esc(r.font);
        return `<a:r><a:rPr lang="en-US" sz="${Math.max(100, Math.round(r.size * k * 100))}" b="${+r.bold}" i="${+r.italic}"><a:solidFill><a:srgbClr val="${r.color.slice(1).toUpperCase()}"/></a:solidFill><a:latin typeface="${font}"/><a:ea typeface="${font}"/><a:cs typeface="${font}"/></a:rPr><a:t>${esc(r.text)}</a:t></a:r>`;
      }).join('');
      shapes += `<p:sp><p:nvSpPr><p:cNvPr id="${j + 3}" name="Text ${j + 1}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${emu(left + b.x * k)}" y="${emu(top + b.y * k)}"/><a:ext cx="${emu(roomy(b.w * k))}" cy="${emu(b.h * k)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0"><a:noAutofit/></a:bodyPr><a:lstStyle/><a:p><a:pPr><a:lnSpc><a:spcPts val="${Math.max(100, Math.round(b.pitch * k * 100))}"/></a:lnSpc></a:pPr>${runs}</a:p></p:txBody></p:sp>`;
    });
    zip.file(`ppt/slides/slide${n}.xml`, `${XML}<p:sld ${slideNs}><p:cSld><p:spTree>${group}${shapes}</p:spTree></p:cSld></p:sld>`);
    zip.file(`ppt/slides/_rels/slide${n}.xml.rels`, relations(rels));
  });

  const colors = [['dk1', '000000'], ['lt1', 'FFFFFF'], ['dk2', '1F2937'], ['lt2', 'E5E7EB'], ['accent1', '1D4FC4'], ['accent2', 'BE4313'], ['accent3', '158040'], ['accent4', 'D97706'], ['accent5', '7C3AED'], ['accent6', '475569'], ['hlink', '1D4FC4'], ['folHlink', '7C3AED']];
  const solid = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
  const three = (s: string) => s.repeat(3);
  zip.file('ppt/theme/theme1.xml', `${XML}<a:theme ${MAIN} name="Plain"><a:themeElements><a:clrScheme name="Plain">${colors.map(([name, v]) => `<a:${name}><a:srgbClr val="${v}"/></a:${name}>`).join('')}</a:clrScheme><a:fontScheme name="Plain">${['majorFont', 'minorFont'].map((f) => `<a:${f}><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:${f}>`).join('')}</a:fontScheme><a:fmtScheme name="Plain"><a:fillStyleLst>${three(solid)}</a:fillStyleLst><a:lnStyleLst>${three(`<a:ln w="6350">${solid}</a:ln>`)}</a:lnStyleLst><a:effectStyleLst>${three('<a:effectStyle><a:effectLst/></a:effectStyle>')}</a:effectStyleLst><a:bgFillStyleLst>${three(solid)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`);
  zip.file('ppt/slideMasters/slideMaster1.xml', `${XML}<p:sldMaster ${slideNs}><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>${group}</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="r1"/></p:sldLayoutIdLst></p:sldMaster>`);
  zip.file('ppt/slideMasters/_rels/slideMaster1.xml.rels', relations([['r1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['r2', 'theme', '../theme/theme1.xml']]));
  zip.file('ppt/slideLayouts/slideLayout1.xml', `${XML}<p:sldLayout ${slideNs} type="blank"><p:cSld name="Blank"><p:spTree>${group}</p:spTree></p:cSld></p:sldLayout>`);
  zip.file('ppt/slideLayouts/_rels/slideLayout1.xml.rels', relations([['r1', 'slideMaster', '../slideMasters/slideMaster1.xml']]));
  zip.file('ppt/presentation.xml', `${XML}<p:presentation ${slideNs}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="m1"/></p:sldMasterIdLst><p:sldIdLst>${pages.map((_, i) => `<p:sldId id="${256 + i}" r:id="s${i + 1}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${emu(W)}" cy="${emu(H)}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`);
  zip.file('ppt/_rels/presentation.xml.rels', relations([['m1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ...pages.map((_, i): [string, string, string] => [`s${i + 1}`, 'slide', `slides/slide${i + 1}.xml`])]));
  zip.file('_rels/.rels', relations([['r1', 'officeDocument', 'ppt/presentation.xml']]));
  zip.file('[Content_Types].xml', types([
    ['ppt/presentation.xml', 'presentationml.presentation.main'], ['ppt/slideMasters/slideMaster1.xml', 'presentationml.slideMaster'],
    ['ppt/slideLayouts/slideLayout1.xml', 'presentationml.slideLayout'], ['ppt/theme/theme1.xml', 'theme'],
    ...pages.map((_, i): [string, string] => [`ppt/slides/slide${i + 1}.xml`, 'presentationml.slide']),
  ]));
  return zipped(zip, 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
}
/** PowerPoint allows slides between 1 and 56 inches. */
function fitSlide({ width, height }: OfficePage): [number, number] {
  const k = Math.min(1, 4000 / Math.max(width, height)) * Math.max(1, 72 / Math.min(width, height));
  return [width * k, height * k];
}
