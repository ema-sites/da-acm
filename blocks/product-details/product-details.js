/**
 * Product page in the old Marketplace layout, on the PDP drop-in.
 *
 * - Summary: a heading row (logo, title from ProductHeader, "by <seller>"), the gallery
 *   (ProductGallery) and a buy box: Edition and store version selects, Product / Total price,
 *   Add to cart and Contact Vendor.
 * - Details: a sticky "Contents" list and the sections Overview (ProductDescription), Technical
 *   Specifications, Quality Report, Release Notes, Support, Q & A and Reviews.
 *
 * Catalog Service has no product options for editions or store versions: they are product
 * attributes (ext_all_editions, ext_compatibility_m2_*, ext_m2_*_price), so the selects and the
 * per-edition price are this block's own (named gap). Quality Report and Support copy are
 * authored in the template page, after this block (`quality-report`, `support` sections).
 * Q & A and Reviews are the old site's Bazaarvoice widgets. Catalog data only: the old page's
 * screenshot gallery, documentation, license and policy links aren't in the catalog.
 */
import {
  InLineAlert,
  Icon,
  Button,
  provider as UI,
} from '@dropins/tools/components.js';
import { h } from '@dropins/tools/preact.js';
import { events } from '@dropins/tools/event-bus.js';
import { tryRenderAemAssetsImage } from '@dropins/tools/lib/aem/assets.js';
import * as pdpApi from '@dropins/storefront-pdp/api.js';
import { render as pdpRendered } from '@dropins/storefront-pdp/render.js';

// Containers
import ProductHeader from '@dropins/storefront-pdp/containers/ProductHeader.js';
import ProductDescription from '@dropins/storefront-pdp/containers/ProductDescription.js';
import ProductGallery from '@dropins/storefront-pdp/containers/ProductGallery.js';

// Libs
import { loadScript } from '../../scripts/aem.js';
import { rootLink, fetchPlaceholders } from '../../scripts/commerce.js';
import { resolveMarketplaceProduct } from '../../scripts/marketplace-product.js';
import { getPartnerContact } from '../../scripts/partner-profiles.js';
import { loadFragment } from '../fragment/fragment.js';

// Initializers
import '../../scripts/initializers/pdp.js';
import '../../scripts/initializers/cart.js';

// Authored payment-security notice, shown on products in Payments & Security.
const PAYMENT_NOTICE_FRAGMENT = '/fragments/payment-security-notice';

// Editions, in the old select's order: label, catalog suffix (prices, compatibility), short label
const EDITIONS = [
  {
    label: 'Adobe Commerce (cloud)', key: 'ece', price: 'ext_m2_cloud_price', store: 'Adobe Commerce',
  },
  {
    label: 'Adobe Commerce (on-prem)', key: 'ee', price: 'ext_m2_enterprise_price', store: 'Adobe Commerce',
  },
  {
    label: 'Magento Open Source', key: 'ce', price: 'ext_m2_community_price', store: 'Magento Open Source',
  },
];

// Bazaarvoice (Q & A and Reviews), as on the old site: client magentov2, zone main_site
const BV_SCRIPT = 'https://apps.bazaarvoice.com/deployments/magentov2/main_site/production/en_US/bv.js';

/** Bazaarvoice product ID: the SKU, other characters as _bv<code>_ ("/" -> _bv47_) */
const bvProductId = (sku) => String(sku).replace(/[^A-Za-z0-9_-]/g, (c) => `_bv${c.charCodeAt(0)}_`);

// Store versions the old site no longer offered in the select (shown as "obsolete")
const OBSOLETE_VERSION = (v) => parseFloat(v) < 2.4;

const SECTIONS = [
  { id: 'overview', title: 'Overview' },
  { id: 'technical-specifications', title: 'Technical Specifications' },
  { id: 'quality-report', title: 'Quality Report' },
  { id: 'release-notes', title: 'Release Notes' },
  { id: 'support', title: 'Support' },
  { id: 'qa', title: 'Q & A' },
  { id: 'reviews', title: 'Reviews' },
];

const el = (tag, attrs = {}, ...children) => {
  const node = document.createElement(tag);
  Object.entries(attrs).forEach(([k, v]) => {
    if (v === undefined || v === null || v === false) return;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else node.setAttribute(k, v === true ? '' : v);
  });
  node.append(...children.filter((c) => c !== null && c !== undefined));
  return node;
};

const attribute = (product, id) => product?.attributes?.find((a) => a.id === id)?.value ?? '';
const list = (value) => String(value || '').split(',').map((s) => s.trim()).filter(Boolean);

/** Loads a fragment; the local preview serves content under /content. */
async function loadLocalFragment(path) {
  const fragment = await loadFragment(path);
  if (fragment || window.location.hostname !== 'localhost') return fragment;
  return loadFragment(`/content${path}`);
}

/** Release notes, newest first: [{ version, date, compat: { ce, ee, ece }, stability, content }] */
function releaseNotes(product) {
  let notes = {};
  try {
    notes = JSON.parse(attribute(product, 'ext_all_release_notes') || '{}');
  } catch (e) {
    notes = {};
  }
  const cmp = (a, b) => b.localeCompare(a, undefined, { numeric: true });
  return Object.keys(notes).sort(cmp).map((version) => {
    const n = notes[version] || {};
    return {
      version,
      date: n.updated_at ? new Date(n.updated_at.replace(' ', 'T')) : null,
      compat: {
        ce: n.compatibility_ce || [],
        ee: n.compatibility_ee || [],
        ece: n.compatibility_ece || [],
      },
      stability: n.stability || '',
      content: n.content || '',
    };
  });
}

/** Editions this product is sold for, with price and supported store versions. */
function editionsOf(product) {
  const offered = list(attribute(product, 'ext_all_editions'));
  return EDITIONS.filter((e) => offered.includes(e.label)).map((e) => ({
    ...e,
    price: parseFloat(attribute(product, e.price)) || 0,
    versions: list(attribute(product, `ext_compatibility_m2_${e.key}`)),
  }));
}

const formatDate = (date) => (date && !Number.isNaN(date.getTime())
  ? `${date.getDate()} ${date.toLocaleString('en-US', { month: 'long' })}, ${date.getFullYear()}`
  : '');

function formatPrice(amount, currency = 'USD') {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount);
}

/** Section shell: heading with "Back to top", and a body. */
function section({ id, title }) {
  const back = el('a', { class: 'pdp-section__back', href: '#top', text: 'Back to top' });
  back.addEventListener('click', (e) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  const body = el('div', { class: 'pdp-section__body' });
  const node = el(
    'section',
    { class: `pdp-section pdp-section--${id}`, id },
    el('div', { class: 'pdp-section__head' }, el('h3', { text: title }), back),
    body,
  );
  return { node, body };
}

/** A column of "heading / value" pairs (source .technical-specs-section). */
function specColumn(entries) {
  const col = el('div', { class: 'pdp-specs__column' });
  entries.filter(Boolean).forEach(({ title, values }) => {
    const items = values.filter(Boolean);
    if (!items.length) return;
    col.append(el('h4', { text: title }));
    items.forEach((v) => col.append(el('p', {}, v)));
  });
  return col;
}

const link = (href, text) => (href ? el('a', { href, text }) : null);

function technicalSpecs(product, contact, sellerName) {
  const notes = releaseNotes(product);
  const latest = notes[0];
  const compat = editionsOf(product).map((e) => {
    if (!e.versions.length) return null;
    const label = e.versions
      .map((v) => `${v} (${OBSOLETE_VERSION(v) ? 'obsolete' : 'current'})`).join(', ');
    return el('span', {}, el('b', { text: `${e.label}:` }), ` ${label}`);
  });
  const specs = el('div', { class: 'pdp-specs' });
  specs.append(
    specColumn([
      { title: 'Seller profile', values: [contact.path ? link(rootLink(contact.path), sellerName) : sellerName] },
      { title: 'Seller contact', values: [contact.email ? link(`mailto:${contact.email}`, 'E-mail') : null] },
      { title: 'Current Version', values: [latest?.version] },
      { title: 'Adobe Commerce platform compatibility', values: compat },
    ]),
    specColumn([
      { title: 'Type', values: [latest?.stability] },
      { title: 'Updated', values: [formatDate(latest?.date)] },
      { title: 'Categories', values: [list(attribute(product, 'ext_category_mapping')).join(', ')] },
    ]),
  );
  return specs;
}

function releaseNotesList(product) {
  const wrap = el('div', { class: 'pdp-release-notes' });
  releaseNotes(product).forEach((n) => {
    const items = el('ul');
    EDITIONS.forEach((e) => {
      const versions = n.compat[e.key];
      if (!versions?.length) return;
      items.append(el('li', {}, el('b', { text: `Compatible with ${e.label} :` }), ` ${versions.join(' ')}`));
    });
    if (n.stability) items.append(el('li', {}, el('b', { text: 'Stability:' }), ` ${n.stability}`));
    if (n.content) {
      items.append(el('li', {}, el('b', { text: 'Description:' }), el('p', { text: n.content })));
    }
    wrap.append(el('h4', { text: `${n.version}:` }), items);
  });
  return wrap;
}

/** Moves an authored section of the template page (by its first heading text) into a body. */
function adoptAuthored(block, title, body) {
  const main = block.closest('main');
  const sectionEl = [...(main?.querySelectorAll(':scope > .section') || [])]
    .find((s) => s !== block.closest('.section')
      && [...s.querySelectorAll('h2, h3')].some((hd) => hd.textContent.trim().toLowerCase() === title.toLowerCase()));
  if (!sectionEl) return false;
  const wrapper = sectionEl.querySelector('.default-content-wrapper') || sectionEl;
  wrapper.querySelector('h2, h3')?.remove();
  body.append(...wrapper.childNodes);
  sectionEl.remove();
  return true;
}

function imageSlotConfig(ctx) {
  const { data, defaultImageProps } = ctx;
  return {
    alias: data.sku,
    imageProps: defaultImageProps,
    params: { width: defaultImageProps.width, height: defaultImageProps.height },
  };
}

export default async function decorate(block) {
  const labels = await fetchPlaceholders();
  const sections = SECTIONS.map((s) => ({ ...s, ...section(s) }));
  const byId = Object.fromEntries(sections.map((s) => [s.id, s]));

  // Layout
  const $alert = el('div', { class: 'product-details__alert' });
  const $logo = el('div', { class: 'pdp-heading__logo' });
  const $header = el('div', { class: 'product-details__header' });
  const $seller = el('p', { class: 'product-details__seller' });
  // Gallery: thumbnails on wide screens, dots on small screens (as on the old site)
  const $gallery = el('div', { class: 'product-details__gallery product-details__gallery--wide' });
  const $galleryMobile = el('div', { class: 'product-details__gallery product-details__gallery--small' });
  const $edition = el('select', { id: 'pdp-edition', name: 'edition' });
  const $version = el('select', { id: 'pdp-version', name: 'store-version' });
  const $versionError = el('div', { class: 'pdp-buy__error', role: 'alert', hidden: true });
  const $productPrice = el('span', { class: 'pdp-buy__price' });
  const $totalPrice = el('span', { class: 'pdp-buy__total' });
  const $addToCart = el('div', { class: 'pdp-buy__cart' });
  const $addToCartStatus = el('div', { class: 'product-details__add-to-cart-status', role: 'status', 'aria-live': 'polite' });
  const $contact = el('a', { class: 'pdp-buy__contact', text: 'Contact Vendor', target: '_blank' });
  const $contents = el('ul');
  sections.forEach(({ id, title }) => {
    const a = el('a', { href: `#${id}`, text: title });
    a.addEventListener('click', (e) => {
      e.preventDefault();
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
      window.history.replaceState(null, '', `#${id}`);
    });
    $contents.append(el('li', {}, a));
  });

  const summary = el(
    'div',
    { class: 'pdp-summary' },
    el(
      'div',
      { class: 'pdp-summary__media' },
      el('div', { class: 'pdp-heading' }, $logo, el('div', { class: 'pdp-heading__text' }, $header, $seller)),
      $gallery,
      $galleryMobile,
    ),
    el(
      'div',
      { class: 'pdp-buy' },
      el('div', { class: 'pdp-buy__field pdp-buy__field--edition' }, el('label', { for: 'pdp-edition', text: 'Edition' }), $edition),
      el('div', { class: 'pdp-buy__field pdp-buy__field--version' }, el('label', { for: 'pdp-version', text: 'Your store version' }), $version, $versionError),
      el(
        'div',
        { class: 'pdp-buy__prices' },
        el('div', { class: 'pdp-buy__row' }, el('strong', { text: 'PRODUCT' }), $productPrice),
        el('div', { class: 'pdp-buy__row pdp-buy__row--total' }, el('strong', { text: 'TOTAL:' }), $totalPrice),
      ),
      $addToCart,
      $addToCartStatus,
      $contact,
    ),
  );
  const details = el(
    'div',
    { class: 'pdp-details' },
    el('nav', { class: 'pdp-contents', 'aria-label': 'Contents' }, el('b', { text: 'CONTENTS' }), $contents),
    el('div', { class: 'pdp-sections' }, ...sections.map((s) => s.node)),
  );
  block.replaceChildren($alert, summary, details);

  // Authored template copy (Quality Report, Support) and the support link
  // Quality Report: heading / result pairs, two per column in the authored order, then the note
  const quality = el('div');
  if (adoptAuthored(block, 'Quality Report', quality)) {
    const pairs = [];
    const notes = [];
    [...quality.children].forEach((node) => {
      if (/^H[2-6]$/.test(node.tagName)) pairs.push({ title: node.textContent.trim(), values: [] });
      else if (pairs.length && !pairs[pairs.length - 1].values.length) {
        pairs[pairs.length - 1].values.push(...node.childNodes);
      } else notes.push(node);
    });
    const perColumn = Math.ceil(pairs.length / 3);
    for (let i = 0; i < pairs.length; i += perColumn) {
      byId['quality-report'].body.append(specColumn(pairs.slice(i, i + perColumn).map((p) => ({
        title: p.title,
        values: [el('span', {}, ...p.values)],
      }))));
    }
    byId['quality-report'].body.append(...notes);
  }
  adoptAuthored(block, 'Support', byId.support.body);
  const $supportLink = el('a', { class: 'pdp-support__contact', text: 'Contact Vendor' });
  byId.support.body.append(el('p', {}, $supportLink));

  // Marketplace rules (as on the old site): delisted products can't be added to the cart, and
  // products in Payments & Security show the payment-security notice.
  const marketplaceProduct = await resolveMarketplaceProduct();
  if (marketplaceProduct?.delisted) block.classList.add('product-details--delisted');
  if (marketplaceProduct?.inPaymentsCategory) {
    loadLocalFragment(PAYMENT_NOTICE_FRAGMENT).then((notice) => {
      if (!notice) return;
      const $notice = el('div', { class: 'product-details__notice' });
      $notice.append(...notice.childNodes);
      block.prepend($notice);
    }).catch((error) => {
      // eslint-disable-next-line no-console
      console.error('Payment-security notice failed to load', error);
    });
  }

  // Containers
  const gallerySlots = {
    CarouselThumbnail: (ctx) => {
      if (ctx.mediaType === 'image') {
        tryRenderAemAssetsImage(ctx, { ...imageSlotConfig(ctx), wrapper: document.createElement('span') });
      }
    },
    CarouselMainImage: (ctx) => {
      if (ctx.mediaType === 'image') tryRenderAemAssetsImage(ctx, { ...imageSlotConfig(ctx) });
    },
  };
  await Promise.all([
    pdpRendered.render(ProductHeader, { hideSku: true })($header),
    ...[['thumbnailsRow', $gallery], ['dots', $galleryMobile]].map(([controls, target]) => (
      pdpRendered.render(ProductGallery, {
        controls,
        arrows: controls === 'thumbnailsRow',
        peak: false,
        gap: 'small',
        loop: false,
        videos: true,
        imageParams: { width: 750, height: 360, fit: 'bounds' },
        thumbnailParams: { width: 142, height: 80, fit: 'bounds' },
        slots: gallerySlots,
      })(target))),
    pdpRendered.render(ProductDescription, {})(byId.overview.body),
  ]);

  // Buy box: Edition and store version (catalog attributes), price per edition
  let product = null;
  let editions = [];
  const current = () => editions[$edition.selectedIndex] || editions[0];
  const renderVersions = () => {
    const edition = current();
    $version.replaceChildren(el('option', { value: '', text: `Choose ${edition?.store || 'Adobe Commerce'} Store version` }));
    (edition?.versions || []).filter((v) => !OBSOLETE_VERSION(v)).forEach((v) => {
      $version.append(el('option', { value: v, text: `${v} (${edition.label})` }));
    });
    const currency = product?.prices?.final?.currency || 'USD';
    const price = edition ? edition.price : (product?.prices?.final?.amount || 0);
    $productPrice.textContent = formatPrice(price, currency);
    $totalPrice.textContent = formatPrice(price, currency);
    $versionError.hidden = true;
  };
  $edition.addEventListener('change', renderVersions);
  $version.addEventListener('change', () => { $versionError.hidden = true; });

  // Add to cart
  let inlineAlert = null;
  const addToCart = await UI.render(Button, {
    children: labels.Global?.AddProductToCart || 'Add to cart',
    onClick: async () => {
      if (!$version.value) {
        $versionError.textContent = 'This is a required field.';
        $versionError.hidden = false;
        $version.focus();
        return;
      }
      const busy = labels.Global?.AddingToCart || 'Adding to Cart';
      try {
        addToCart.setProps((prev) => ({ ...prev, children: busy, disabled: true }));
        $addToCartStatus.textContent = busy;
        if (pdpApi.isProductConfigurationValid()) {
          const { addProductsToCart } = await import('@dropins/storefront-cart/api.js');
          await addProductsToCart([{ ...pdpApi.getProductConfigurationValues() }]);
        }
        inlineAlert?.remove();
      } catch (error) {
        inlineAlert = await UI.render(InLineAlert, {
          heading: 'Error',
          description: error.message,
          icon: h(Icon, { source: 'Warning' }),
          'aria-live': 'assertive',
          role: 'alert',
          onDismiss: () => inlineAlert.remove(),
        })($alert);
        $alert.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } finally {
        addToCart.setProps((prev) => ({
          ...prev,
          children: labels.Global?.AddProductToCart || 'Add to cart',
          disabled: product?.inStock === false,
        }));
        $addToCartStatus.textContent = '';
      }
    },
  })($addToCart);

  // Product data: title, logo, seller, buy box and the data-driven sections
  events.on('pdp/data', async (data) => {
    if (!data?.sku) return;
    product = data;
    if (data.name) document.title = data.name.replace(/\s+/g, ' ');

    const image = data.images?.[0]?.url;
    $logo.replaceChildren(image
      ? el('img', {
        src: `${image.replace(/^\/\//, 'https://')}?width=62&height=62`, alt: '', width: 62, height: 62,
      })
      : '');

    editions = editionsOf(data);
    $edition.replaceChildren(...editions.map((e) => el('option', { value: e.key, text: e.label })));
    renderVersions();
    addToCart.setProps((prev) => ({ ...prev, disabled: data.inStock === false }));

    const sellerName = attribute(data, 'ext_developer_name');
    const contact = await getPartnerContact(attribute(data, 'ext_developer_id'));
    $seller.replaceChildren();
    if (sellerName) {
      $seller.append('by ', contact.path ? link(rootLink(contact.path), sellerName) : sellerName);
    }
    const mailto = contact.email ? `mailto:${contact.email}` : null;
    [$contact, $supportLink].forEach((a) => {
      if (mailto) a.href = mailto; else a.removeAttribute('href');
    });

    byId['technical-specifications'].body.replaceChildren(technicalSpecs(data, contact, sellerName));

    // Q & A and Reviews: Bazaarvoice fills these containers
    const bvId = bvProductId(data.sku);
    // Until Bazaarvoice renders (it must allow the site's domains), Q & A shows the old empty
    // state's button; the stylesheet hides it once the widget has content.
    byId.qa.body.replaceChildren(
      el('div', { 'data-bv-show': 'questions', 'data-bv-product-id': bvId }),
      el('p', { class: 'pdp-qa__placeholder' }, el('button', {
        class: 'pdp-qa__ask', type: 'button', text: 'Be the first to ask a question', disabled: true,
      })),
    );
    byId.reviews.body.replaceChildren(el('div', { 'data-bv-show': 'reviews', 'data-bv-product-id': bvId }));
    loadScript(BV_SCRIPT, { async: '' }).catch((error) => {
      // eslint-disable-next-line no-console
      console.warn('Bazaarvoice failed to load', error);
    });
    byId['release-notes'].body.replaceChildren(releaseNotesList(data));
  }, { eager: true });

  events.on('commerce/customer-context', async () => {
    if (!product?.sku) return;
    const refreshed = await pdpApi.fetchProductData(product.sku);
    if (refreshed) events.emit('pdp/data', refreshed);
  });
}
