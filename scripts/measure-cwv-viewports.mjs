import { spawn } from "child_process";
import http from "http";

const EDGE_PATH = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const PORT = 3012;
const CDP_PORT = 9223;
const BASE_URL = `http://127.0.0.1:${PORT}`;

const VIEWPORTS = [
  { width: 320, height: 600, label: "320px (Mobile Mini / iPhone SE)" },
  { width: 375, height: 667, label: "375px (Mobile Standard / iPhone)" },
  { width: 390, height: 844, label: "390px (Mobile Modern / iPhone 14)" },
  { width: 430, height: 932, label: "430px (Mobile Large / Pro Max)" },
  { width: 768, height: 1024, label: "768px (Tablet Portrait / iPad)" },
  { width: 1024, height: 768, label: "1024px (Tablet Landscape / Laptop)" },
  { width: 1440, height: 900, label: "1440px (Desktop Full HD)" },
];

const PAGES = [
  { path: "/", name: "Homepage" },
  { path: "/breaking", name: "Breaking News" },
  { path: "/threats", name: "Threat Intelligence & Vulnerabilities" },
  { path: "/mena", name: "Country Desks" },
  { path: "/daily-brief", name: "Daily Brief" },
  { path: "/research", name: "Threat Actor Research" },
  { path: "/community", name: "Practitioner Community" },
  { path: "/article/test-advisory-zero-day-campaign-detected-in-gulf-energy-sector", name: "Article Page" },
];

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.id = 1;
    this.pending = new Map();
  }

  async connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.wsUrl);
      this.ws.onopen = () => resolve();
      this.ws.onerror = (e) => reject(e);
      this.ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.id && this.pending.has(msg.id)) {
          const { res, rej } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) rej(msg.error);
          else res(msg.result);
        }
      };
    });
  }

  send(method, params = {}) {
    return new Promise((res, rej) => {
      const id = this.id++;
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    if (this.ws) this.ws.close();
  }
}

async function getCDPWebSocketUrl() {
  return new Promise((resolve, reject) => {
    http.get(`http://127.0.0.1:${CDP_PORT}/json`, (res) => {
      let data = "";
      res.on("data", (c) => (data += c));
      res.on("end", () => {
        try {
          const tabs = JSON.parse(data);
          if (tabs && tabs[0]?.webSocketDebuggerUrl) {
            resolve(tabs[0].webSocketDebuggerUrl);
          } else {
            reject(new Error("No tab found"));
          }
        } catch (e) {
          reject(e);
        }
      });
    }).on("error", reject);
  });
}

async function runViewportAudits() {
  console.log("==================================================================");
  console.log("MENA CYBER WIRE - REAL HEADLESS BROWSER RESPONSIVENESS & CWV AUDIT");
  console.log("==================================================================\n");

  // Launch Next.js production server
  console.log(`Starting Next.js server on port ${PORT}...`);
  const nextServer = spawn("npx", ["next", "start", "-p", String(PORT)], {
    stdio: ["ignore", "pipe", "pipe"],
    shell: true,
  });

  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Next server timeout")), 35000);
    nextServer.stdout.on("data", (d) => {
      if (d.toString().includes("Ready in") || d.toString().includes(`localhost:${PORT}`)) {
        clearTimeout(timeout);
        resolve();
      }
    });
  });
  console.log("Next.js server is ready!");

  // Launch Edge in headless mode
  console.log("Launching Microsoft Edge in Headless Mode...");
  const edge = spawn(EDGE_PATH, [
    "--headless=new",
    `--remote-debugging-port=${CDP_PORT}`,
    "--no-sandbox",
    "--disable-gpu",
    "--hide-scrollbars",
    "about:blank",
  ]);

  await new Promise((r) => setTimeout(r, 2000));
  const wsUrl = await getCDPWebSocketUrl();
  const cdp = new CDPClient(wsUrl);
  await cdp.connect();
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");

  console.log("Connected to Headless Browser over CDP!\n");

  const results = {
    total: 0,
    passed: 0,
    failed: 0,
    metrics: [],
  };

  try {
    for (const page of PAGES) {
      console.log(`\n==================================================================`);
      console.log(`TESTING PAGE: ${page.name.toUpperCase()} (${page.path})`);
      console.log(`==================================================================`);

      for (const vp of VIEWPORTS) {
        // Set viewport width & height
        await cdp.send("Emulation.setDeviceMetricsOverride", {
          width: vp.width,
          height: vp.height,
          deviceScaleFactor: 1,
          mobile: vp.width < 1024,
        });

        // Navigate
        await cdp.send("Page.navigate", { url: `${BASE_URL}${page.path}` });
        await new Promise((r) => setTimeout(r, 1200));

        // Evaluate scrollWidth and layout overflow
        const overflowEval = await cdp.send("Runtime.evaluate", {
          expression: `({
            scrollWidth: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth,
            innerWidth: window.innerWidth,
            bodyScrollWidth: document.body.scrollWidth,
            hasOverflow: document.documentElement.scrollWidth > window.innerWidth || document.body.scrollWidth > window.innerWidth
          })`,
          returnByValue: true,
        });

        const data = overflowEval.result.value;
        const noOverflow = !data.hasOverflow;
        results.total++;

        if (noOverflow) {
          results.passed++;
          console.log(`  [PASS] ${vp.label}: No horizontal overflow (scrollWidth: ${data.scrollWidth}px <= innerWidth: ${data.innerWidth}px)`);
        } else {
          results.failed++;
          console.error(`  [FAIL] ${vp.label}: Horizontal overflow detected (scrollWidth: ${data.scrollWidth}px > innerWidth: ${data.innerWidth}px)`);
        }
      }

      // Collect Core Web Vitals on standard mobile (390px) and desktop (1440px)
      for (const vp of [VIEWPORTS[2], VIEWPORTS[6]]) {
        await cdp.send("Emulation.setDeviceMetricsOverride", {
          width: vp.width,
          height: vp.height,
          deviceScaleFactor: 1,
          mobile: vp.width < 1024,
        });

        await cdp.send("Page.navigate", { url: `${BASE_URL}${page.path}` });
        await new Promise((r) => setTimeout(r, 1500));

        const perfEval = await cdp.send("Runtime.evaluate", {
          expression: `(() => {
            const nav = performance.getEntriesByType('navigation')[0] || {};
            const paint = performance.getEntriesByType('paint');
            const fcp = paint.find(p => p.name === 'first-contentful-paint')?.startTime || 0;
            const lcpEntries = performance.getEntriesByType('largest-contentful-paint');
            const lcp = lcpEntries.length > 0 ? lcpEntries[lcpEntries.length - 1].startTime : fcp;
            return {
              domContentLoaded: Math.round(nav.domContentLoadedEventEnd || 0),
              domInteractive: Math.round(nav.domInteractive || 0),
              fcp: Math.round(fcp),
              lcp: Math.round(lcp || fcp || 0),
              dns: Math.round((nav.domainLookupEnd || 0) - (nav.domainLookupStart || 0)),
              ttfb: Math.round((nav.responseStart || 0) - (nav.requestStart || 0))
            };
          })()`,
          returnByValue: true,
        });

        const perf = perfEval.result.value;
        results.metrics.push({
          page: page.name,
          viewport: vp.width === 390 ? "Mobile (390px)" : "Desktop (1440px)",
          ...perf,
        });

        console.log(`  [CWV METRICS - ${page.name} @ ${vp.width}px]: FCP: ${perf.fcp}ms | LCP: ${perf.lcp}ms | DCL: ${perf.domContentLoaded}ms | TTFB: ${perf.ttfb}ms`);
      }
    }
  } finally {
    cdp.close();
    edge.kill();
    nextServer.kill();
  }

  console.log("\n==================================================================");
  console.log(`VIEWPORT RESPONSIVENESS AUDIT: ${results.passed} PASSED / ${results.failed} FAILED (TOTAL: ${results.total})`);
  console.log("==================================================================");

  console.log("\nCORE WEB VITALS BENCHMARKS TABLE:");
  console.table(results.metrics);

  return results;
}

runViewportAudits()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("Audit failed:", e);
    process.exit(1);
  });
