// UX 진단 공용 도구: 체험용 여행 열기, 화면 측정, 캡처. 앱 코드는 건드리지 않는다.
// 브라우저·axe 위치는 환경마다 다르다. 지정이 없으면 저장소 `.cache/`(pnpm run browser:install, axe 설치 위치)를 쓴다.
import { existsSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

process.env.PLAYWRIGHT_BROWSERS_PATH ??= resolve('.cache/ms-playwright');
const { chromium, webkit } = await import('@playwright/test');

export const BASE = process.env.DIAG_BASE ?? 'http://127.0.0.1:4173/?workspace=content';
const AXE =
  process.env.AXE_PATH ??
  [resolve('.cache/diag/node_modules/axe-core/axe.min.js'), '/tmp/diagdeps/node_modules/axe-core/axe.min.js'].find(
    (path) => existsSync(path),
  );
const CLOUD_CHROMIUM = '/opt/pw-browsers/chromium';

export async function launch(engine = 'chromium') {
  if (engine === 'webkit') {
    return webkit.launch();
  }
  const executablePath = process.env.PW_CHROMIUM ?? (existsSync(CLOUD_CHROMIUM) ? CLOUD_CHROMIUM : undefined);
  return chromium.launch(executablePath ? { executablePath } : {});
}

export const MOBILE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };
export const DESKTOP = { viewport: { width: 1440, height: 900 } };

// 시계를 고정한 새 페이지에서 체험용 여행을 연다. at: ISO 시각, which: 'A' | 'B'
export async function openSample(browser, { at, which = 'A', device = MOBILE, dark = false } = {}) {
  const context = await browser.newContext({
    ...device,
    timezoneId: 'Asia/Seoul',
    locale: 'ko-KR',
    colorScheme: dark ? 'dark' : 'light',
  });
  const page = await context.newPage();
  if (at) {
    await page.clock.setFixedTime(new Date(at));
  }
  await page.goto(BASE);
  await page
    .getByRole('button', { name: /체험용 여행/ })
    .first()
    .click();
  await page.getByRole('button', { name: which === 'A' ? /가상 산책 여행 A/ : /가상 미술 여행 B/ }).click();
  await page.getByText('체험용 여행을 열었습니다.').waitFor();
  await page.waitForTimeout(500);
  return { context, page };
}

// 화면 측정: 작은 터치 대상, 가로 넘침, 입력칸·본문 글자 크기, axe 위반
export async function measure(page, { axe = true } = {}) {
  const dom = await page.evaluate(() => {
    const vis = (el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
    };
    const name = (el) =>
      (el.getAttribute('aria-label') || el.innerText || el.value || el.title || el.tagName)
        .trim()
        .replace(/\s+/g, ' ')
        .slice(0, 40);
    const targets = [
      ...document.querySelectorAll(
        'button, a[href], [role=button], input, select, textarea, summary, [role=tab], label:has(input[type=checkbox]), label:has(input[type=radio])',
      ),
    ]
      .filter(vis)
      .filter(
        (el) =>
          !(
            el.tagName === 'A' &&
            el.closest('p, li') &&
            el.closest('p, li').innerText.trim().length > el.innerText.trim().length + 5
          ),
      )
      .filter((el) => !(el.matches('input[type=checkbox], input[type=radio]') && el.closest('label')));
    const small = targets
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.width < 44 - 0.5 || r.height < 44 - 0.5)
      .map(({ el, r }) => ({
        name: name(el),
        w: Math.round(r.width),
        h: Math.round(r.height),
        tag: el.tagName.toLowerCase(),
      }));
    const inputs = [...document.querySelectorAll('input, select, textarea')]
      .filter(vis)
      .map((el) => ({
        name: name(el) || el.getAttribute('name') || el.type,
        size: parseFloat(getComputedStyle(el).fontSize),
      }))
      .filter((x) => x.size < 16);
    const texts = new Map();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const n = walker.currentNode;
      if (!n.textContent.trim()) {
        continue;
      }
      const el = n.parentElement;
      if (!el || !vis(el)) {
        continue;
      }
      const size = parseFloat(getComputedStyle(el).fontSize);
      if (size < 13) {
        texts.set(n.textContent.trim().slice(0, 30), size);
      }
    }
    return {
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      pageHeight: document.documentElement.scrollHeight,
      targets: targets.length,
      small,
      smallInputs: inputs,
      smallText: [...texts].map(([t, s]) => ({ text: t, size: s })),
    };
  });
  let violations = [];
  if (axe && !AXE) {
    throw new Error('axe-core가 없습니다: npm install --prefix .cache/diag axe-core@4');
  }
  if (axe) {
    await page.addScriptTag({ content: readFileSync(AXE, 'utf8') });
    const res = await page.evaluate(async () => {
      const r = await axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] },
      });
      return r.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        help: v.help,
        nodes: v.nodes.length,
        sample: v.nodes
          .slice(0, 3)
          .map((n) => n.target.join(' ') + ' :: ' + (n.failureSummary || '').split('\n').slice(1, 2).join('')),
      }));
    });
    violations = res;
  }
  return { ...dom, overflow: dom.scrollWidth > dom.clientWidth, axe: violations };
}

export function out(dir) {
  mkdirSync(dir, { recursive: true });
  return {
    async shot(page, name, full = true) {
      await page.screenshot({ path: `${dir}/${name}.png`, fullPage: full });
    },
    write(name, data) {
      writeFileSync(`${dir}/${name}`, typeof data === 'string' ? data : JSON.stringify(data, null, 2));
    },
  };
}
