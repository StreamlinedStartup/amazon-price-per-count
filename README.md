> **This entire project was built by Claude Opus 4.6** in a single conversation using [Claude Code](https://docs.anthropic.com/en/docs/claude-code). Every file, every regex, every pixel. Human provided direction and feedback; AI wrote all the code.

# Amazon Price Per Count

Chrome extension that fixes Amazon's inconsistent price-per-unit display and cleans up search result clutter.

Amazon shows price-per-unit on some listings but not others. When it does show it, it often uses unhelpful units (per ounce on a product sold in kilograms). This extension calculates a consistent per-unit price for every product and places it directly on the product image.

## Features

| Feature | Description |
|---|---|
| **Price per count** | Calculates $/ea for any product with a quantity in the title (50 Pack, Set of 24, 100ct, etc.) |
| **Price per kg** | Detects weight-based products (1KG, 2.2lbs, 500g) and shows $/kg |
| **Coupon-aware pricing** | Uses coupon price when available instead of list price |
| **150+ item patterns** | Matches pack, count, piece, roll, pod, capsule, spool, and 140+ other nouns |
| **Multiply detection** | Handles "2x25 Pack" = 50, with guards against dimensions like "9x6x2" |
| **Hides Amazon's per-unit** | Removes Amazon's inconsistent "($0.43/Ounce)" text from every listing |
| **QuickView modal** | Click the eye icon on any product to see title, price, rating, shipping, product details, description, and reviews without leaving the search page |
| **Review tabs** | QuickView fetches actual positive (4-5 star) and negative (1-3 star) reviews separately from Amazon's filtered review pages |
| **Add to Cart** | Add products to your cart directly from the QuickView modal |
| **More Buying Choices** | Hidden by default, toggleable |
| **"Bought in past month"** | Hidden by default, toggleable |
| **Climate Pledge badge** | Hidden by default, toggleable |
| **Coupon badges** | Toggleable |
| **Sponsored banners** | Toggleable (hides banner ads, video ads, brand placements) |
| **Recommendation carousels** | Hidden by default (includes "Items you may like", "Inspired by", etc.) |
| **Deal badges** | Toggleable |
| **Settings panel** | Gear icon on page + toolbar popup, synced via chrome.storage |
| **20 Amazon domains** | .com, .co.uk, .ca, .de, .fr, .es, .it, .co.jp, .in, .com.au, and 10 more |

## Install

1. Clone this repo
2. Open `chrome://extensions`
3. Enable **Developer mode**
4. Click **Load unpacked** and select this directory

## Build

```
bun run build   # copies to dist/
bun run zip     # creates .zip for Chrome Web Store
```

## Stack

Vanilla JS + CSS. No frameworks, no bundler, no dependencies. Manifest V3.
