(function () {
  "use strict";

  var BADGE_ATTR = "data-ppc-badge";
  var CLEANUP_ATTR = "data-ppc-cleaned";

  // =========================================================================
  // Default settings
  // =========================================================================

  var DEFAULTS = {
    hideMoreBuying: true,
    hideSocialProof: true,
    hideClimateBadge: true,
    hideCoupons: false,
    hideSponsoredBanners: false,
    hideCarousels: true,
    hideDealBadges: false,
  };

  var TOGGLE_DEFS = [
    { key: "hideMoreBuying", label: "More Buying Choices", cls: "ppc-hide-more-buying" },
    { key: "hideSocialProof", label: '"Bought in past month"', cls: "ppc-hide-social-proof" },
    { key: "hideClimateBadge", label: "Climate Pledge badge", cls: "ppc-hide-climate-badge" },
    { key: "hideCoupons", label: "Coupon badges", cls: "ppc-hide-coupons" },
    { key: "hideSponsoredBanners", label: "Sponsored banners & video ads", cls: "ppc-hide-sponsored-banners" },
    { key: "hideCarousels", label: "Recommendation carousels", cls: "ppc-hide-carousels" },
    { key: "hideDealBadges", label: "Deal badges", cls: "ppc-hide-deal-badges" },
  ];

  var currentSettings = null;

  // =========================================================================
  // Count extraction
  // =========================================================================

  var EXPLICIT_COUNT_PATTERNS = [
    /(\d+)\s*[-]?\s*(?:pack|packs|pk)\b/,
    /(\d+)\s*[-]?\s*(?:count|counts|ct)\b/,
    /(\d+)\s*[-]?\s*(?:pieces?|pcs?|pc)\b/,
    /(\d+)\s*[-]?\s*(?:sets?)\b/,
    /(\d+)\s*[-]?\s*(?:units?)\b/,
    /(\d+)\s*[-]?\s*(?:pairs?|pr)\b/,
  ];

  var X_OF_N_PATTERN =
    /(?:pack|set|box|bag|case|bundle|carton|package|lot|assortment|collection|kit|roll|sleeve|tray|crate|jar|container)s?\s+of\s+(\d+)/;

  var ITEM_NOUN_PATTERN = new RegExp(
    "(\\d+)\\s*[-]?\\s*(" +
      "rolls?|bars?|bags?|bottles?|cans?|cups?|plates?|bowls?|napkins?|" +
      "forks?|spoons?|knives|straws?|toothpicks?|skewers?|trays?|lids?|" +
      "wipes?|sponges?|cloths?|towels?|rags?|gloves?|mops?|" +
      "pens?|pencils?|markers?|crayons?|erasers?|folders?|binders?|" +
      "envelopes?|labels?|stickers?|stamps?|clips?|pins?|staples?|" +
      "tabs?|dividers?|notebooks?|bookmarks?|" +
      "diapers?|liners?|pads?|tampons?|swabs?|bandages?|masks?|" +
      "razors?|blades?|flossers?|picks?|combs?|brushes?|" +
      "capsules?|tablets?|pills?|softgels?|gummies?|lozenges?|" +
      "patches?|caplets?|chewables?|suppositories?|" +
      "batteries|bulbs?|fuses?|leds?|cables?|adapters?|connectors?|" +
      "cartridges?|refills?|" +
      "screws?|bolts?|nuts?|washers?|nails?|hooks?|ties?|anchors?|" +
      "clamps?|brackets?|fasteners?|rivets?|fittings?|gaskets?|" +
      "springs?|grommets?|eyelets?|magnets?|dowels?|hinges?|latches?|" +
      "boxes|mailers?|pouches?|tubes?|vials?|jars?|tubs?|tins?|" +
      "wraps?|sleeves?|covers?|caps?|" +
      "beads?|buttons?|charms?|sequins?|gems?|stones?|crystals?|" +
      "pearls?|balloons?|candles?|ribbons?|bows?|" +
      "filters?|sachets?|packets?|sticks?|strips?|bands?|rings?|" +
      "tags?|coasters?|mats?|holders?|sheets?|pods?|corks?|stoppers?|" +
      "spools?" +
      ")\\b"
  );

  var QTY_PATTERN = /(?:qty|quantity)\s*:?\s*(\d+)/;
  var PAREN_COUNT_PATTERN =
    /\((\d+)\s*(?:count|pack|ct|pk|pieces?|pcs?|pc|units?|pairs?)\)/;
  var PAREN_X_OF_PATTERN =
    /\((?:pack|set|box|case|bundle|bag)s?\s+of\s+(\d+)\)/;
  var PER_PATTERN =
    /(\d+)\s+per\s+(?:pack|box|bag|case|set|roll|carton|order)\b/;
  var SLASH_PATTERN = /(\d+)\s*\/\s*(?:pack|box|bag|case|set)\b/;
  var TOTAL_PATTERN = /(\d+)\s+total\b/;

  var MULTIPLY_WITH_WORD_PATTERN =
    /(\d+)\s*[x\u00d7]\s*(\d+)\s*[-]?\s*(?:pack|packs|pk|count|counts|ct|pieces?|pcs?|pc)\b/i;
  var MULTIPLY_PATTERN = /(\d+)\s*[x\u00d7]\s*(\d+)/i;
  var DIMENSION_PATTERN =
    /\d+\.?\d*\s*[x\u00d7]\s*\d+\.?\d*\s*[x\u00d7]\s*\d/i;
  var DECIMAL_MULTIPLY_PATTERN =
    /\d+\.\d+\s*[x\u00d7]\s*\d|\d+\s*[x\u00d7]\s*\d+\.\d+/i;
  var THREAD_COUNT_PATTERN = /thread\s*count/i;

  function isValidCount(n) {
    return Number.isFinite(n) && n > 1 && n <= 10000;
  }

  function tryMatch(text, pattern) {
    var m = text.match(pattern);
    if (!m) return null;
    var n = parseInt(m[1], 10);
    return isValidCount(n) ? n : null;
  }

  function extractCount(title) {
    var t = title.toLowerCase().trim();

    var mw = t.match(MULTIPLY_WITH_WORD_PATTERN);
    if (mw) {
      var product = parseInt(mw[1], 10) * parseInt(mw[2], 10);
      if (isValidCount(product)) return product;
    }

    for (var i = 0; i < EXPLICIT_COUNT_PATTERNS.length; i++) {
      var pattern = EXPLICIT_COUNT_PATTERNS[i];
      if (pattern.source.includes("count") && THREAD_COUNT_PATTERN.test(t)) {
        var cleaned = t.replace(THREAD_COUNT_PATTERN, "");
        var result = tryMatch(cleaned, pattern);
        if (result) return result;
        continue;
      }
      var result2 = tryMatch(t, pattern);
      if (result2) return result2;
    }

    var r;
    r = tryMatch(t, X_OF_N_PATTERN); if (r) return r;
    r = tryMatch(t, ITEM_NOUN_PATTERN); if (r) return r;
    r = tryMatch(t, QTY_PATTERN); if (r) return r;
    r = tryMatch(t, PAREN_COUNT_PATTERN); if (r) return r;
    r = tryMatch(t, PAREN_X_OF_PATTERN); if (r) return r;
    r = tryMatch(t, PER_PATTERN); if (r) return r;
    r = tryMatch(t, SLASH_PATTERN); if (r) return r;
    r = tryMatch(t, TOTAL_PATTERN); if (r) return r;

    if (!DIMENSION_PATTERN.test(t) && !DECIMAL_MULTIPLY_PATTERN.test(t)) {
      var mm = t.match(MULTIPLY_PATTERN);
      if (mm) {
        var a = parseInt(mm[1], 10);
        var b = parseInt(mm[2], 10);
        var prod = a * b;
        if ((a <= 12 || b <= 12) && isValidCount(prod)) return prod;
      }
    }

    return null;
  }

  // =========================================================================
  // Weight extraction (for filament, food, etc.)
  // =========================================================================

  var LB_TO_KG = 0.45359237;

  // Multiplied weight: "4x1kg", "2 Pcs 1kg Spool", "(4x1kg Black)"
  var WEIGHT_MULTIPLY_KG = /(\d+)\s*(?:[x\u00d7]|pcs?|pieces?)\s*(\d+\.?\d*)\s*kg/i;
  var WEIGHT_MULTIPLY_LB = /(\d+)\s*(?:[x\u00d7]|pcs?|pieces?)\s*(\d+\.?\d*)\s*(?:lbs?|pounds?)/i;
  var WEIGHT_MULTIPLY_G = /(\d+)\s*(?:[x\u00d7]|pcs?|pieces?)\s*(\d+\.?\d*)\s*g\b/i;

  // Single weight: "1KG", "2kg", "4.5kg", "500g", "2.2lbs"
  var WEIGHT_KG = /(\d+\.?\d*)\s*kg\b/i;
  var WEIGHT_LB = /(\d+\.?\d*)\s*(?:lbs?|pounds?)\b/i;
  var WEIGHT_G = /(\d+\.?\d*)\s*g\b(?!\s*(?:old|reen|ray|loss|lu|rip|rit))/i;

  function extractWeightKg(title) {
    var t = title.toLowerCase().trim();

    // Try multiplied weight first
    var mkm = t.match(WEIGHT_MULTIPLY_KG);
    if (mkm) {
      var total = parseInt(mkm[1], 10) * parseFloat(mkm[2]);
      if (total > 0 && total <= 1000) return total;
    }

    var mlm = t.match(WEIGHT_MULTIPLY_LB);
    if (mlm) {
      var totalLb = parseInt(mlm[1], 10) * parseFloat(mlm[2]);
      var totalKg = totalLb * LB_TO_KG;
      if (totalKg > 0 && totalKg <= 1000) return totalKg;
    }

    var mgm = t.match(WEIGHT_MULTIPLY_G);
    if (mgm) {
      var totalG = parseInt(mgm[1], 10) * parseFloat(mgm[2]);
      var totalKgG = totalG / 1000;
      if (totalKgG > 0.01 && totalKgG <= 1000) return totalKgG;
    }

    // Single weight — prefer KG, then LB, then grams
    var km = t.match(WEIGHT_KG);
    if (km) {
      var kg = parseFloat(km[1]);
      if (kg > 0 && kg <= 1000) return kg;
    }

    var lm = t.match(WEIGHT_LB);
    if (lm) {
      // Skip if this is inside parentheses showing conversion e.g., "(2.2lbs)"
      // We want the primary weight. If KG was already found, skip lbs.
      // But KG wasn't found (we'd have returned above), so use lbs.
      var lbs = parseFloat(lm[1]);
      var kgFromLb = lbs * LB_TO_KG;
      if (kgFromLb > 0 && kgFromLb <= 1000) return kgFromLb;
    }

    var gm = t.match(WEIGHT_G);
    if (gm) {
      var grams = parseFloat(gm[1]);
      // Only match if > 50g to avoid noise (model numbers etc.)
      if (grams >= 50 && grams <= 100000) return grams / 1000;
    }

    return null;
  }

  // =========================================================================
  // Price extraction
  // =========================================================================

  function parsePriceFromElement(priceEl) {
    var offscreen = priceEl.querySelector("span.a-offscreen");
    if (offscreen) {
      var text = offscreen.textContent.trim();
      var m = text.match(/^([^\d]*)([\d,]+\.?\d*)(.*)$/);
      if (m) {
        return {
          value: parseFloat(m[2].replace(/,/g, "")),
          prefix: m[1].trim() || "$",
          suffix: m[3].trim(),
        };
      }
    }

    var whole = priceEl.querySelector("span.a-price-whole");
    var fraction = priceEl.querySelector("span.a-price-fraction");
    if (whole) {
      var w = whole.textContent.replace(/[^0-9]/g, "");
      var f = fraction ? fraction.textContent.replace(/[^0-9]/g, "") : "00";
      return { value: parseFloat(w + "." + f), prefix: "$", suffix: "" };
    }

    return null;
  }

  function extractPrice(card) {
    // Get the regular (non-strikethrough) price
    var priceContainer = card.querySelector("span.a-price:not(.a-text-price)");
    if (!priceContainer) return null;

    var basePrice = parsePriceFromElement(priceContainer);
    if (!basePrice) return null;

    // Check for coupon price — use it if found (it's the effective price)
    var couponPrice = extractCouponPrice(card, basePrice);
    return couponPrice || basePrice;
  }

  function extractCouponPrice(card, basePrice) {
    var allSpans = card.querySelectorAll("span");

    for (var i = 0; i < allSpans.length; i++) {
      var txt = allSpans[i].textContent.trim();

      // "Coupon price $11.69" — find the price element nearby
      if (/coupon\s+price/i.test(txt) && !/save|clip/i.test(txt)) {
        var parent = allSpans[i].closest(".a-row") ||
          allSpans[i].closest(".a-section") ||
          allSpans[i].parentElement;
        if (parent) {
          var priceEl = parent.querySelector("span.a-price");
          if (priceEl) {
            var parsed = parsePriceFromElement(priceEl);
            if (parsed && parsed.value > 0 && parsed.value < basePrice.value) {
              return parsed;
            }
          }
          // Inline text fallback: "Coupon price $11.69"
          var inlineMatch = parent.textContent.match(/coupon\s+price\s*\$?([\d,]+\.?\d*)/i);
          if (inlineMatch) {
            var val = parseFloat(inlineMatch[1].replace(/,/g, ""));
            if (val > 0 && val < basePrice.value) {
              return { value: val, prefix: basePrice.prefix, suffix: basePrice.suffix };
            }
          }
        }
      }

      // "Save X% with coupon"
      var pctMatch = txt.match(/save\s+(\d+)\s*%\s+with\s+coupon/i);
      if (pctMatch) {
        var pct = parseInt(pctMatch[1], 10);
        if (pct > 0 && pct < 100) {
          var discounted = basePrice.value * (1 - pct / 100);
          return { value: discounted, prefix: basePrice.prefix, suffix: basePrice.suffix };
        }
      }

      // "Save $X.XX with coupon"
      var dollarMatch = txt.match(/save\s+\$([\d,]+\.?\d*)\s+with\s+coupon/i);
      if (dollarMatch) {
        var discount = parseFloat(dollarMatch[1].replace(/,/g, ""));
        if (discount > 0 && discount < basePrice.value) {
          var after = basePrice.value - discount;
          return { value: after, prefix: basePrice.prefix, suffix: basePrice.suffix };
        }
      }
    }

    return null;
  }

  // =========================================================================
  // Hide Amazon's original per-unit text (/count, /ounce, /oz, etc.)
  // =========================================================================

  // Matches "/ounce)", "/count)", "/oz)" etc. in direct text nodes
  var PER_UNIT_SUFFIX_RE = /\/\s*(?:count|unit|each|ea|ct|item|ounce|oz|fl\.?\s*oz|pound|lb|gram|kg|ml|liter|l|quart|gallon|sheet|foot|ft|yard|sq\s*ft|piece)\s*\)/i;
  // Full pattern for leaf spans
  var PER_UNIT_RE = /\(\s*\$[\d,.]+\s*\/\s*(?:count|unit|each|ea|ct|item|ounce|oz|fl\.?\s*oz|pound|lb|gram|kg|ml|liter|l|quart|gallon|sheet|foot|ft|yard|sq\s*ft|piece)\s*\)/i;

  function hideAmazonPerUnit(card) {
    // Strategy 1: Target the real Amazon structure.
    // The per-unit text is a span containing an a-text-price child and
    // direct text nodes like "(" and "/ounce)". Example:
    //   <span class="a-size-base a-color-base">
    //     (<span class="a-price a-text-price">$0.38</span>/ounce)
    //   </span>
    // textContent is "$0.38$0.38/ounce" (doubled), so regex on textContent fails.
    // Instead, check direct text nodes for the "/unit)" suffix.
    var textPrices = card.querySelectorAll("span.a-price.a-text-price");
    for (var i = 0; i < textPrices.length; i++) {
      var parent = textPrices[i].parentElement;
      if (!parent || parent.getAttribute("data-ppc-per-hidden") === "true") continue;
      // Don't touch the main price or the "List:" strikethrough price
      if (parent.closest('[data-a-strike="true"]')) continue;
      if (parent.classList.contains("a-price")) continue;

      // Collect only direct text node content from the parent
      var directText = "";
      for (var j = 0; j < parent.childNodes.length; j++) {
        if (parent.childNodes[j].nodeType === 3) { // TEXT_NODE
          directText += parent.childNodes[j].textContent;
        }
      }

      if (PER_UNIT_SUFFIX_RE.test(directText)) {
        parent.style.display = "none";
        parent.setAttribute("data-ppc-per-hidden", "true");
      }
    }

    // Strategy 2: Fallback for leaf spans with the full pattern (e.g., "($0.38/ounce)")
    var allSpans = card.querySelectorAll("span");
    for (var k = 0; k < allSpans.length; k++) {
      var el = allSpans[k];
      if (el.closest(".a-price")) continue;
      if (el.getAttribute("data-ppc-per-hidden") === "true") continue;
      if (el.children.length > 0) continue;

      if (PER_UNIT_RE.test(el.textContent.trim())) {
        el.style.display = "none";
        el.setAttribute("data-ppc-per-hidden", "true");
      }
    }
  }

  // =========================================================================
  // JS-based cleanup functions
  // =========================================================================

  function cleanupCard(card) {
    if (card.hasAttribute(CLEANUP_ATTR)) return;
    card.setAttribute(CLEANUP_ATTR, "true");

    if (!currentSettings) return;

    // "More Buying Choices"
    if (currentSettings.hideMoreBuying) {
      var allSpans = card.querySelectorAll("span");
      for (var i = 0; i < allSpans.length; i++) {
        var txt = allSpans[i].textContent.trim();
        if (/^more buying choices/i.test(txt)) {
          var section = allSpans[i].closest(".a-section") ||
            allSpans[i].closest(".a-row") ||
            allSpans[i].parentElement;
          if (section && section !== card) {
            section.style.display = "none";
            section.setAttribute("data-ppc-mbc-hidden", "true");
          }
          break;
        }
      }
    }

    // "Bought in past month" / "customers reorder"
    if (currentSettings.hideSocialProof) {
      var spans = card.querySelectorAll("span.a-size-base");
      for (var j = 0; j < spans.length; j++) {
        if (/bought in past|customers reorder/i.test(spans[j].textContent)) {
          var row = spans[j].closest(".a-row") || spans[j].parentElement;
          if (row) {
            row.style.display = "none";
            row.setAttribute("data-ppc-sp-hidden", "true");
          }
        }
      }
    }

    // Climate Pledge / sustainability badges
    // IMPORTANT: only hide the badge row, NOT a parent .a-section (which can be the entire listing)
    if (currentSettings.hideClimateBadge) {
      // Hide by link to climatepledgefriendly — use smallest safe container
      var links = card.querySelectorAll('a[href*="climatepledgefriendly"]');
      for (var k = 0; k < links.length; k++) {
        // Walk up from the link to find the smallest container that doesn't hold the price/title
        var target = links[k].closest(".a-row") || links[k].parentElement;
        // Safety: if this target contains a price or title, scope down further
        if (target && target.querySelector(".a-price, h2")) {
          target = links[k].parentElement;
        }
        if (target && target !== card && !target.querySelector(".a-price:not(.a-text-price)") && !target.querySelector("h2")) {
          target.style.display = "none";
          target.setAttribute("data-ppc-cpf-hidden", "true");
        }
      }

      // Known badge classes — hide the element itself
      var badgeEls = card.querySelectorAll(
        ".puis-clean-energy-badge, .s-climate-pledge-badge, .s-cpf-badge"
      );
      for (var l = 0; l < badgeEls.length; l++) {
        badgeEls[l].style.display = "none";
        badgeEls[l].setAttribute("data-ppc-cpf-hidden", "true");
      }

      // Sustainability / recycled materials text — hide only the row
      var allSpans2 = card.querySelectorAll("span");
      for (var m = 0; m < allSpans2.length; m++) {
        if (/recycled materials/i.test(allSpans2[m].textContent) && allSpans2[m].children.length === 0) {
          var row = allSpans2[m].closest(".a-row") || allSpans2[m].parentElement;
          if (row && row !== card && !row.querySelector(".a-price, h2")) {
            row.style.display = "none";
            row.setAttribute("data-ppc-cpf-hidden", "true");
          }
        }
      }
    }

    // Coupon badges (JS fallback for CSS)
    if (currentSettings.hideCoupons) {
      var couponSpans = card.querySelectorAll("span");
      for (var n = 0; n < couponSpans.length; n++) {
        var cTxt = couponSpans[n].textContent.trim();
        if (/coupon|save\s+\d+%?\s+with|clip\s+coupon|save\s+\$/i.test(cTxt)) {
          // Only hide if this is a coupon-specific element, not a parent container
          var cParent = couponSpans[n].closest(".a-row") || couponSpans[n].parentElement;
          if (cParent && cParent !== card && !cParent.querySelector(".a-price:not(.a-text-price)")) {
            cParent.style.display = "none";
            cParent.setAttribute("data-ppc-coupon-hidden", "true");
          }
        }
      }
    }
  }

  // Re-apply cleanup when settings change (un-hide previously hidden elements)
  function reapplyCleanup() {
    // Un-hide everything first
    var hidden;

    hidden = document.querySelectorAll('[data-ppc-mbc-hidden="true"]');
    for (var i = 0; i < hidden.length; i++) {
      hidden[i].style.display = currentSettings.hideMoreBuying ? "none" : "";
    }

    hidden = document.querySelectorAll('[data-ppc-sp-hidden="true"]');
    for (var j = 0; j < hidden.length; j++) {
      hidden[j].style.display = currentSettings.hideSocialProof ? "none" : "";
    }

    hidden = document.querySelectorAll('[data-ppc-cpf-hidden="true"]');
    for (var k = 0; k < hidden.length; k++) {
      hidden[k].style.display = currentSettings.hideClimateBadge ? "none" : "";
    }

    hidden = document.querySelectorAll('[data-ppc-coupon-hidden="true"]');
    for (var l = 0; l < hidden.length; l++) {
      hidden[l].style.display = currentSettings.hideCoupons ? "none" : "";
    }
  }

  // =========================================================================
  // Badge injection
  // =========================================================================

  function processCard(card) {
    hideAmazonPerUnit(card);
    cleanupCard(card);

    // Inject QuickView trigger on every card with an image
    if (window.__ppcQV && window.__ppcQV.injectTrigger) {
      window.__ppcQV.injectTrigger(card);
    }

    if (card.hasAttribute(BADGE_ATTR)) return;
    card.setAttribute(BADGE_ATTR, "true");

    var titleEl = card.querySelector("h2 a span") || card.querySelector("h2 span");
    if (!titleEl) return;

    var title = titleEl.textContent || "";
    var price = extractPrice(card);
    if (!price || !Number.isFinite(price.value) || price.value <= 0) return;

    // Try count-based first
    var count = extractCount(title);
    if (count) {
      var perUnit = price.value / count;
      injectBadge(card, price.prefix + perUnit.toFixed(2) + "/ea",
        price.prefix + price.value.toFixed(2) + " \u00f7 " + count + " = " + price.prefix + perUnit.toFixed(2) + " each");
      return;
    }

    // Try weight-based
    var weightKg = extractWeightKg(title);
    if (weightKg) {
      var perKg = price.value / weightKg;
      var kgLabel = weightKg >= 1
        ? weightKg.toFixed(1).replace(/\.0$/, "") + "kg"
        : (weightKg * 1000).toFixed(0) + "g";
      injectBadge(card, price.prefix + perKg.toFixed(2) + "/kg",
        price.prefix + price.value.toFixed(2) + " \u00f7 " + kgLabel + " = " + price.prefix + perKg.toFixed(2) + "/kg");
      return;
    }
  }

  function injectBadge(card, text, tooltip) {
    var image = card.querySelector("img.s-image");
    if (!image) return;

    var imageContainer =
      image.closest(".s-image-square-aspect") ||
      image.closest('[data-component-type="s-product-image"]') ||
      image.parentElement;

    if (!imageContainer) return;

    if (getComputedStyle(imageContainer).position === "static") {
      imageContainer.style.position = "relative";
    }

    var badge = document.createElement("div");
    badge.className = "ppc-badge";
    badge.textContent = text;
    badge.title = tooltip;
    imageContainer.appendChild(badge);
  }

  // =========================================================================
  // Settings panel (in-page)
  // =========================================================================

  function createSettingsPanel(settings) {
    var btn = document.createElement("button");
    btn.className = "ppc-settings-btn";
    btn.title = "Amazon Cleanup settings";
    btn.innerHTML =
      '<svg viewBox="0 0 20 20"><path d="M10 13a3 3 0 100-6 3 3 0 000 6z"/>' +
      '<path fill-rule="evenodd" d="M8.94 1.5a1.5 1.5 0 00-1.47 1.2l-.22 1.1a6.53 ' +
      '6.53 0 00-1.53.88l-1.05-.42a1.5 1.5 0 00-1.82.62l-1.06 1.84a1.5 1.5 0 ' +
      '00.35 1.83l.83.68a6.6 6.6 0 000 1.76l-.83.68a1.5 1.5 0 00-.35 1.83l1.06 ' +
      '1.84a1.5 1.5 0 001.82.62l1.05-.42c.46.35.97.64 1.53.88l.22 1.1a1.5 1.5 0 ' +
      '001.47 1.2h2.12a1.5 1.5 0 001.47-1.2l.22-1.1a6.53 6.53 0 001.53-.88l1.05.42a1.5 ' +
      '1.5 0 001.82-.62l1.06-1.84a1.5 1.5 0 00-.35-1.83l-.83-.68a6.6 6.6 0 ' +
      '000-1.76l.83-.68a1.5 1.5 0 00.35-1.83l-1.06-1.84a1.5 1.5 0 00-1.82-.62l-1.05.42a6.53 ' +
      '6.53 0 00-1.53-.88l-.22-1.1a1.5 1.5 0 00-1.47-1.2H8.94zM10 8a2 2 0 100 4 2 2 0 000-4z"/></svg>';

    var panel = document.createElement("div");
    panel.className = "ppc-panel";
    panel.hidden = true;

    var header = document.createElement("div");
    header.className = "ppc-panel-header";
    header.innerHTML =
      '<div class="ppc-panel-title">Amazon Cleanup</div>' +
      '<div class="ppc-panel-subtitle">Toggle elements to show or hide</div>';
    panel.appendChild(header);

    var body = document.createElement("div");
    body.className = "ppc-panel-body";

    for (var i = 0; i < TOGGLE_DEFS.length; i++) {
      (function (def) {
        var row = document.createElement("label");
        row.className = "ppc-toggle-row";

        var label = document.createElement("span");
        label.className = "ppc-toggle-label";
        label.textContent = def.label;

        var sw = document.createElement("span");
        sw.className = "ppc-switch";

        var input = document.createElement("input");
        input.type = "checkbox";
        input.checked = settings[def.key];
        input.setAttribute("data-ppc-key", def.key);

        var track = document.createElement("span");
        track.className = "ppc-switch-track";

        sw.appendChild(input);
        sw.appendChild(track);
        row.appendChild(label);
        row.appendChild(sw);
        body.appendChild(row);

        input.addEventListener("change", function () {
          settings[def.key] = this.checked;
          currentSettings = settings;
          applySettings(settings);
          saveSettings(settings);
        });
      })(TOGGLE_DEFS[i]);
    }

    panel.appendChild(body);

    btn.addEventListener("click", function (e) {
      e.stopPropagation();
      panel.hidden = !panel.hidden;
    });

    document.addEventListener("click", function (e) {
      if (!panel.contains(e.target) && e.target !== btn && !btn.contains(e.target)) {
        panel.hidden = true;
      }
    });

    document.body.appendChild(btn);
    document.body.appendChild(panel);

    // Keep reference so popup changes can sync toggles
    return { panel: panel, inputs: body.querySelectorAll("input[data-ppc-key]") };
  }

  // =========================================================================
  // Apply / save / load settings
  // =========================================================================

  var panelRef = null;

  function applySettings(settings) {
    currentSettings = settings;

    for (var i = 0; i < TOGGLE_DEFS.length; i++) {
      document.body.classList.toggle(TOGGLE_DEFS[i].cls, settings[TOGGLE_DEFS[i].key]);
    }

    reapplyCleanup();
  }

  function saveSettings(settings) {
    if (chrome && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ ppcSettings: settings });
    }
  }

  function loadSettings(callback) {
    if (chrome && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get("ppcSettings", function (result) {
        var merged = Object.assign({}, DEFAULTS, result.ppcSettings || {});
        callback(merged);
      });
    } else {
      callback(Object.assign({}, DEFAULTS));
    }
  }

  // =========================================================================
  // Message listener for popup settings changes
  // =========================================================================

  if (chrome && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener(function (msg) {
      if (msg && msg.type === "ppc-settings-changed" && msg.settings) {
        currentSettings = Object.assign({}, DEFAULTS, msg.settings);
        applySettings(currentSettings);

        // Sync in-page panel toggles
        if (panelRef && panelRef.inputs) {
          for (var i = 0; i < panelRef.inputs.length; i++) {
            var key = panelRef.inputs[i].getAttribute("data-ppc-key");
            if (key) {
              panelRef.inputs[i].checked = currentSettings[key];
            }
          }
        }
      }
    });
  }

  // =========================================================================
  // Initialization
  // =========================================================================

  function processAllCards() {
    var cards = document.querySelectorAll(
      'div[data-component-type="s-search-result"]'
    );
    for (var i = 0; i < cards.length; i++) {
      processCard(cards[i]);
    }

    // Hide interstitial headers like "Items you may like", "Inspired by..."
    if (currentSettings && currentSettings.hideCarousels) {
      var headings = document.querySelectorAll(".s-main-slot h2, .s-main-slot h3");
      for (var j = 0; j < headings.length; j++) {
        var hText = headings[j].textContent.trim().toLowerCase();
        if (/items you may like|inspired by|related to|brands related|highly rated|top rated|customers frequently viewed/i.test(hText)) {
          var wrapper = headings[j].closest(".s-main-slot > div") ||
            headings[j].closest(".sg-col") ||
            headings[j].parentElement;
          if (wrapper) {
            wrapper.style.display = "none";
          }
        }
      }
    }
  }

  var debounceTimer = null;

  function init() {
    loadSettings(function (settings) {
      currentSettings = settings;
      applySettings(settings);
      panelRef = createSettingsPanel(settings);
      processAllCards();

      var observer = new MutationObserver(function (mutations) {
        var shouldProcess = false;
        for (var i = 0; i < mutations.length; i++) {
          if (mutations[i].type === "childList" && mutations[i].addedNodes.length > 0) {
            shouldProcess = true;
            break;
          }
        }
        if (shouldProcess) {
          clearTimeout(debounceTimer);
          debounceTimer = setTimeout(processAllCards, 200);
        }
      });

      var searchResults =
        document.querySelector(".s-main-slot") ||
        document.querySelector("#search") ||
        document.body;

      observer.observe(searchResults, { childList: true, subtree: true });
    });
  }

  // Expose shared functions for quickview.js
  window.__ppc = {
    extractPrice: extractPrice,
    extractCount: extractCount,
    extractWeightKg: extractWeightKg,
  };

  init();
})();
