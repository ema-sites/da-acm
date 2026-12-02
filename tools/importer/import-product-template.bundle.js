/* eslint-disable */
var CustomImportScript = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // tools/importer/import-product-template.js
  var import_product_template_exports = {};
  __export(import_product_template_exports, {
    default: () => import_product_template_default
  });
  function boxOf(document, id) {
    var _a, _b;
    return (_b = (_a = document.getElementById(id)) == null ? void 0 : _a.closest(".product-data__item")) == null ? void 0 : _b.querySelector(".box");
  }
  function qualityReport(document) {
    const box = boxOf(document, "product.info.details.quality_report");
    if (!box) return null;
    const section = document.createElement("div");
    const h2 = document.createElement("h2");
    h2.textContent = "Quality Report";
    section.append(h2);
    box.querySelectorAll(".technical-specs-section").forEach((col) => {
      col.querySelectorAll("h3").forEach((h) => {
        var _a, _b;
        const h3 = document.createElement("h3");
        h3.textContent = h.textContent.replace(/\s+/g, " ").trim();
        const source = (_a = h.nextElementSibling) == null ? void 0 : _a.querySelector("a");
        const p = document.createElement("p");
        if (source) {
          const a = document.createElement("a");
          a.href = source.getAttribute("href");
          a.textContent = source.textContent.replace(/\s+/g, " ").trim();
          p.append(a);
        } else {
          p.textContent = (((_b = h.nextElementSibling) == null ? void 0 : _b.textContent) || "").replace(/\s+/g, " ").trim();
        }
        section.append(h3, p);
      });
    });
    [...box.querySelectorAll("p")].filter((c) => !c.closest(".technical-specs-section")).forEach((note) => {
      const p = document.createElement("p");
      p.textContent = note.textContent.replace(/\s+/g, " ").trim();
      if (p.textContent) section.append(p);
    });
    return section;
  }
  function support(document) {
    var _a;
    const head = [...document.querySelectorAll(".product-data__item .box-head h3")].find((h) => h.textContent.trim() === "Support");
    const box = (_a = head == null ? void 0 : head.closest(".product-data__item")) == null ? void 0 : _a.querySelector(".box");
    if (!box) return null;
    const section = document.createElement("div");
    const h2 = document.createElement("h2");
    h2.textContent = "Support";
    section.append(h2);
    box.querySelectorAll("p").forEach((para) => {
      if (para.querySelector("a")) return;
      const p = document.createElement("p");
      p.textContent = para.textContent.replace(/\s+/g, " ").trim();
      if (p.textContent) section.append(p);
    });
    return section;
  }
  var import_product_template_default = {
    transform: ({ document }) => {
      const quality = qualityReport(document);
      const supportCopy = support(document);
      const main = document.body;
      main.innerHTML = "";
      const blockSection = document.createElement("div");
      blockSection.append(WebImporter.DOMUtils.createTable([["Product Details"], ["defaultSku", ""]], document));
      main.append(blockSection);
      [quality, supportCopy].filter(Boolean).forEach((s) => {
        main.append(document.createElement("hr"), s);
      });
      return [{ element: main, path: "/products/default", report: { template: "product-template" } }];
    }
  };
  return __toCommonJS(import_product_template_exports);
})();
