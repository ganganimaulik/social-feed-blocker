const fs = require("fs");

// create config
const config = [
  {
    name: "facebook",
    domain: "facebook.com",
    selectors: [
      { name: "home page feed", selector: ".x1hc1fzr.x1unhpq9.x6o7n8i, .x1hc1fzr.x1unhpq9.x6o7n8i *" },
      {
        name: "groups feed",
        selector: '[data-pagelet="GroupFeed"] div[role="feed"], [data-pagelet*="GroupsFeed_"], div[role="main"][aria-label="Groups"] div[role="feed"], div[role="main"]:has([role="button"][aria-label="Joined"], [role="button"][aria-label^="Join group"]) div[role="feed"]'
      },
      { name: "stories", selector: '[aria-label="Stories"]' },
      { name: "reels", selector: '[aria-label="Reels tray"], [aria-label="Reels"], div[role="main"] div:has(> div > div > div > [role="grid"][aria-label="Reels"]), div[role="main"] div:has(> div > div > div > [role="grid"][aria-label="Reels"]) *' },
      { name: "stories & reels", selector: '.x78zum5.x1q0g3np.xl56j7k.x1yztbdb.x1y1aw1k, [aria-label="Stories"], [aria-label="Reels tray"], [aria-label="Reels"], div[role="main"] div:has(> div > div > div > [role="grid"][aria-label="Reels"]), div[role="main"] div:has(> div > div > div > [role="grid"][aria-label="Reels"]) *' },
      { name: "watch feed", selector: '#watch_feed, body:has(a[aria-label="Reels"][aria-current="page"]) div[role="main"]' },
      { name: "watch feed 2", selector: 'div[aria-label="Videos on Facebook Watch"], body:has(a[aria-label="Reels"][aria-current="page"]) div[role="main"]' },
      { name: "video player of reels and watch", selector: '#watch_feed video, body:has(a[aria-label="Reels"][aria-current="page"]) div[role="main"] video' },
      { name: "Marketplace", selector: 'div[aria-label="Collection of Marketplace items"], div[aria-label*="Marketplace"], body:has(input[aria-label="Search Marketplace"]) div[role="main"] a[href*="/marketplace/item/"]' },
      { name: "groups", selector: 'div[aria-label="Preview of a group"], div[role="main"] div:has(> a[href*="/groups/"]):has([aria-label^="Join group,"])' },
      { name: "notifications", selector: 'div[aria-label="Notifications"]' },
    ],
  },
  {
    name: "twitter",
    domain: "x.com",
    selectors: [
      {
        name: "home page feed",
        selector: 'div[aria-label="Timeline: Your Home Timeline"], main:has([data-pinned-timeline]) > div > div > section[aria-labelledby]',
      },
      {
        name: 'home page trending ("What\'s happening"widget)',
        selector: 'div[aria-label="Timeline: Trending now"], aside section:has(> div > section [data-href*="src=trend_click"]), aside section:has(> div > section > h2.sr-only)',
      },
      {
        name: "hides explore button",
        selector: 'a[aria-label="Search and explore"]',
      },
      {
        name: "explore tab hides all trending if accessed directly",
        selector: 'div[aria-label="Timeline: Explore"], main:has(a[href="/settings/explore"]) > div > section[aria-labelledby]',
      },
      {
        name: "who to follow widget",
        selector: 'aside[aria-label="Who to follow"], aside section:has(> div[data-who-to-follow])',
      },
      {
        name: "redirect home to following",
        selector: null,
        default: false,
      },
    ],
  },
  {
    name: "instagram",
    domain: "instagram.com",
    selectors: [{ name: "All Feeds", selector: `main article` }],
  },
  {
    name: "reddit",
    domain: "reddit.com",
    selectors: [
      { name: "removes all feeds", selector: "shreddit-feed" },
      { name: "sidebar", selector: "aside" },
      { name: 'top "Trending today"', selector: "faceplate-carousel" },
      { name: "post loading animation", selector: "shreddit-feed-page-loading" },
    ],
  },
  {
    name: "youtube",
    domain: "youtube.com",
    selectors: [
      {
        name: "home page feed",
        selector:
          '#page-manager > ytd-browse[page-subtype="home"] :is(#contents, ytd-item-section-renderer)',
      },
      { name: "home page category chips", selector: '#page-manager > ytd-browse[page-subtype="home"] #chips' },
      { name: "home page hero image", selector: "#big-yoodle" },
      { name: "shorts", selector: "#shorts-container" },
      { name: "comments", selector: "#comments" },
      { name: "originals", selector: `a[title="Originals"]` },
      { name: "music", selector: `a[title="YouTube Music"]` },
      {
        name: "hide reels in search results",
        selector: "ytd-reel-shelf-renderer, ytd-search grid-shelf-view-model:has(ytm-shorts-lockup-view-model, ytm-shorts-lockup-view-model-v2)",
      },
      {
        name: "redirect home to subscriptions",
        selector: null,
        default: false,
      }
    ],
  },
  {
    name: "linkedin",
    domain: "linkedin.com",
    selectors: [
      {
        name: "home page feed",
        selector: "main[aria-label=\"Main Feed\"] .scaffold-finite-scroll__content, [data-testid=\"mainFeed\"] [style=\"display: contents;\"] > div ~ div, [data-testid=\"mainFeed\"] > div > div ~ div, [data-testid=\"mainFeed\"] [role=\"listitem\"]",
      },
      {
        name: 'home "LinkedIn News"',
        selector: '#feed-news-module, aside[aria-label="Aside"] div:has(> div > div[data-display-contents="true"] > a[href*="/news/story/"])',
      },
      {
        name: '"LinkedIn News"white background box',
        selector: '[aria-label="LinkedIn news module"], aside[aria-label="Aside"] div:has(> div > div[data-display-contents="true"] > div a[href*="/news/story/"])',
      },
    ],
  },
];
// stringify config and write to config.txt file
fs.writeFileSync("config.txt", JSON.stringify(config));
