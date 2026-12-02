/* eslint-disable */
/* global WebImporter */

/**
 * Product page template (/products/default): the product-details block, then the copy every old
 * product page shared, read from one source product page:
 * - Quality Report: the six tests (heading + linked result) and the note under them, in the
 *   source's column order;
 * - Support: the paragraph above the Contact Vendor link (the link itself is the block's, it
 *   mails the product's seller).
 * Product data comes from Catalog Service at runtime. Run on a single product URL.
 */
function boxOf(document, id) {
  return document.getElementById(id)?.closest('.product-data__item')?.querySelector('.box');
}

function qualityReport(document) {
  const box = boxOf(document, 'product.info.details.quality_report');
  if (!box) return null;
  const section = document.createElement('div');
  const h2 = document.createElement('h2');
  h2.textContent = 'Quality Report';
  section.append(h2);
  box.querySelectorAll('.technical-specs-section').forEach((col) => {
    col.querySelectorAll('h3').forEach((h) => {
      const h3 = document.createElement('h3');
      h3.textContent = h.textContent.replace(/\s+/g, ' ').trim();
      const source = h.nextElementSibling?.querySelector('a');
      const p = document.createElement('p');
      if (source) {
        const a = document.createElement('a');
        a.href = source.getAttribute('href');
        a.textContent = source.textContent.replace(/\s+/g, ' ').trim();
        p.append(a);
      } else {
        p.textContent = (h.nextElementSibling?.textContent || '').replace(/\s+/g, ' ').trim();
      }
      section.append(h3, p);
    });
  });
  // the note under the tests: paragraphs outside the columns
  [...box.querySelectorAll('p')].filter((c) => !c.closest('.technical-specs-section')).forEach((note) => {
    const p = document.createElement('p');
    p.textContent = note.textContent.replace(/\s+/g, ' ').trim();
    if (p.textContent) section.append(p);
  });
  return section;
}

function support(document) {
  const head = [...document.querySelectorAll('.product-data__item .box-head h3')]
    .find((h) => h.textContent.trim() === 'Support');
  const box = head?.closest('.product-data__item')?.querySelector('.box');
  if (!box) return null;
  const section = document.createElement('div');
  const h2 = document.createElement('h2');
  h2.textContent = 'Support';
  section.append(h2);
  box.querySelectorAll('p').forEach((para) => {
    if (para.querySelector('a')) return; // the Contact Vendor link is the block's
    const p = document.createElement('p');
    p.textContent = para.textContent.replace(/\s+/g, ' ').trim();
    if (p.textContent) section.append(p);
  });
  return section;
}

export default {
  transform: ({ document }) => {
    const quality = qualityReport(document);
    const supportCopy = support(document);
    const main = document.body;
    main.innerHTML = '';
    const blockSection = document.createElement('div');
    blockSection.append(WebImporter.DOMUtils.createTable([['Product Details'], ['defaultSku', '']], document));
    main.append(blockSection);
    [quality, supportCopy].filter(Boolean).forEach((s) => {
      main.append(document.createElement('hr'), s);
    });
    return [{ element: main, path: '/products/default', report: { template: 'product-template' } }];
  },
};
