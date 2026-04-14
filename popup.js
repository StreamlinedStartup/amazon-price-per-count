(function () {
  "use strict";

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
    { key: "hideMoreBuying", label: "More Buying Choices" },
    { key: "hideSocialProof", label: '"Bought in past month"' },
    { key: "hideClimateBadge", label: "Climate Pledge badge" },
    { key: "hideCoupons", label: "Coupon badges" },
    { key: "hideSponsoredBanners", label: "Sponsored banners & video ads" },
    { key: "hideCarousels", label: "Recommendation carousels" },
    { key: "hideDealBadges", label: "Deal badges" },
  ];

  var container = document.getElementById("toggles");

  chrome.storage.local.get("ppcSettings", function (result) {
    var settings = Object.assign({}, DEFAULTS, result.ppcSettings || {});

    TOGGLE_DEFS.forEach(function (def) {
      var row = document.createElement("label");
      row.className = "row";

      var label = document.createElement("span");
      label.className = "row-label";
      label.textContent = def.label;

      var sw = document.createElement("span");
      sw.className = "switch";

      var input = document.createElement("input");
      input.type = "checkbox";
      input.checked = settings[def.key];

      var track = document.createElement("span");
      track.className = "track";

      sw.appendChild(input);
      sw.appendChild(track);
      row.appendChild(label);
      row.appendChild(sw);
      container.appendChild(row);

      input.addEventListener("change", function () {
        settings[def.key] = this.checked;
        chrome.storage.local.set({ ppcSettings: settings });

        // Notify the active tab to re-apply settings
        chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
          if (tabs[0]) {
            chrome.tabs.sendMessage(tabs[0].id, { type: "ppc-settings-changed", settings: settings });
          }
        });
      });
    });
  });
})();
