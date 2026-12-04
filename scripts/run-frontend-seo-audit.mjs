import { spawn } from "child_process";
import http from "http";

const PORT = 3011;
const BASE = `http://127.0.0.1:${PORT}`;

function fetchHtml(path) {
  return new Promise((resolve, reject) => {
    const req = http.get(`${BASE}${path}`, (res) => {
      let body = "";
      res.on("data", (chunk) => (body += chunk));
      res.on("end", () => {
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body,
        });
      });
    });
    req.on("error", (err) => reject(new Error(`Fetch ${path} failed: ${err.message}`)));
    req.setTimeout(10000, () => {
      req.destroy();
      reject(new Error(`Timeout fetching ${path}`));
    });
  });
}

function parsePage(html) {
  // Extract all headings in document order
  const headingRegex = /<h([1-6])(?:\s+[^>]*)?>([\s\S]*?)<\/h\1>/gi;
  const headings = [];
  let match;
  while ((match = headingRegex.exec(html)) !== null) {
    const level = parseInt(match[1], 10);
    const text = match[2].replace(/<[^>]+>/g, "").trim().replace(/\s+/g, " ");
    headings.push({ level, text });
  }

  // Extract landmarks
  const hasMain = /<main[^>]*>/i.test(html);
  const hasHeader = /<header[^>]*>/i.test(html);
  const hasNav = /<nav[^>]*>/i.test(html);
  const hasFooter = /<footer[^>]*>/i.test(html);
  const articleMatches = html.match(/<article[^>]*>/gi) || [];
  const articleCount = articleMatches.length;

  // Extract images
  const imgRegex = /<img(?:\s+[^>]*)?>/gi;
  const images = [];
  let imgMatch;
  while ((imgMatch = imgRegex.exec(html)) !== null) {
    const tag = imgMatch[0];
    const altMatch = tag.match(/alt=["']([^"']*)["']/i);
    const hasAlt = altMatch !== null;
    const altText = altMatch ? altMatch[1] : null;
    const isEager = /loading=["']eager["']/i.test(tag) || /fetchpriority=["']high["']/i.test(tag);
    const isLazy = /loading=["']lazy["']/i.test(tag);
    const hasDimensions = /width=["']?\d+["']?/i.test(tag) || /aspect-/i.test(tag);
    images.push({ tag, hasAlt, altText, isEager, isLazy, hasDimensions });
  }

  // Viewport
  const viewportMatch = html.match(/<meta[^>]+name=["']viewport["'][^>]+content=["']([^"']+)["']/i);
  const viewport = viewportMatch ? viewportMatch[1] : null;

  // Skip link
  const hasSkipLink = /href=["']#main["']/i.test(html);

  return {
    headings,
    hasMain,
    hasHeader,
    hasNav,
    hasFooter,
    articleCount,
    images,
    viewport,
    hasSkipLink,
  };
}

async function runAudit() {
  console.log("==================================================================");
  console.log("MENA CYBER WIRE - FRONTEND SEO & HEADING AUDIT SUITE");
  console.log("==================================================================\n");

  const results = {
    totalTests: 0,
    passed: 0,
    failed: 0,
    failures: [],
  };

  function test(name, passed, detail = "") {
    results.totalTests++;
    if (passed) {
      results.passed++;
      console.log(`  [PASS] ${name}`);
    } else {
      results.failed++;
      console.error(`  [FAIL] ${name} -> ${detail}`);
      results.failures.push({ name, detail });
    }
  }

  const pagesToAudit = [
    { path: "/", name: "Homepage" },
    { path: "/breaking", name: "Breaking News" },
    { path: "/threats", name: "Threat Intelligence & Vulnerabilities" },
    { path: "/mena", name: "Country Desks" },
    { path: "/daily-brief", name: "Daily Brief" },
    { path: "/research", name: "Threat Actor Research" },
    { path: "/community", name: "Practitioner Community" },
    { path: "/search", name: "Search (Initial)" },
    { path: "/search?q=ransomware", name: "Search (With Query)" },
    { path: "/article/test-advisory-zero-day-campaign-detected-in-gulf-energy-sector", name: "Article Detail" },
    { path: "/country/saudi-arabia", name: "Country Desk: Saudi Arabia" },
    { path: "/category/ransomware", name: "Category: Ransomware" },
    { path: "/saved", name: "Saved Reading List" },
    { path: "/about", name: "About Us" },
    { path: "/editorial-policy", name: "Editorial Policy" },
  ];

  for (const page of pagesToAudit) {
    console.log(`\n--- AUDITING ${page.name.toUpperCase()} (${page.path}) ---`);
    try {
      const res = await fetchHtml(page.path);
      test(`${page.name}: HTTP 200`, res.statusCode === 200, `Got status ${res.statusCode}`);

      const data = parsePage(res.body);

      // 1. Exactly one H1 check
      const h1s = data.headings.filter((h) => h.level === 1);
      test(
        `${page.name}: Exactly one primary H1`,
        h1s.length === 1,
        `Found ${h1s.length} H1s: ${JSON.stringify(h1s.map((h) => h.text))}`
      );

      if (h1s.length === 1) {
        test(
          `${page.name}: H1 contains descriptive text`,
          h1s[0].text.length >= 10,
          `H1 text too short: "${h1s[0].text}"`
        );
      }

      // 2. Heading hierarchy check (no skipped levels)
      let hierarchyOk = true;
      let hierarchyError = "";
      for (let i = 1; i < data.headings.length; i++) {
        const prev = data.headings[i - 1].level;
        const curr = data.headings[i].level;
        if (curr > prev + 1) {
          hierarchyOk = false;
          hierarchyError = `Level skipped from H${prev} ("${data.headings[i - 1].text}") to H${curr} ("${data.headings[i].text}")`;
          break;
        }
      }
      test(`${page.name}: Logical heading hierarchy (no skipped levels)`, hierarchyOk, hierarchyError);

      // 3. Landmark checks
      test(`${page.name}: <main> landmark present`, data.hasMain, "Missing <main>");
      test(`${page.name}: <header> landmark present`, data.hasHeader, "Missing <header>");
      test(`${page.name}: <nav> landmark present`, data.hasNav, "Missing <nav>");
      test(`${page.name}: <footer> landmark present`, data.hasFooter, "Missing <footer>");

      // 4. Viewport tag check
      test(
        `${page.name}: Mobile viewport meta tag configured`,
        data.viewport !== null && data.viewport.includes("width=device-width"),
        `Viewport: ${data.viewport}`
      );

      // 5. Image Alt attributes check
      if (data.images.length > 0) {
        const missingAlt = data.images.filter((img) => !img.hasAlt);
        test(
          `${page.name}: All <img> elements have alt attributes (${data.images.length} images)`,
          missingAlt.length === 0,
          `Found ${missingAlt.length} images missing alt`
        );
      }
    } catch (err) {
      test(`${page.name}: Successful fetch and audit`, false, err.message);
    }
  }

  // GLOBAL CHECKS
  console.log("\n--- GLOBAL ACCESSIBILITY & CORE WEB VITALS ---");
  try {
    const homeRes = await fetchHtml("/");
    const homeData = parsePage(homeRes.body);
    test("Skip to content link configured in header", homeData.hasSkipLink, "Skip link missing");

    const articleRes = await fetchHtml("/article/test-advisory-zero-day-campaign-detected-in-gulf-energy-sector");
    const articleData = parsePage(articleRes.body);

    const eagerImages = articleData.images.filter((i) => i.isEager);
    test(
      "Hero / Lead image prioritized for LCP (eager/high priority)",
      eagerImages.length >= 1,
      `Found ${eagerImages.length} eager images`
    );

    const imagesWithDimensions = articleData.images.filter((i) => i.hasDimensions);
    test(
      "Article images have explicit dimensions/aspect ratio for CLS prevention",
      imagesWithDimensions.length >= 1,
      `Found ${imagesWithDimensions.length} images with dimensions`
    );

    // Below the fold check on country or category page
    const catRes = await fetchHtml("/category/ransomware");
    const catData = parsePage(catRes.body);
    const lazyImages = catData.images.filter((i) => i.isLazy);
    test(
      "Below-the-fold images lazy-loaded",
      lazyImages.length >= 1,
      `Found ${lazyImages.length} lazy images`
    );
  } catch (err) {
    test("Global checks succeeded", false, err.message);
  }

  console.log("\n==================================================================");
  console.log(`AUDIT RESULTS: ${results.passed} PASSED / ${results.failed} FAILED (TOTAL: ${results.totalTests})`);
  console.log("==================================================================");

  if (results.failures.length > 0) {
    console.log("\nFAILURES IDENTIFIED:");
    results.failures.forEach((f) => console.log(`  - ${f.name}: ${f.detail}`));
  }

  return results;
}

// Start server and run audit
console.log("Building & testing Next.js production server on port", PORT, "...");
const server = spawn("npx", ["next", "start", "-p", String(PORT)], {
  stdio: ["ignore", "pipe", "pipe"],
  shell: true,
});

let started = false;

server.stdout.on("data", async (data) => {
  const msg = data.toString();
  if (msg.includes("Ready in") || msg.includes("started server on") || msg.includes(`localhost:${PORT}`)) {
    if (!started) {
      started = true;
      console.log(`Server is ready on port ${PORT}! Beginning audit suite...`);
      try {
        await runAudit();
      } catch (e) {
        console.error("Audit error:", e);
      } finally {
        console.log("Shutting down audit server...");
        server.kill("SIGTERM");
        process.exit(0);
      }
    }
  }
});

server.stderr.on("data", (data) => {
  console.error("Server stderr:", data.toString());
});

setTimeout(() => {
  if (!started) {
    console.error("Server startup timed out after 30 seconds.");
    server.kill();
    process.exit(1);
  }
}, 35000);
