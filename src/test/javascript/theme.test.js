const fs = require('fs');
const { loadApp, APP_PATH, readIndexHtml } = require('./setup/loadApp');
const path = require('path');

const KEY = 'ops-theme';
const root = () => document.documentElement;

beforeEach(() => {
  localStorage.clear();
  root().removeAttribute('data-theme');
  delete window.matchMedia;
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('theme toggle (AC-1)', () => {
  test('has a toggle button in the header that names the theme you will get', async () => {
    const { document } = await loadApp();
    const btn = document.getElementById('theme-toggle');
    expect(btn).not.toBeNull();
    expect(document.getElementById('app-header').contains(btn)).toBe(true);
    expect(btn.textContent.toLowerCase()).toContain('light');
  });

  test('clicking switches dark to light and back, updating the label', async () => {
    const { document } = await loadApp();
    const btn = document.getElementById('theme-toggle');
    expect(root().getAttribute('data-theme')).toBe('dark');
    btn.click();
    expect(root().getAttribute('data-theme')).toBe('light');
    expect(btn.textContent.toLowerCase()).toContain('dark');
    btn.click();
    expect(root().getAttribute('data-theme')).toBe('dark');
    expect(btn.textContent.toLowerCase()).toContain('light');
  });
});

describe('theme via data-theme and CSS variables (AC-2)', () => {
  test('app.js contains no colour literals', () => {
    const src = fs.readFileSync(APP_PATH, 'utf8');
    expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(src).not.toMatch(/rgba?\(|hsla?\(/);
  });

  test('chart rules in style.css use CSS variables, not literals', () => {
    const css = fs.readFileSync(path.join(path.dirname(APP_PATH), 'style.css'), 'utf8');
    const rules = css.match(/\.chart-svg[^{]*\{[^}]*\}/g) || [];
    expect(rules.length).toBeGreaterThan(0);
    for (const rule of rules) {
      expect(rule).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    }
    expect(css).toMatch(/\.chart-svg \.bar\s*\{[^}]*var\(--/);
    expect(css).toMatch(/\.chart-svg \.bar-label\s*\{[^}]*var\(--/);
    expect(css).toMatch(/\.chart-svg \.bar-value\s*\{[^}]*var\(--/);
  });

  test('style.css defines both themes on the root element', () => {
    const css = fs.readFileSync(path.join(path.dirname(APP_PATH), 'style.css'), 'utf8');
    expect(css).toMatch(/:root\[data-theme="light"\]/);
    expect(css).toMatch(/:root\[data-theme="dark"\]/);
  });
});

describe('persistence (AC-3)', () => {
  test('clicking stores the choice', async () => {
    const { document } = await loadApp();
    document.getElementById('theme-toggle').click();
    expect(localStorage.getItem(KEY)).toBe('light');
    document.getElementById('theme-toggle').click();
    expect(localStorage.getItem(KEY)).toBe('dark');
  });

  test('a stored light choice is restored on load', async () => {
    localStorage.setItem(KEY, 'light');
    const { document } = await loadApp();
    expect(root().getAttribute('data-theme')).toBe('light');
    expect(document.getElementById('theme-toggle').textContent.toLowerCase()).toContain('dark');
  });

  test('a stored dark choice is restored on load', async () => {
    localStorage.setItem(KEY, 'dark');
    await loadApp();
    expect(root().getAttribute('data-theme')).toBe('dark');
  });

  test('an invalid stored value falls back to dark', async () => {
    localStorage.setItem(KEY, 'purple');
    await loadApp();
    expect(root().getAttribute('data-theme')).toBe('dark');
  });

  test('the app still works when localStorage throws', async () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { document } = await loadApp();
    expect(root().getAttribute('data-theme')).toBe('dark');
    document.getElementById('theme-toggle').click();
    expect(root().getAttribute('data-theme')).toBe('light');
  });
});

describe('default theme (AC-4)', () => {
  test('with nothing stored the dashboard is dark and the button offers light', async () => {
    const { document } = await loadApp();
    expect(root().getAttribute('data-theme')).toBe('dark');
    expect(document.getElementById('theme-toggle').textContent.toLowerCase()).toContain('light');
  });

  test('the OS colour-scheme setting is ignored', async () => {
    const matchMedia = jest.fn().mockReturnValue({ matches: false, addEventListener() {}, addListener() {} });
    window.matchMedia = matchMedia;
    await loadApp();
    expect(root().getAttribute('data-theme')).toBe('dark');
    expect(matchMedia).not.toHaveBeenCalled();
  });

  test('index.html ships data-theme="dark" on <html> so the default never flashes', () => {
    expect(readIndexHtml()).toMatch(/<html[^>]*data-theme="dark"/);
  });

  describe('head script (no flash of the wrong theme)', () => {
    function headScript() {
      const head = readIndexHtml().match(/<head>([\s\S]*?)<\/head>/)[1];
      const m = head.match(/<script>([\s\S]*?)<\/script>/);
      return m && m[1];
    }

    test('index.html has an inline script in <head>', () => {
      expect(headScript()).toBeTruthy();
    });

    test('applies a stored light choice before app.js runs', () => {
      localStorage.setItem(KEY, 'light');
      root().setAttribute('data-theme', 'dark');
      new Function(headScript())();
      expect(root().getAttribute('data-theme')).toBe('light');
    });

    test('leaves the dark default for nothing stored or an invalid value', () => {
      root().setAttribute('data-theme', 'dark');
      new Function(headScript())();
      expect(root().getAttribute('data-theme')).toBe('dark');
      localStorage.setItem(KEY, 'purple');
      new Function(headScript())();
      expect(root().getAttribute('data-theme')).toBe('dark');
    });

    test('does not throw when localStorage is blocked', () => {
      jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('blocked');
      });
      expect(() => new Function(headScript())()).not.toThrow();
    });
  });
});
