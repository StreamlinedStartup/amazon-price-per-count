(function () {
  "use strict";

  // =========================================================================
  // Cache
  // =========================================================================

  var MAX_CACHE = 20;
  var cache = new Map();

  function cacheGet(k) {
    if (!cache.has(k)) return null;
    var v = cache.get(k);
    cache.delete(k);
    cache.set(k, v);
    return v;
  }

  function cacheSet(k, v) {
    if (cache.has(k)) cache.delete(k);
    cache.set(k, v);
    if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value);
  }

  // =========================================================================
  // Icons
  // =========================================================================

  var EYE_SVG = '<svg viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  var CLOSE_SVG = '<svg viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
  var TRUCK_SVG = '<svg class="ppc-qv-shipping-icon" viewBox="0 0 24 24"><path d="M1 3h15v13H1z"/><path d="M16 8h4l3 4v5h-7V8z"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>';

  function starSVG(type) {
    var cls = type === "full" ? "ppc-qv-star-filled" : type === "empty" ? "ppc-qv-star-empty" : "";
    if (type === "half") {
      return '<svg class="ppc-qv-star ppc-qv-review-star" viewBox="0 0 20 20"><defs><linearGradient id="ppc-sh"><stop offset="50%" stop-color="#c9a84c"/><stop offset="50%" stop-color="rgba(255,255,255,0.12)"/></linearGradient></defs><polygon fill="url(#ppc-sh)" points="10,1.5 12.4,7.1 18.5,7.6 13.9,11.7 15.3,17.7 10,14.4 4.7,17.7 6.1,11.7 1.5,7.6 7.6,7.1"/></svg>';
    }
    return '<svg class="ppc-qv-star ppc-qv-review-star" viewBox="0 0 20 20"><polygon class="' + cls + '" points="10,1.5 12.4,7.1 18.5,7.6 13.9,11.7 15.3,17.7 10,14.4 4.7,17.7 6.1,11.7 1.5,7.6 7.6,7.1"/></svg>';
  }

  function starsHTML(rating) {
    var h = "";
    for (var i = 1; i <= 5; i++) {
      h += starSVG(rating >= i ? "full" : rating >= i - 0.5 ? "half" : "empty");
    }
    return h;
  }

  // =========================================================================
  // Fetch & Parse
  // =========================================================================

  function fetchProductData(asin) {
    return Promise.all([
      fetch("/dp/" + asin, { credentials: "same-origin" }).then(function (r) { return r.ok ? r.text() : ""; }),
      fetch("/product-reviews/" + asin + "/?filterByStar=positive&sortBy=recent&pageNumber=1", { credentials: "same-origin" }).then(function (r) { return r.ok ? r.text() : ""; }).catch(function () { return ""; }),
      fetch("/product-reviews/" + asin + "/?filterByStar=critical&sortBy=recent&pageNumber=1", { credentials: "same-origin" }).then(function (r) { return r.ok ? r.text() : ""; }).catch(function () { return ""; }),
    ]).then(function (res) {
      var doc = new DOMParser().parseFromString(res[0], "text/html");

      // Title
      var tEl = doc.querySelector("#productTitle");
      var title = tEl ? tEl.textContent.trim() : "";

      // Rating
      var rating = 0;
      var rEl = doc.querySelector("#acrPopover");
      if (rEl) { var m = (rEl.getAttribute("title") || "").match(/([\d.]+)\s+out/); if (m) rating = parseFloat(m[1]); }
      if (!rating) { var aEl = doc.querySelector('.a-icon-alt, [data-hook="rating-out-of-text"]'); if (aEl) { var am = aEl.textContent.match(/([\d.]+)/); if (am) rating = parseFloat(am[1]); } }

      // Review count
      var reviewCount = 0;
      var rcEl = doc.querySelector("#acrCustomerReviewText");
      if (rcEl) { var rcm = rcEl.textContent.match(/([\d,]+)/); if (rcm) reviewCount = parseInt(rcm[1].replace(/,/g, ""), 10); }

      // Price
      var price = "";
      var pEl = doc.querySelector("#corePrice_feature_div .a-offscreen, #corePriceDisplay_desktop_feature_div .a-offscreen, .priceToPay .a-offscreen");
      if (pEl) price = pEl.textContent.trim();

      var listPrice = "";
      var lpEl = doc.querySelector('.basisPrice .a-offscreen, [data-a-strike="true"] .a-offscreen');
      if (lpEl) listPrice = lpEl.textContent.trim();

      // Shipping
      var shipping = "";
      var sEl = doc.querySelector("#deliveryBlockMessage, #mir-layout-DELIVERY_BLOCK-slot-PRIMARY_DELIVERY_MESSAGE_LARGE, #delivery-message");
      if (sEl) shipping = sEl.textContent.trim().replace(/\s+/g, " ");
      if (!shipping) { var s2 = doc.querySelector("#ddmDeliveryMessage, .delivery-message"); if (s2) shipping = s2.textContent.trim().replace(/\s+/g, " "); }
      var isPrime = !!doc.querySelector(".a-icon-prime, #prime-tag");

      // Product information table
      var details = parseProductDetails(doc);

      // Description bullets
      var description = [];
      var seen = {};
      var bEls = doc.querySelectorAll("#feature-bullets li span.a-list-item");
      if (!bEls.length) bEls = doc.querySelectorAll("#feature-bullets ul li");
      for (var b = 0; b < bEls.length && description.length < 5; b++) {
        var bt = bEls[b].textContent.trim();
        if (bt && bt.length > 5 && !seen[bt]) { seen[bt] = true; description.push(bt); }
      }
      if (!description.length) {
        var dEl = doc.querySelector("#productDescription p, #productDescription span");
        if (dEl) { var dt = dEl.textContent.trim(); if (dt) description.push(dt); }
      }

      // Reviews
      var positive = [];
      var negative = [];
      if (res[1]) positive = parseReviews(new DOMParser().parseFromString(res[1], "text/html")).slice(0, 5);
      if (res[2]) negative = parseReviews(new DOMParser().parseFromString(res[2], "text/html")).slice(0, 5);
      if (!positive.length && !negative.length) {
        var pr = parseReviews(doc);
        for (var i = 0; i < pr.length; i++) {
          if (pr[i].stars >= 4 && positive.length < 5) positive.push(pr[i]);
          else if (pr[i].stars < 4 && negative.length < 5) negative.push(pr[i]);
        }
      }

      return { title: title, rating: rating, reviewCount: reviewCount, price: price, listPrice: listPrice, shipping: shipping, isPrime: isPrime, details: details, description: description, positive: positive, negative: negative };
    });
  }

  // Keys we actually want to show (curated, clean labels)
  var DETAIL_KEYS = {
    "brand": "Brand",
    "brand name": "Brand",
    "manufacturer": "Manufacturer",
    "item weight": "Weight",
    "product dimensions": "Dimensions",
    "item dimensions lxwxh": "Dimensions",
    "item model number": "Model",
    "model number": "Model",
    "manufacturer part number": "Part No.",
    "material": "Material",
    "material type": "Material",
    "color": "Color",
    "size": "Size",
    "unit count": "Unit Count",
    "number of items": "Items",
    "batteries": "Batteries",
    "special features": "Features",
    "additional features": "Features",
    "country of origin": "Origin",
    "asin": "ASIN",
    "best sellers rank": "Rank",
    "date first available": "Available Since",
  };

  function parseProductDetails(doc) {
    var out = [];
    var added = {};

    // Strategy 1: detail bullets (#detailBullets_feature_div)
    var bullets = doc.querySelectorAll("#detailBullets_feature_div li span.a-list-item");
    for (var i = 0; i < bullets.length; i++) {
      var spans = bullets[i].querySelectorAll("span");
      if (spans.length >= 2) {
        var key = spans[0].textContent.replace(/[\s:]+$/g, "").replace(/\u200e/g, "").trim().toLowerCase();
        var val = spans[1].textContent.trim();
        var label = DETAIL_KEYS[key];
        if (label && val && !added[label]) { added[label] = true; out.push({ key: label, val: val }); }
      }
    }

    // Strategy 2: tech spec table (#productDetails_techSpec_section_1)
    var rows = doc.querySelectorAll("#productDetails_techSpec_section_1 tr, #prodDetails tr, .prodDetTable tr");
    for (var j = 0; j < rows.length; j++) {
      var th = rows[j].querySelector("th");
      var td = rows[j].querySelector("td");
      if (th && td) {
        var k = th.textContent.trim().toLowerCase();
        var v = td.textContent.trim();
        var lbl = DETAIL_KEYS[k];
        if (lbl && v && !added[lbl]) { added[lbl] = true; out.push({ key: lbl, val: v }); }
      }
    }

    return out;
  }

  function parseReviews(doc) {
    var els = doc.querySelectorAll("#cm-cr-dp-review-list .review, [data-hook='review']");
    var out = [];
    for (var i = 0; i < els.length && out.length < 10; i++) {
      var r = els[i];
      var stars = 0;
      var sEl = r.querySelector(".review-rating .a-icon-alt, [data-hook='review-star-rating'] .a-icon-alt");
      if (sEl) { var sm = sEl.textContent.match(/([\d.]+)/); if (sm) stars = parseFloat(sm[1]); }
      var tEl = r.querySelector("[data-hook='review-title'] span:last-child, .review-title span");
      var bEl = r.querySelector("[data-hook='review-body'] span, .review-text-content span");
      var aEl = r.querySelector(".a-profile-name");
      var dEl = r.querySelector("[data-hook='review-date']");
      var title = tEl ? tEl.textContent.trim() : "";
      var body = bEl ? bEl.textContent.trim() : "";
      if (!title && !body) continue;
      var date = "";
      if (dEl) { var dm = dEl.textContent.match(/on\s+(.+)/); date = dm ? dm[1].trim() : dEl.textContent.trim(); }
      out.push({ stars: stars, title: title, body: body, author: aEl ? aEl.textContent.trim() : "", date: date, verified: !!r.querySelector("[data-hook='avp-badge'], .a-color-state") });
    }
    return out;
  }

  // =========================================================================
  // Modal DOM
  // =========================================================================

  var modalEl = null;
  var backdropEl = null;
  var currentAsin = null;

  function ensureShell() {
    if (!backdropEl) {
      backdropEl = document.createElement("div");
      backdropEl.className = "ppc-qv-backdrop";
      backdropEl.addEventListener("click", close);
      document.body.appendChild(backdropEl);
    }
    if (!modalEl) {
      modalEl = document.createElement("div");
      modalEl.className = "ppc-qv-modal";
      var cb = document.createElement("button");
      cb.className = "ppc-qv-close";
      cb.innerHTML = CLOSE_SVG;
      cb.addEventListener("click", close);
      modalEl.appendChild(cb);
      document.body.appendChild(modalEl);
    }
  }

  function clearModal() {
    var ch = modalEl.children;
    for (var i = ch.length - 1; i >= 0; i--) {
      if (!ch[i].classList.contains("ppc-qv-close")) modalEl.removeChild(ch[i]);
    }
  }

  function open(card) {
    var asin = card.getAttribute("data-asin");
    if (!asin) return;
    if (currentAsin === asin && modalEl && modalEl.classList.contains("ppc-qv-open")) { close(); return; }
    currentAsin = asin;

    var sd = extractSearchData(card);
    var cached = cacheGet(asin);
    if (cached) { render(cached, sd); return; }

    // Skeleton
    ensureShell();
    clearModal();
    var body = document.createElement("div");
    body.className = "ppc-qv-body";
    body.id = "ppc-qv-body";
    body.innerHTML =
      '<div class="ppc-qv-skel-block ppc-qv-skel-title"></div>' +
      '<div class="ppc-qv-skel-block ppc-qv-skel-meta"></div>' +
      '<div class="ppc-qv-skel-block ppc-qv-skel-ship"></div>' +
      '<div class="ppc-qv-skel-block ppc-qv-skel-divider"></div>' +
      '<div class="ppc-qv-skel-block ppc-qv-skel-row ppc-qv-skel-w60"></div>' +
      '<div class="ppc-qv-skel-block ppc-qv-skel-row ppc-qv-skel-w80"></div>' +
      '<div class="ppc-qv-skel-block ppc-qv-skel-row ppc-qv-skel-w40"></div>' +
      '<div class="ppc-qv-skel-block ppc-qv-skel-divider"></div>' +
      '<div class="ppc-qv-skel-block ppc-qv-skel-row ppc-qv-skel-w100"></div>' +
      '<div class="ppc-qv-skel-block ppc-qv-skel-row ppc-qv-skel-w80"></div>';
    modalEl.appendChild(body);
    show();

    fetchProductData(asin).then(function (data) {
      cacheSet(asin, data);
      if (currentAsin === asin) fill(data, sd);
    }).catch(function () {
      if (currentAsin === asin) {
        var b = document.getElementById("ppc-qv-body");
        if (b) b.innerHTML = '<div class="ppc-qv-error">Could not load product details.<br><button class="ppc-qv-retry">Retry</button></div>';
      }
    });
  }

  function extractSearchData(card) {
    var tEl = card.querySelector("h2 a span") || card.querySelector("h2 span");
    var badge = card.querySelector(".ppc-badge");
    var link = card.querySelector("h2 a");
    var price = window.__ppc ? window.__ppc.extractPrice(card) : null;
    var asin = card.getAttribute("data-asin") || "";
    var atcForm = card.querySelector("form[action*='add-to-cart']");
    var atcButton = card.querySelector("button[name='submit.addToCart'], button.a-button-text[type='button']");
    return { title: tEl ? tEl.textContent.trim() : "", perUnit: badge ? badge.textContent : "", price: price, url: link ? link.href : "", asin: asin, atcForm: atcForm, atcButton: atcButton, card: card };
  }

  function show() {
    requestAnimationFrame(function () {
      backdropEl.classList.add("ppc-qv-visible");
      modalEl.classList.add("ppc-qv-open");
    });
  }

  function render(data, sd) {
    ensureShell();
    clearModal();
    var body = document.createElement("div");
    body.className = "ppc-qv-body";
    body.id = "ppc-qv-body";
    buildContent(body, data, sd);
    modalEl.appendChild(body);
    show();
  }

  function fill(data, sd) {
    var body = document.getElementById("ppc-qv-body");
    if (!body) return;
    body.innerHTML = "";
    buildContent(body, data, sd);
  }

  // =========================================================================
  // Add to Cart
  // =========================================================================

  function addToCart(btn, sd) {
    btn.classList.add("ppc-qv-atc-loading");
    btn.textContent = "Adding...";

    // Strategy 1: Click Amazon's own ATC button on the search card.
    // This triggers Amazon's JS handler which does an AJAX add-to-cart.
    var realBtn = sd.card.querySelector("button[name='submit.addToCart']");
    if (realBtn) {
      realBtn.click();
      btn.classList.remove("ppc-qv-atc-loading");
      btn.classList.add("ppc-qv-atc-done");
      btn.textContent = "Added!";
      return;
    }

    // Strategy 2: Submit the ATC form natively
    if (sd.atcForm) {
      sd.atcForm.submit();
      btn.classList.remove("ppc-qv-atc-loading");
      btn.classList.add("ppc-qv-atc-done");
      btn.textContent = "Added!";
      return;
    }

    // Strategy 3: Navigate to the product page (can't add to cart without a form)
    btn.classList.remove("ppc-qv-atc-loading");
    if (sd.url) {
      window.open(sd.url, "_blank");
    }
    btn.textContent = "Add to Cart";
  }

  function close() {
    currentAsin = null;
    if (modalEl) modalEl.classList.remove("ppc-qv-open");
    if (backdropEl) backdropEl.classList.remove("ppc-qv-visible");
  }

  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && currentAsin) close(); });

  // =========================================================================
  // Build content
  // =========================================================================

  function buildContent(container, data, sd) {
    // Title
    var title = document.createElement("a");
    title.className = "ppc-qv-title";
    title.textContent = data.title || sd.title;
    title.href = sd.url || "#";
    title.target = "_blank";
    container.appendChild(title);

    // Price + rating row
    var meta = document.createElement("div");
    meta.className = "ppc-qv-meta-row";

    var pText = data.price || (sd.price ? sd.price.prefix + sd.price.value.toFixed(2) : "");
    if (pText) { var p = document.createElement("span"); p.className = "ppc-qv-price"; p.textContent = pText; meta.appendChild(p); }
    if (sd.perUnit) { var pu = document.createElement("span"); pu.className = "ppc-qv-per-unit"; pu.textContent = sd.perUnit; meta.appendChild(pu); }
    if (data.listPrice) { var lp = document.createElement("span"); lp.className = "ppc-qv-list-price"; lp.textContent = data.listPrice; meta.appendChild(lp); }

    if (data.rating > 0) {
      var pill = document.createElement("span");
      pill.className = "ppc-qv-rating-pill";
      var stars = document.createElement("span");
      stars.className = "ppc-qv-stars";
      stars.innerHTML = starsHTML(data.rating);
      pill.appendChild(stars);
      var num = document.createElement("span");
      num.className = "ppc-qv-rating-num";
      num.textContent = data.rating.toFixed(1);
      pill.appendChild(num);
      if (data.reviewCount) { var rc = document.createElement("span"); rc.className = "ppc-qv-rating-count"; rc.textContent = "(" + data.reviewCount.toLocaleString() + ")"; pill.appendChild(rc); }
      meta.appendChild(pill);
    }
    container.appendChild(meta);

    // Action row: Add to Cart + Shipping
    var actionRow = document.createElement("div");
    actionRow.className = "ppc-qv-action-row";

    var atcBtn = document.createElement("button");
    atcBtn.className = "ppc-qv-atc";
    atcBtn.textContent = "Add to Cart";
    atcBtn.addEventListener("click", function () { addToCart(atcBtn, sd); });
    actionRow.appendChild(atcBtn);

    var ship = document.createElement("div");
    ship.className = "ppc-qv-shipping";
    ship.innerHTML = TRUCK_SVG;
    var st = document.createElement("span");
    st.className = "ppc-qv-shipping-text";
    st.innerHTML = data.shipping ? data.shipping.replace(/((?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\w*,?\s+\w+\.?\s+\d+)/gi, "<strong>$1</strong>") : "Shipping info not available";
    ship.appendChild(st);
    if (data.isPrime) { var pr = document.createElement("span"); pr.className = "ppc-qv-prime-tag"; pr.textContent = "Prime"; ship.appendChild(pr); }
    actionRow.appendChild(ship);

    container.appendChild(actionRow);

    // Product details
    if (data.details && data.details.length) {
      container.appendChild(divider());
      var dw = document.createElement("div");
      dw.className = "ppc-qv-details";
      var dl = document.createElement("div");
      dl.className = "ppc-qv-section-label";
      dl.textContent = "Product Details";
      dw.appendChild(dl);
      var grid = document.createElement("div");
      grid.className = "ppc-qv-details-grid";
      for (var i = 0; i < data.details.length; i++) {
        var cell = document.createElement("div");
        cell.className = "ppc-qv-detail";
        var dk = document.createElement("div");
        dk.className = "ppc-qv-detail-key";
        dk.textContent = data.details[i].key;
        var dv = document.createElement("div");
        dv.className = "ppc-qv-detail-val";
        dv.textContent = data.details[i].val;
        cell.appendChild(dk);
        cell.appendChild(dv);
        grid.appendChild(cell);
      }
      dw.appendChild(grid);
      container.appendChild(dw);
    }

    // Description
    if (data.description && data.description.length) {
      container.appendChild(divider());
      var dsc = document.createElement("div");
      dsc.className = "ppc-qv-desc";
      var dscL = document.createElement("div");
      dscL.className = "ppc-qv-section-label";
      dscL.textContent = "About This Item";
      dsc.appendChild(dscL);
      var ul = document.createElement("ul");
      ul.className = "ppc-qv-desc-list";
      for (var j = 0; j < data.description.length; j++) {
        var li = document.createElement("li");
        li.className = "ppc-qv-desc-item";
        li.textContent = data.description[j];
        ul.appendChild(li);
      }
      dsc.appendChild(ul);
      container.appendChild(dsc);
    }

    // Reviews
    if (data.positive.length || data.negative.length) {
      container.appendChild(divider());
      var rw = document.createElement("div");
      rw.className = "ppc-qv-reviews-section";
      var rl = document.createElement("div");
      rl.className = "ppc-qv-section-label";
      rl.textContent = "Customer Reviews";
      rw.appendChild(rl);

      var tabs = document.createElement("div");
      tabs.className = "ppc-qv-tabs";
      var tPos = document.createElement("button");
      tPos.className = "ppc-qv-tab ppc-qv-tab-positive ppc-qv-tab-active";
      tPos.innerHTML = "Positive<span class='ppc-qv-tab-count'>" + data.positive.length + "</span>";
      var tNeg = document.createElement("button");
      tNeg.className = "ppc-qv-tab ppc-qv-tab-negative";
      tNeg.innerHTML = "Negative<span class='ppc-qv-tab-count'>" + data.negative.length + "</span>";
      tabs.appendChild(tPos);
      tabs.appendChild(tNeg);
      rw.appendChild(tabs);

      var posC = buildReviewList(data.positive);
      var negC = buildReviewList(data.negative);
      negC.style.display = "none";
      rw.appendChild(posC);
      rw.appendChild(negC);

      tPos.addEventListener("click", function () { tPos.classList.add("ppc-qv-tab-active"); tNeg.classList.remove("ppc-qv-tab-active"); posC.style.display = ""; negC.style.display = "none"; });
      tNeg.addEventListener("click", function () { tNeg.classList.add("ppc-qv-tab-active"); tPos.classList.remove("ppc-qv-tab-active"); negC.style.display = ""; posC.style.display = "none"; });

      container.appendChild(rw);
    }
  }

  function divider() { var d = document.createElement("div"); d.className = "ppc-qv-divider"; return d; }

  function buildReviewList(reviews) {
    var wrap = document.createElement("div");
    wrap.className = "ppc-qv-reviews";
    if (!reviews.length) { wrap.innerHTML = '<div class="ppc-qv-empty">No reviews in this category</div>'; return wrap; }
    for (var i = 0; i < reviews.length; i++) {
      var r = reviews[i];
      var card = document.createElement("div");
      card.className = "ppc-qv-review";
      card.style.animationDelay = (0.34 + i * 0.05) + "s";

      var sr = document.createElement("div"); sr.className = "ppc-qv-review-stars"; sr.innerHTML = starsHTML(r.stars); card.appendChild(sr);
      if (r.title) { var t = document.createElement("div"); t.className = "ppc-qv-review-title"; t.textContent = r.title; card.appendChild(t); }
      if (r.body) {
        var b = document.createElement("div"); b.className = "ppc-qv-review-body"; b.textContent = r.body;
        b.addEventListener("click", function () { this.classList.toggle("ppc-qv-expanded"); });
        card.appendChild(b);
      }
      var meta = document.createElement("div"); meta.className = "ppc-qv-review-meta";
      if (r.author) { var a = document.createElement("span"); a.textContent = r.author; meta.appendChild(a); }
      if (r.verified) { var v = document.createElement("span"); v.className = "ppc-qv-verified"; v.textContent = "Verified"; meta.appendChild(v); }
      if (r.date) { var dt = document.createElement("span"); dt.textContent = r.date; meta.appendChild(dt); }
      card.appendChild(meta);
      wrap.appendChild(card);
    }
    return wrap;
  }

  // =========================================================================
  // Trigger injection
  // =========================================================================

  function injectTrigger(card) {
    if (card.querySelector(".ppc-qv-trigger")) return;
    var img = card.querySelector("img.s-image");
    if (!img) return;
    var ic = img.closest(".s-image-square-aspect") || img.closest('[data-component-type="s-product-image"]') || img.parentElement;
    if (!ic) return;
    if (getComputedStyle(ic).position === "static") ic.style.position = "relative";
    var btn = document.createElement("button");
    btn.className = "ppc-qv-trigger";
    btn.title = "Quick View";
    btn.innerHTML = EYE_SVG;
    btn.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); open(card); });
    ic.appendChild(btn);
  }

  window.__ppcQV = { injectTrigger: injectTrigger };
})();
