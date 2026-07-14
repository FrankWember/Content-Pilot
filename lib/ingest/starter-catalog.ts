/**
 * Hardcoded starter catalog (plan.md MVP-2): 5 industries × 3–4 well-known
 * feeds, offered as one-click adds on /sources. Adds go through the normal
 * POST /api/sources validation, so a URL that rots over time degrades to the
 * standard human error rather than inserting a dead feed.
 *
 * Every URL below was verified to return parseable RSS/Atom on 2026-07-14.
 */

export type CatalogFeed = {
  title: string;
  url: string;
};

export type CatalogIndustry = {
  industry: string;
  feeds: CatalogFeed[];
};

export const STARTER_CATALOG: CatalogIndustry[] = [
  {
    industry: "Technology",
    feeds: [
      { title: "TechCrunch", url: "https://techcrunch.com/feed/" },
      { title: "The Verge", url: "https://www.theverge.com/rss/index.xml" },
      { title: "Ars Technica", url: "https://feeds.arstechnica.com/arstechnica/index" },
      { title: "WIRED", url: "https://www.wired.com/feed/rss" },
    ],
  },
  {
    industry: "Marketing",
    feeds: [
      { title: "HubSpot Marketing Blog", url: "https://blog.hubspot.com/marketing/rss.xml" },
      { title: "Social Media Examiner", url: "https://www.socialmediaexaminer.com/feed/" },
      { title: "Seth Godin's Blog", url: "https://seths.blog/feed/" },
    ],
  },
  {
    industry: "Finance & Business",
    feeds: [
      { title: "CNBC Top News", url: "https://www.cnbc.com/id/100003114/device/rss/rss.html" },
      { title: "MarketWatch Top Stories", url: "https://feeds.content.dowjones.io/public/rss/mw_topstories" },
      { title: "Calculated Risk", url: "https://www.calculatedriskblog.com/feeds/posts/default?alt=rss" },
    ],
  },
  {
    industry: "Healthcare",
    feeds: [
      { title: "STAT News", url: "https://www.statnews.com/feed/" },
      { title: "KFF Health News", url: "https://kffhealthnews.org/feed/" },
      { title: "MedCity News", url: "https://medcitynews.com/feed/" },
    ],
  },
  {
    industry: "HR & Workplace",
    feeds: [
      { title: "HR Dive", url: "https://www.hrdive.com/feeds/news/" },
      { title: "HR Executive", url: "https://hrexecutive.com/feed/" },
      { title: "Workology", url: "https://workology.com/feed/" },
    ],
  },
];
