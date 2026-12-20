// 오주 메시지 타로 — A4 편지형 PDF 생성 (pdfkit + 나눔명조)
import PDFDocument from 'pdfkit';
import path from 'path';
import { fileURLToPath } from 'url';
import { CATEGORIES } from './tarot-engine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FONT_REGULAR = path.join(__dirname, '..', 'fonts', 'NanumMyeongjo-Regular.ttf');
const FONT_BOLD = path.join(__dirname, '..', 'fonts', 'NanumMyeongjo-Bold.ttf');

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN_X = 58;
const MARGIN_TOP = 64;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const FOOTER_TOP = PAGE_H - 70;
const CONTENT_BOTTOM = FOOTER_TOP - 8;

const C = {
  paper: '#FBF6EA',
  ink: '#2B2438',
  indigo: '#2E2A5C',
  gold: '#A9852F',
  goldSoft: '#D9C48A',
  muted: '#6E6480',
  cardBg: '#FFFDF7',
  line: '#E3D6B4'
};

function fmtDate(d) {
  const dt = d instanceof Date ? d : new Date(d || Date.now());
  const days = ['일', '월', '화', '수', '목', '금', '토'];
  return `${dt.getFullYear()}년 ${dt.getMonth() + 1}월 ${dt.getDate()}일 (${days[dt.getDay()]})`;
}

function drawPageChrome(doc, pageNo) {
  // 종이 배경
  doc.save();
  doc.rect(0, 0, PAGE_W, PAGE_H).fill(C.paper);
  // 얇은 금선 프레임
  doc.lineWidth(0.8).strokeColor(C.goldSoft).roundedRect(24, 24, PAGE_W - 48, PAGE_H - 48, 10).stroke();
  // 푸터 구분선
  doc.moveTo(MARGIN_X, FOOTER_TOP).lineTo(PAGE_W - MARGIN_X, FOOTER_TOP).lineWidth(0.6).strokeColor(C.goldSoft).stroke();
  doc.font('Myeongjo').fontSize(7.6).fillColor(C.muted);
  // 주의: footer 는 페이지 maxY 아래쪽이라 width 옵션을 주면 pdfkit 이 페이지를 계속 넘기며 재귀합니다. width 없이 한 줄로 그립니다.
  doc.text('오주 메시지 타로 · 오주소프트 · 문의 1811-1992 / 010-2459-9811', MARGIN_X, FOOTER_TOP + 8, { lineBreak: false });
  const numStr = String(pageNo);
  const numW = doc.widthOfString(numStr);
  doc.text(numStr, PAGE_W - MARGIN_X - numW, FOOTER_TOP + 8, { lineBreak: false });
  doc.restore();
}

/**
 * @param {object} p
 * @param {string} p.name
 * @param {string} p.category
 * @param {string} p.report
 * @param {Array} p.cards  expandCards() 결과
 * @param {string} [p.orderId]
 * @param {Date|string} [p.date]
 * @returns {Promise<Buffer>}
 */
export function buildLetterPdf({ name, category, report, cards, orderId, date }) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'A4',
        margins: { top: MARGIN_TOP, bottom: 24, left: MARGIN_X, right: MARGIN_X },
        autoFirstPage: false,
        info: {
          Title: `메시지 타로 편지 - ${name || '고객'}님`,
          Author: '오주 메시지 타로 (오주소프트)',
          Subject: '오주 메시지 타로 편지형 리포트'
        }
      });
      const chunks = [];
      doc.on('data', (c) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      doc.registerFont('Myeongjo', FONT_REGULAR);
      doc.registerFont('MyeongjoBold', FONT_BOLD);

      let pageNo = 0;
      doc.on('pageAdded', () => {
        pageNo += 1;
        drawPageChrome(doc, pageNo);
        doc.x = MARGIN_X;
        doc.y = MARGIN_TOP;
      });

      doc.addPage();
      doc.x = MARGIN_X;
      doc.y = MARGIN_TOP;

      const cat = CATEGORIES[category] || CATEGORIES.love;
      const who = name || '고객';
      const dateLabel = fmtDate(date);

      // 상단 브랜드
      doc.font('MyeongjoBold').fontSize(9).fillColor(C.gold)
        .text('OJU MESSAGE TAROT  ·  오주 메시지 타로', MARGIN_X, doc.y, { lineBreak: false, characterSpacing: 1.2 });
      doc.font('Myeongjo').fontSize(8.6).fillColor(C.muted);
      const dateW = doc.widthOfString(dateLabel);
      doc.text(dateLabel, PAGE_W - MARGIN_X - dateW, doc.y, { lineBreak: false });
      doc.y += 20;
      doc.moveTo(MARGIN_X, doc.y).lineTo(PAGE_W - MARGIN_X, doc.y).lineWidth(1.1).strokeColor(C.gold).stroke();
      doc.moveTo(MARGIN_X, doc.y + 3).lineTo(PAGE_W - MARGIN_X, doc.y + 3).lineWidth(0.4).strokeColor(C.goldSoft).stroke();
      doc.y += 24;

      // 제목
      doc.font('Myeongjo').fontSize(11).fillColor(C.muted);
      {
        const s = `To. ${who}님께 드리는`;
        doc.text(s, MARGIN_X + (CONTENT_W - doc.widthOfString(s)) / 2, doc.y, { lineBreak: false });
      }
      doc.y += 19;
      doc.font('MyeongjoBold').fontSize(25).fillColor(C.indigo);
      {
        const s = '메시지 타로 편지';
        doc.text(s, MARGIN_X + (CONTENT_W - doc.widthOfString(s)) / 2, doc.y, { lineBreak: false });
      }
      doc.y += 38;
      doc.font('Myeongjo').fontSize(9).fillColor(C.gold);
      {
        const s = `✦  ${cat.emoji} ${cat.label}  ·  다섯 장의 카드가 보내는 편지  ✦`;
        doc.text(s, MARGIN_X + (CONTENT_W - doc.widthOfString(s)) / 2, doc.y, { lineBreak: false });
      }
      doc.y += 24;

      // 카드 5장 요약 상자
      const list = Array.isArray(cards) ? cards.slice(0, 5) : [];
      if (list.length) {
        const gap = 6;
        const boxW = (CONTENT_W - gap * 4) / 5;
        const boxH = 68;
        const startY = doc.y;
        list.forEach((c, i) => {
          const x = MARGIN_X + i * (boxW + gap);
          doc.save();
          doc.roundedRect(x, startY, boxW, boxH, 6).fillColor(C.cardBg).fill();
          doc.roundedRect(x, startY, boxW, boxH, 6).lineWidth(0.7).strokeColor(C.goldSoft).stroke();
          doc.font('Myeongjo').fontSize(6.8).fillColor(C.gold)
            .text(`${i + 1}. ${c.positionLabel}`, x + 5, startY + 6, { width: boxW - 10, align: 'center', lineBreak: false, height: 9 });
          doc.font('MyeongjoBold').fontSize(9.4).fillColor(C.indigo)
            .text(c.name, x + 4, startY + 20, { width: boxW - 8, align: 'center', height: 24, ellipsis: true });
          doc.font('Myeongjo').fontSize(7.4).fillColor(c.reversed ? '#8A4B4B' : '#3E6B57')
            .text(c.reversed ? '▼ 역방향' : '▲ 정방향', x + 4, startY + 44, { width: boxW - 8, align: 'center', lineBreak: false });
          doc.restore();
        });
        doc.y = startY + boxH + 18;
      }

      let decoratedOnce = false;
      const ensure = (h) => {
        if (doc.y + h > CONTENT_BOTTOM) {
          doc.addPage();
        }
      };

      const writeSectionHeading = (title) => {
        ensure(46);
        doc.y += 6;
        // 장식선 + 제목
        const y0 = doc.y;
        doc.save();
        doc.font('MyeongjoBold').fontSize(13.2).fillColor(C.indigo);
        const t = `◆ ${title}`;
        const tw = doc.widthOfString(t);
        doc.text(t, MARGIN_X, y0, { lineBreak: false });
        doc.moveTo(MARGIN_X + tw + 10, y0 + 8.5).lineTo(PAGE_W - MARGIN_X, y0 + 8.5).lineWidth(0.6).strokeColor(C.goldSoft).stroke();
        doc.restore();
        doc.y = y0 + 26;
      };

      const writeParagraph = (text, opts = {}) => {
        const { bold = false, color = C.ink, size = 10.2, indent = 0, gapAfter = 6, lineGap = 4.6 } = opts;
        doc.font(bold ? 'MyeongjoBold' : 'Myeongjo').fontSize(size).fillColor(color);
        const width = CONTENT_W - indent;
        const h = doc.heightOfString(text, { width, lineGap });
        ensure(h + 4);
        const y = doc.y;
        doc.text(text, MARGIN_X + indent, y, { width, lineGap, align: 'left' });
        doc.y = doc.y + gapAfter;
      };

      // 본문 파싱
      const rawLines = String(report || '').replace(/\r\n/g, '\n').split('\n');
      let currentSection = '';
      for (let raw of rawLines) {
        const line = raw.replace(/\s+$/g, '');
        const trimmed = line.trim();
        if (!trimmed) continue;

        const secMatch = trimmed.match(/^\[(.+?)\]$/);
        if (secMatch) {
          currentSection = secMatch[1];
          writeSectionHeading(secMatch[1]);
          continue;
        }
        if (/^[A-Za-z0-9가-힣]+\s*[:：]\s*$/.test(trimmed) && trimmed.length < 14) {
          writeSectionHeading(trimmed.replace(/[:：]\s*$/, ''));
          continue;
        }
        if (/^Q\d+[.)]\s*/.test(trimmed)) {
          writeParagraph(trimmed, { bold: true, color: C.indigo, size: 10.2, gapAfter: 2 });
          continue;
        }
        if (/^A\d*[.)]\s*/.test(trimmed) && trimmed.startsWith('A')) {
          writeParagraph(trimmed, { color: C.ink, size: 10.2, gapAfter: 8 });
          continue;
        }
        if (/^\d+[.)]\s+/.test(trimmed) && (currentSection.includes('카드별') || currentSection.includes('조언') || currentSection.includes('카드'))) {
          writeParagraph(trimmed, { bold: true, color: C.indigo, size: 10.4, gapAfter: 1 });
          continue;
        }
        if (/^[-·•]\s+/.test(trimmed)) {
          writeParagraph(trimmed.replace(/^[-·•]\s+/, '• '), { indent: 6, gapAfter: 3 });
          continue;
        }
        if (trimmed.startsWith('To.')) {
          writeParagraph(trimmed, { bold: true, color: C.indigo, size: 11, gapAfter: 6 });
          continue;
        }
        if (currentSection === '인사' && !decoratedOnce) {
          decoratedOnce = true;
        }
        writeParagraph(trimmed, { gapAfter: 5 });
      }

      // 마무리 면책 문구 (마지막 페이지 본문 아래)
      ensure(30);
      doc.y += 10;
      if (doc.y + 30 > CONTENT_BOTTOM) doc.addPage();
      doc.save();
      doc.moveTo(MARGIN_X, doc.y).lineTo(PAGE_W - MARGIN_X, doc.y).lineWidth(0.6).strokeColor(C.goldSoft).stroke();
      doc.y += 7;
      doc.font('Myeongjo').fontSize(7.8).fillColor(C.muted)
        .text('※ 본 리포트는 참고와 위로를 위한 타로 해석이며, 실제 결과와 다를 수 있습니다. 중요한 결정은 본인의 판단으로 신중히 하시기 바랍니다.', MARGIN_X, doc.y, { width: CONTENT_W, lineGap: 2 });
      if (orderId) {
        doc.y += 8;
        doc.font('Myeongjo').fontSize(7.8).fillColor(C.muted)
          .text(`주문번호 ${orderId}  ·  오주 메시지 타로 (오주소프트)`, MARGIN_X, doc.y, { width: CONTENT_W, align: 'right' });
      }
      doc.restore();

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}
